// The map on /shops and /guides: one map, a Shops / Guides toggle and a state filter. The lists are already on the page.
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const DATA = JSON.parse($("#of-data").textContent);
  let tab = $(".of-tabs [aria-current]").dataset.tab, st = "", map = null, layer = null, shown = [];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Shops on the same street share a spot until you zoom in, so a tap lists every pin under it, the tapped one first.
  function open(m, x) {
    const at = map.latLngToLayerPoint(m.getLatLng());
    const here = shown.filter(([o]) => map.latLngToLayerPoint(o.getLatLng()).distanceTo(at) < 16).sort((a, b) => (b[1] === x) - (a[1] === x));
    const row = ([, y, i]) => `<div><b>${esc(y.n)}</b>${esc(y.w)}<br>${y.p ? `<a href="tel:+1${y.p.replace(/\D/g, "")}">${esc(y.p)}</a>` : ""}${y.u ? `<a href="${esc(y.u)}" rel="nofollow noopener">Website</a>` : ""}<a href="#${tab[0]}${i}" data-go="${tab[0]}${i}">Details</a>${window.FlyListings && FlyListings.on() ? `<button type="button" class="ad-x" data-rm="${esc(y.n)}">Remove</button>` : ""}</div>`;
    L.popup({ maxHeight: 260, minWidth: 190 }).setLatLng(m.getLatLng()).setContent(here.map(row).join("")).openOn(map);
  }
  // Guides in one town share a point, so they are fanned out a little around it.
  function spread(rows) {
    const at = {}; rows.forEach((x, i) => { (at[x.a + "," + x.o] = at[x.a + "," + x.o] || []).push(i); });
    const out = rows.map((x) => [x.a, x.o]);
    Object.values(at).forEach((g) => { if (g.length > 1) g.forEach((i, k) => { const t = (2 * Math.PI * k) / g.length; out[i] = [rows[i].a + 0.028 * Math.sin(t), rows[i].o + 0.034 * Math.cos(t)]; }); });
    return out;
  }
  function pins(fit) {
    if (!map) return;
    const at = spread(DATA[tab]);
    layer.clearLayers(); map.closePopup(); shown = [];
    const pts = [];
    DATA[tab].forEach((x, i) => {
      if (st && x.s !== st) return;
      if (x.a == null) return;
      pts.push(at[i]);
      const m = L.circleMarker(at[i], { radius: 9, color: "#fff", weight: 2, fillColor: tab === "shops" ? "#0F3D2E" : "#A6491F", fillOpacity: 1 });
      m.bindTooltip(esc(x.n), { direction: "top", offset: [0, -8] });
      m.on("click", () => open(m, x));
      shown.push([m, x, i]);
      m.addTo(layer);
    });
    if (fit && pts.length) map.fitBounds(pts, { padding: [28, 28], maxZoom: 11 });
  }
  function show(next, push) {
    tab = next;
    $$(".of-tabs a").forEach((a) => (a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    $$("[data-pane]").forEach((el) => { el.hidden = el.dataset.pane !== tab; });
    document.dispatchEvent(new Event("outfitters:tab"));
    if (push) history.pushState({ tab }, "", "/" + tab);
    pins(false);
  }
  $(".of-tabs").addEventListener("click", (e) => {
    const a = e.target.closest("a"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); if (a.dataset.tab !== tab) show(a.dataset.tab, true);
  });
  addEventListener("popstate", () => { if (!location.hash) show(location.pathname.startsWith("/guides") ? "guides" : "shops", false); });
  const bar = $(".of-st"); bar.hidden = false;
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    st = b.dataset.st;
    bar.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $$(".of-list section[data-state]").forEach((s) => { s.hidden = !!st && s.dataset.state !== st; });
    pins(true);
  });
  document.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]"); if (rm) { FlyListings.remove(rm.dataset.rm, rm); return; }
    const a = e.target.closest("[data-go]"); if (!a) return;
    e.preventDefault();
    const li = document.getElementById(a.dataset.go); if (!li) return;
    $$(".of-list li.on").forEach((x) => x.classList.remove("on"));
    li.classList.add("on"); li.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });
  if (window.L) {
    $("#of-map").hidden = false;
    const touch = matchMedia("(pointer: coarse)").matches;
    map = L.map("of-map", { scrollWheelZoom: false, tap: false, zoomSnap: touch ? 0.25 : 0.5 });
    L.tileLayer("https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, attribution: "USGS The National Map" }).addTo(map);
    layer = L.layerGroup().addTo(map);
    pins(true);
  } else $$(".of-n").forEach((p) => { p.textContent = p.textContent.replace(/ Tap a pin.*$/, ""); });
})();
