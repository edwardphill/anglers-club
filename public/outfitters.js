// The drawn map on /shops and /guides (public/drawn-map.js): a card with links on hover, focus or tap, a Shops / Guides toggle,
// a state filter and zoom. The lists below the map hold the same information.
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const DATA = JSON.parse($("#of-data").textContent), box = $("#of-map"), COLOR = { shops: "#0F3D2E", guides: "#A6491F" };
  let tab = $(".of-tabs [aria-current]").dataset.tab, st = "", map = null, frame = null, card = null, timer = 0, size = "";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const placed = (rows) => rows.map((x, i) => ({ ...x, i })).filter((x) => x.a != null && (!st || x.s === st));
  const pin = (x) => ({ id: x.i, lon: x.o, lat: x.a, color: COLOR[tab], label: x.n });

  function build() {
    const W = box.clientWidth, H = box.clientHeight; if (!W) return;
    size = W + "x" + H; close();
    const old = $("#of-svg"); if (old) old.remove();
    frame = DrawnMap.frame({ x0: -87.5, x1: -81.15, y0: 34.1, y1: 36.95 }, 1000, (1000 * H) / W);
    box.insertAdjacentHTML("afterbegin", DrawnMap.markup("of-svg", frame, ["TN", "NC", "GA"], "Drawn map of Tennessee, western North Carolina and North Georgia"));
    map = DrawnMap.start($("#of-svg"), frame, {
      maxK: 16, focus: true, labelPins: true, group: false, gap: 0.004,
      onPin: (id, m) => { flyTrack("listing_open", { listing: DATA[tab][m.ids[0]].n, kind: tab }); show(m); }, onMiss: close, onHover: (m) => { clearTimeout(timer); if (m) timer = setTimeout(() => show(m), card ? 90 : 30); else later(); },
    });
    pins(); map.pz.set(home());
  }
  // The whole region, or the state that's picked: the same view on both tabs.
  function home() { return st ? map.fit([...placed(DATA.shops), ...placed(DATA.guides)].map(pin), 6) : { k: 1, x: 0, y: 0 }; }
  function pins() { close(); map.pins(placed(DATA[tab]).map(pin)); }

  function close() { clearTimeout(timer); if (card) card.remove(); card = null; }
  const later = () => { clearTimeout(timer); timer = setTimeout(close, 280); };   // time to move from the pin to its card
  const tel = (p) => `<a href="tel:+1${p.replace(/\D/g, "")}">${esc(p)}</a>`;
  function show(m) {
    close(); card = document.createElement("div"); card.className = "of-card";
    const x = DATA[tab][m.ids[0]]; card.dataset.place = x.n;
    card.innerHTML = `<b>${esc(x.n)}</b><p>${x.d ? `<a href="${esc(x.d)}" rel="nofollow noopener" target="_blank">${esc([x.r, x.w].filter(Boolean).join(", "))}</a>` : esc(x.w)}</p>${x.t ? `<p class="muted">${esc(x.t)}</p>` : ""}<p class="c">${x.p ? tel(x.p) : ""}${x.u ? `<a href="${esc(x.u)}" rel="nofollow noopener" target="_blank">${esc(x.u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : ""}</p>${window.FlyListings && FlyListings.on(x.n, x.pg) ? `<button type="button" class="ad-x" data-rm="${esc(x.n)}" data-pg="${esc(x.pg || "")}">Remove</button>` : ""}${x.cl ? `<button type="button" class="cl" data-claim="${esc(x.n)}" data-kind="${tab === "guides" ? "guide" : "shop"}" data-page="${esc(x.pg || "")}">Is this your ${tab === "guides" ? "listing" : "shop"}?</button>` : ""}`;
    card.addEventListener("pointerenter", () => clearTimeout(timer)); card.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") later(); });
    box.append(card);
    const r = box.getBoundingClientRect(), [sx, sy] = map.pz.screenOf(m.x, m.y), px = sx - r.left, py = sy - r.top, cw = card.offsetWidth, ch = card.offsetHeight, up = py - ch - m.r - 8;
    card.style.left = Math.max(8, Math.min(r.width - cw - 8, px - cw / 2)) + "px";
    card.style.top = (up >= 6 ? up : Math.min(r.height - ch - 6, py + m.r + 8)) + "px";
  }
  document.addEventListener("click", (e) => { const rm = e.target.closest("[data-rm]"); if (rm) FlyListings.remove(rm.dataset.rm, rm, rm.dataset.pg); else if (card && !box.contains(e.target)) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  function pick(next, push) {
    tab = next;
    $$(".of-tabs a").forEach((a) => (a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    $$("[data-pane]").forEach((n) => { n.hidden = n.dataset.pane !== tab; });
    document.dispatchEvent(new Event("outfitters:tab"));
    if (push) history.pushState({ tab }, "", "/" + tab);
    flyTrack("view", { path: "/" + tab });
    if (map) pins();
  }
  $(".of-tabs").addEventListener("click", (e) => {
    const a = e.target.closest("a"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); if (a.dataset.tab !== tab) pick(a.dataset.tab, true);
  });
  addEventListener("popstate", () => { if (!location.hash) pick(location.pathname.startsWith("/guides") ? "guides" : "shops", false); });
  const bar = $(".of-st"); bar.hidden = false;
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    st = b.dataset.st; flyTrack("listing_filter", { state: st || "all", kind: tab });
    bar.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $$(".of-list section[data-state]").forEach((s) => { s.hidden = !!st && s.dataset.state !== st; });
    if (map) { pins(); map.pz.animateTo(home()); }
  });
  if (!window.DrawnMap) return;
  $(".of-zoom").addEventListener("click", (e) => { const z = e.target.closest("[data-z]"); if (!z || !map) return; close(); if (z.dataset.z === "all") map.pz.animateTo(home()); else map.pz.zoomStep(+z.dataset.z); });
  box.addEventListener("pointerdown", (e) => { if (card && !card.contains(e.target)) close(); });
  box.hidden = false; build();
  new ResizeObserver(() => { if (box.clientWidth + "x" + box.clientHeight !== size) build(); }).observe(box);
})();
