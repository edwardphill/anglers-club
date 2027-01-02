// The filters on /festivals: how big an event is, and how far away. A place puts the nearest first and says the miles on each
// row. A place is a ZIP code or the phone's own location, and it stays in this page: it is never saved, sent or named in
// Analytics. A ZIP is looked up in public/zips/, where the file asked for gives away only its first digit.
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const box = $(".ff"); if (!box) return;
  const me = $("#ff-me"), zip = $("#ff-zip"), far = $("#ff-mi"), say = $("#ff-say"), rows = $$(".fe a").map((a, i) => ({ a, li: a.parentNode, ul: a.parentNode.parentNode, i, at: (a.dataset.at || "").split(",").map(Number) }));
  let size = "", from = null, name = "", asked = 0;
  const files = {};
  const miles = ([a, b], [c, d]) => {
    const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
    return Math.round(7917.6 * Math.asin(Math.sqrt(x)));
  };
  function draw(action) {
    const max = from ? +far.value || Infinity : Infinity; let n = 0;
    for (const r of rows) {
      r.mi = from && r.at.length === 2 ? miles(from, r.at) : null;
      const on = (!size || r.a.dataset.size === size) && (max === Infinity || (r.mi !== null && r.mi <= max)), m = r.a.querySelector(".fe-mi");
      r.li.hidden = !on; m.hidden = r.mi === null; m.textContent = r.mi === null ? "" : r.mi < 1 ? "In town" : r.mi === 1 ? "1 mile away" : r.mi + " miles away"; if (on) n++;
    }
    [...rows].sort((p, q) => (from ? (p.mi ?? 1e9) - (q.mi ?? 1e9) : 0) || p.i - q.i).forEach((r) => r.ul.append(r.li));
    $$("main section").forEach((s) => { const own = rows.filter((r) => s.contains(r.li)); s.hidden = own.length ? own.every((r) => r.li.hidden) : !!(size || from); });
    $$(".ff-k button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === size)));
    me.setAttribute("aria-pressed", String(!!from && !zip.value)); zip.classList.toggle("on", !!from && !!zip.value); far.classList.toggle("on", !!far.value); far.hidden = !from;
    const what = { show: "big show", town: "town festival", film: "film night" }[size] || "event";
    say.textContent = !size && !from ? "" : (n ? `${n} ${what}${n === 1 ? "" : "s"}` : `No ${what}s`) + (max < Infinity ? ` within ${max} miles of ${name}` : "") + (from && n > 1 ? ", nearest first" : "") + "." + (from && n ? " Miles are in a straight line, so the drive is longer." : "") + (n ? "" : max < Infinity ? " Try a longer distance." : " Check back as dates are posted.");
    if (action) flyTrack("festival_filter", { action, kind: size || "all", result: n ? "found" : "none" });
  }
  const clear = () => { from = null; zip.value = ""; far.value = ""; };
  $(".ff-k").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { size = b.dataset.k; draw("size"); } });
  const load = (d) => (files[d] ||= fetch(`/zips/${d}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { delete files[d]; throw e; }));
  // The fifth digit is the whole ask: no button to press. The file starts loading at the first one.
  zip.addEventListener("input", async () => {
    const v = (zip.value = zip.value.replace(/\D/g, "").slice(0, 5)), mine = ++asked; me.textContent = "Near me";
    if (from) { from = null; if (!v) far.value = ""; draw(); } else say.textContent = "";
    if (v) load(v[0]).catch(() => {});
    if (v.length < 5) return;
    try {
      const at = (await load(v[0]))[v]; if (mine !== asked) return;
      if (!at) { say.textContent = "We don't know that ZIP code. Check the number, or try one nearby."; return; }
      from = at; name = v; draw("zip"); zip.blur();   // puts the phone's keyboard away, so the list shows
    } catch { if (mine === asked) say.textContent = "The ZIP code didn't load. Try it again."; }
  });
  far.addEventListener("change", () => draw("distance"));
  me.addEventListener("click", () => {
    if (from && !zip.value) { clear(); draw(); return; }   // a second tap turns it off
    const fail = () => { me.textContent = "Near me"; say.textContent = "Your location didn't come through. Put in your ZIP code instead."; };
    if (!navigator.geolocation) { fail(); return; }
    const mine = ++asked; if (zip.value) { clear(); draw(); } me.textContent = "Finding\u2026";
    navigator.geolocation.getCurrentPosition((p) => {
      if (mine !== asked) return;
      me.textContent = "Near me"; zip.value = ""; from = [p.coords.latitude, p.coords.longitude]; name = "you"; draw("near_me");
    }, () => { if (mine === asked) fail(); }, { timeout: 8000, maximumAge: 6e5 });
  });
  // A browser that comes back to the page can keep an old pick in the boxes.
  clear(); draw();
})();
