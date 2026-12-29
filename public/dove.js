// The dove field maps: every field is its own pin at every zoom, on the site's drawn map (public/drawn-map.js). The lists on
// the page hold the same information.
(function () {
  "use strict";
  var node = document.getElementById("dove-data"), box = document.getElementById("dmap"); if (!node || !box || !window.DrawnMap) return;
  var D = JSON.parse(node.textContent), focus = D.focus || "", want = { region: "all", type: "all" }, map = null, card = null, timer = 0, size = "";
  var all = function (s) { return [].slice.call(document.querySelectorAll(s)); }, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function shown() { return D.fields.filter(function (f) { return (want.region === "all" || f.region === want.region) && (want.type === "all" || f.type === want.type); }); }
  function pin(f) { return { id: f.slug, lon: f.lon, lat: f.lat, color: f.type === "wma" ? "#1F5B45" : "#C4661F", label: f.name, hollow: f.approx }; }
  function home() { return focus ? map.fit([D.fields.filter(function (f) { return f.slug === focus; })[0]].map(pin), box.clientWidth < 600 ? 5 : 4) : want.region === "all" ? { k: 1, x: 0, y: 0 } : map.fit(shown().map(pin), 8); }
  function build() {
    var W = box.clientWidth, H = box.clientHeight; if (!W) return; size = W + "x" + H; close();
    var old = box.querySelector("svg"); if (old) old.remove();
    var f = DrawnMap.frame({ x0: -90.4, x1: -81.6, y0: 34.95, y1: 36.72 }, 1000, 1000 * H / W);
    box.insertAdjacentHTML("afterbegin", DrawnMap.markup("dove-svg", f, ["TN"], "Drawn map of Tennessee's public dove fields"));
    map = DrawnMap.start(box.querySelector("svg"), f, { maxK: 30, focus: true, labelPins: true, group: false, gap: 0.004, onPin: function (id, m) { flyTrack("dove_field", { field: m.ids[0] }); show(m); }, onMiss: close,
      onHover: function (m) { clearTimeout(timer); timer = m ? setTimeout(function () { show(m); }, card ? 90 : 30) : setTimeout(close, 280); } });
    map.pins(shown().map(pin), focus || null); map.pz.set(home());
  }
  function close() { clearTimeout(timer); if (card) card.remove(); card = null; }
  function el(t, x) { var e = document.createElement(t); if (x) e.textContent = x; return e; }
  function show(m) {
    close(); var f = D.fields.filter(function (x) { return x.slug === m.ids[0]; })[0]; card = el("div"); card.className = "dcard";
    card.appendChild(el("b", f.name)); var w = el("p", f.where); w.className = "muted"; card.appendChild(w); card.appendChild(el("p", f.days));
    if (f.approx) card.appendChild(el("p", "TWRA's coordinates for this field need checking."));
    if (f.slug !== focus) { var a = el("a", "Directions and details"); a.href = "/dove-fields/" + f.slug; card.appendChild(a); }
    card.addEventListener("pointerenter", function () { clearTimeout(timer); }); card.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") timer = setTimeout(close, 280); });
    box.appendChild(card);
    var r = box.getBoundingClientRect(), s = map.pz.screenOf(m.x, m.y), px = s[0] - r.left, py = s[1] - r.top, cw = card.offsetWidth, ch = card.offsetHeight, up = py - ch - m.r - 8;
    card.style.left = Math.max(8, Math.min(r.width - cw - 8, px - cw / 2)) + "px"; card.style.top = (up >= 6 ? up : Math.min(r.height - ch - 6, py + m.r + 8)) + "px";
  }
  box.addEventListener("pointerdown", function (e) { if (card && !card.contains(e.target)) close(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  box.querySelector(".dz").addEventListener("click", function (e) { var b = e.target.closest("[data-z]"); if (!b) return; close(); if (b.dataset.z === "all") map.pz.animateTo(focus ? { k: 1, x: 0, y: 0 } : home()); else map.pz.zoomStep(+b.dataset.z); });
  all("[data-show]").forEach(function (b) { b.addEventListener("click", function () {
    var f = D.fields.filter(function (x) { return x.slug === b.dataset.show; })[0]; if (!f) return; flyTrack("dove_field", { field: f.slug });
    box.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" }); map.pins(shown().map(pin), f.slug); var t = map.fit([pin(f)], 7); t.y += 1000 * box.clientHeight / box.clientWidth * .27; map.pz.set(t);   // room for the card above the pin
    var m = map.marks().filter(function (x) { return x.ids[0] === f.slug; })[0]; if (m) show(m);
  }); });
  var chips = all("[data-filter]");
  chips.forEach(function (chip) { chip.addEventListener("click", function () {
    want[chip.dataset.group] = chip.dataset.filter; flyTrack("dove_filter", { filter: chip.dataset.group, choice: chip.dataset.filter });
    chips.forEach(function (c) { if (c.dataset.group === chip.dataset.group) c.setAttribute("aria-pressed", String(c === chip)); });
    var on = {}; shown().forEach(function (f) { on[f.slug] = 1; });
    D.fields.forEach(function (f) { var c = document.getElementById("f-" + f.slug); if (c) c.hidden = !on[f.slug]; });
    all("[data-region-section]").forEach(function (s) { s.hidden = !s.querySelector("article:not([hidden])"); });
    close(); map.pins(shown().map(pin)); map.pz.animateTo(home());
  }); });
  build(); new ResizeObserver(function () { if (box.clientWidth + "x" + box.clientHeight !== size) build(); }).observe(box);
})();
