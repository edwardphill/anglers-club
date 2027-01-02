// The upvote buttons on the News page (lib/news-votes.js). The page comes with its numbers from up to a minute ago; this brings
// them up to date, marks the ones you upvoted, and turns the buttons on. Signing in with Google comes first.
(() => {
  const buttons = [...document.querySelectorAll(".up")], A = window.FlyAuth;
  if (!buttons.length || !A) return;
  const note = document.createElement("p"); note.className = "up-n"; note.setAttribute("role", "status");
  async function call(body) {
    const a = A.get(), h = { "Content-Type": "application/json" }; if (a) h.Authorization = "Bearer " + a.token;
    let r; try { r = await fetch("/api/news", body ? { method: "POST", headers: h, body: JSON.stringify(body) } : { headers: h }); } catch { if (body) flyTrack("request_failed", { endpoint: "news", status: "offline" }); throw new Error("The connection dropped. Try again."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (body) flyTrack("request_failed", { endpoint: "news", status: String(r.status) }); if (r.status === 401) A.set(null); throw new Error(j.error || "Something went wrong. Try again."); }
    return j;
  }
  const on = (b) => b.getAttribute("aria-pressed") === "true";
  function show(b, n, mine) {
    b.querySelector("b").textContent = n || ""; b.setAttribute("aria-pressed", String(mine));
    b.setAttribute("aria-label", `Upvote: ${b.dataset.title}${n ? ` (${n} so far)` : ""}`);
  }
  // Under the story that was tapped, one at a time.
  function say(b, text, add) {
    note.textContent = text; b.after(note);
    if (!add) return;
    const p = document.createElement("button"); p.type = "button"; p.textContent = "Add your profile";
    p.onclick = () => A.profile().then((P) => P.edit("news")).then(() => note.remove()).catch((e) => { note.textContent = e.message; });
    note.append(" ", p);
  }
  let asked = 0;
  async function load() {
    const n = ++asked;
    try { const j = await call(), mine = new Set(j.mine); if (n === asked) buttons.forEach((b) => { if (!b.dataset.busy) show(b, j.votes[b.dataset.url] || 0, mine.has(b.dataset.url)); }); } catch { /* the numbers the page came with stay */ }
  }
  async function tap(b) {
    const up = !on(b); note.remove();
    if (up && !(await A.ask("Sign in with Google to upvote stories. The ones you upvote show on your profile.", true))) return;
    const was = Number(b.querySelector("b").textContent) || 0, { url, title, source, stamp } = b.dataset;
    asked++; b.dataset.busy = "1"; show(b, Math.max(0, was + (up ? 1 : -1)), up);
    try {
      const j = await call(up ? { up, url, title, source, stamp } : { up, url });
      show(b, j.votes, up); flyTrack("news_upvote", { action: up ? "add" : "remove", headline: title });
      if (up && !j.profile) say(b, "Upvoted. People can see what you like once you have a profile.", true);
    } catch (e) { show(b, was, !up); say(b, e.message); }
    delete b.dataset.busy;
  }
  buttons.forEach((b) => { b.onclick = () => { if (!b.dataset.busy) tap(b); }; b.disabled = false; });
  A.ready.then(load); A.on(load);
})();
