/* ---------- Trout Map: tell it what you caught ---------- */
// Say the fish and the places in your own words; the server (lib/trout-chat.js) answers with the likely fish. Nothing goes on
// the list until the person taps Add, and only what is ticked goes. What they typed stays on this page.
const TC = { log: [], fish: [], busy: false, done: 0 };
// The map has the last word on "native": a fish said to be native somewhere the map doesn't show it is left unticked.
// A few points around the spot are tried, since the ranges and the spot are both rough.
function nativeOnMap(x, at) {
  if (!at || !window.TROUT_LAND) return null;
  const sh = shapeOf(x), [cx, cy] = proj(x.lon, x.lat);
  for (const dy of [0, -0.4, 0.4]) for (const dx of [0, -0.5, 0.5]) {
    const [px, py] = proj(at[1] + dx, at[0] + dy);
    if (sh ? inShape(sh, px, py) : Math.hypot(px - cx, py - cy) <= rangePx(x) * 1.3) return true;
  }
  return false;
}
const tcHas = (id, water) => (catchIdx().get(id) || []).some((c) => (c.water || "").toLowerCase() === water.toLowerCase());
function tcRows(fish) {
  return fish.filter((f) => SPM.has(f.species)).map((f) => {
    const off = f.native && nativeOnMap(SPM.get(f.species), f.at) === false, have = tcHas(f.species, f.water);
    return { ...f, pick: f.species, all: [f.species, ...f.others], off, have, on: f.sure && !off && !have };
  });
}
function tcRow(f, i) {
  const x = SPM.get(f.pick), first = f.pick === f.species;
  const tag = f.have && first ? "On your list" : !first ? "" : f.off ? "Not sure" : f.sure ? (f.native ? "Native here" : "Not native here") : "Not sure";
  return `<li${f.on ? ' class="on"' : ""}><label class="tc-pick"><input type="checkbox" data-tc="${i}"${f.on ? " checked" : ""}><span><span><b>${esc(x.name)}</b>${tag ? `<em${tag === "Not sure" ? ' class="q"' : ""}>${tag}</em>` : ""}</span><small>${esc(f.water)}</small></span></label>
    ${first && f.why ? `<p>${esc(f.why)}</p>` : ""}${first && f.off ? `<p>The map doesn't show this fish as native there, so check it before you add it.</p>` : ""}
    ${f.all.length > 1 ? `<div class="tc-or" role="group" aria-label="Which one was it?">${f.all.map((id) => `<button type="button" data-tcor="${i}" data-sp="${esc(id)}" aria-pressed="${id === f.pick}">${esc(SPM.get(id).name)}</button>`).join("")}</div>` : ""}</li>`;
}
function tcDraw() {
  const box = $("#tc-out"); if (!box) return;
  const n = TC.fish.filter((f) => f.on).length, last = TC.log[TC.log.length - 1];
  box.innerHTML = TC.log.slice(-3).map((m) => `<p class="tc-you">${esc(m.q)}</p>${m.reply ? `<p class="tc-it">${esc(m.reply)}</p>` : ""}`).join("") +
    (TC.busy ? `<p class="tc-it tc-wait"><i></i>Working out which trout those were…</p>` : "") +
    (!TC.busy && TC.fish.length ? `<ul class="tc-fish">${TC.fish.map(tcRow).join("")}</ul><button class="btn primary tc-add" type="button" data-tcadd${n ? "" : " disabled"}>${n ? `Add ${n} to my list` : "Tap the ones you caught"}</button>` : "") +
    (TC.done ? `<p class="tc-it"><b>${TC.done === 1 ? "That fish is" : `Those ${TC.done} fish are`} on your list.</b> You can add a photo or a date from the checklist.</p><button class="btn ghost" type="button" data-tcmap>See your map</button>` : "");
  const more = last && !TC.done;
  $("#tc-eg").hidden = $("#tc-lead").hidden = !!last;
  $("#tc-go").disabled = TC.busy; $("#tc-go").setAttribute("aria-label", more ? "Send" : "Find my fish");
  $("#tc-q").placeholder = more ? "Answer, or fix a fish" : "Name the fish and river";
  tcGrow();
}
// The box starts one line tall and grows with what is typed.
function tcGrow() { const q = $("#tc-q"); q.style.height = ""; if (q.value) q.style.height = Math.min(q.scrollHeight, 140) + "px"; }
async function tcAsk() {
  const box = $("#tc-q"), q = box.value.trim(), err = $("#tc-err");
  if (TC.busy) return;
  err.textContent = "";
  if (q.length < 3) { err.textContent = "Say what you caught and where first."; box.focus(); return; }
  if (TC.done) { TC.log = []; TC.done = 0; TC.fish = []; }
  const before = TC.fish, history = TC.log.map((m) => ({ q: m.q, a: m.a })), m = { q, reply: "", a: "" }, started = Date.now();
  TC.log.push(m); TC.busy = true; box.value = ""; tcDraw();
  flyTrack("trout_tell", { follow_up: history.length ? "yes" : "no" });
  try {
    const [out] = await Promise.all([api("trout", { method: "POST", body: { op: "tell", text: q, history } }), loadLand().catch(() => {})]);
    m.reply = out.reply; m.a = JSON.stringify({ reply: out.reply, fish: out.fish.map((f) => ({ species: f.species, others: f.others, water: f.water, sure: f.sure })) }).slice(0, 3000);
    TC.fish = tcRows(out.fish);
    flyTrack("trout_told", { results: TC.fish.length > 5 ? "6+" : TC.fish.length > 1 ? "2-5" : String(TC.fish.length), seconds: Math.round((Date.now() - started) / 1000) });
  } catch (e) { TC.log.pop(); TC.fish = before; box.value = q; err.textContent = e.message; }
  TC.busy = false; tcDraw();
}
async function tcAdd() {
  const add = TC.fish.filter((f) => f.on); if (!add.length || TC.busy) return;
  TC.busy = true; const btn = $("[data-tcadd]"); btn.disabled = true; btn.textContent = "Adding…";
  const out = await trout({ op: "addmany", fish: add.map((f) => ({ species: f.pick, water: f.water, date: f.date })) });
  TC.busy = false;
  if (out) { add.forEach((f) => flyTrack("catch_logged", { species: SPM.get(f.pick).name, origin: "trout_chat", photo: "no" })); TC.done = add.length; TC.fish = []; }
  tcDraw();
  if (out) $("#tc-h").scrollIntoView({ block: "start" });   // the long list just closed up, so keep the answer in view
}
$("#tc-form").addEventListener("submit", (e) => { e.preventDefault(); tcAsk(); });
$("#tc-q").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); tcAsk(); } });
$("#tc-out").addEventListener("change", (e) => { const f = TC.fish[e.target.dataset.tc]; if (f) { const i = e.target.dataset.tc; f.on = e.target.checked; tcDraw(); $(`#tc-out [data-tc="${i}"]`).focus({ preventScroll: true }); } });
$("#tc-q").addEventListener("input", tcGrow);
// An example goes in the box to be changed, not straight to the answer: it isn't their fish yet.
$("#tc-eg").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { $("#tc-q").value = b.textContent; tcGrow(); $("#tc-q").focus(); } });
$("#tc-out").addEventListener("click", (e) => {
  const or = e.target.closest("[data-tcor]");
  if (or) { const f = TC.fish[or.dataset.tcor]; f.pick = or.dataset.sp; f.on = true; tcDraw(); }   // saying which one it was is also saying you caught it
  else if (e.target.closest("[data-tcadd]")) tcAdd();
  else if (e.target.closest("[data-tcmap]")) $("#tm-map").scrollIntoView({ behavior: "smooth", block: "center" });
});
