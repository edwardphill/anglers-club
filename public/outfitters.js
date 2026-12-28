// The drawn map on /shops and /guides: pins on the page's own SVG, a card with links on hover, focus or tap, a
// Shops / Guides toggle and a state filter that moves in closer. The lists below the map hold the same information.
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const DATA = JSON.parse($("#of-data").textContent), box = $("#of-map"), svg = $("#of-svg"), pinG = $("#of-pins"), P = DATA.proj;
  const NS = "http://www.w3.org/2000/svg";
  let tab = $(".of-tabs [aria-current]").dataset.tab, st = "", card = null, open = null, timer = 0;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const xy = (x) => [(x.o - P.lon0) * P.kx, (P.lat0 - x.a) * P.k];

  // The part of the map to show, in map units, shaped to the frame. `u` is one screen pixel in map units.
  function view(pts) {
    const W = box.clientWidth, H = box.clientHeight, pad = W < 600 ? 26 : 46;
    let [x0, y0, x1, y1] = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    const u = Math.max((x1 - x0) / (W - pad * 2), (y1 - y0) / (H - pad * 2), 0.16), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return { x: cx - (W * u) / 2, y: cy - (H * u) / 2, w: W * u, h: H * u, u };
  }
  // Pins that would sit on each other are nudged apart; a thin line leads back to the true spot.
  function settle(ps, v) {
    const gap = 17 * v.u, m = 11 * v.u;
    for (let k = 0; k < 220; k++) {
      let moved = false;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        let dx = ps[j].x - ps[i].x, dy = ps[j].y - ps[i].y, d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        if (d < 1e-6) { dx = Math.cos(i * 2.4 + j); dy = Math.sin(i * 2.4 + j); d = 1; }
        const s = (gap - Math.min(d, gap) + 0.001) / 2 / d; ps[i].x -= dx * s; ps[i].y -= dy * s; ps[j].x += dx * s; ps[j].y += dy * s; moved = true;
      }
      for (const p of ps) { p.x += (p.tx - p.x) * 0.02; p.y += (p.ty - p.y) * 0.02; p.x = Math.max(v.x + m, Math.min(v.x + v.w - m, p.x)); p.y = Math.max(v.y + m, Math.min(v.y + v.h - m, p.y)); }
      if (!moved) break;
    }
  }
  const el = (t, a) => { const n = document.createElementNS(NS, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
  function draw() {
    if (!box.clientWidth) return;
    close();
    const rows = DATA[tab].map((x, i) => ({ x, i })).filter(({ x }) => x.a != null && (!st || x.s === st));
    const all = [...DATA.shops, ...DATA.guides].filter((x) => x.a != null && (!st || x.s === st)).map(xy);   // same frame on both tabs
    if (!all.length) { pinG.textContent = ""; return; }
    const v = view(all), u = v.u;
    svg.setAttribute("viewBox", [v.x, v.y, v.w, v.h].map((n) => n.toFixed(2)).join(" ")); svg.style.setProperty("--u", u.toFixed(4));
    const ps = rows.map(({ x, i }) => { const [tx, ty] = xy(x); return { x: tx, y: ty, tx, ty, row: x, i }; });
    settle(ps, v);
    pinG.textContent = "";
    ps.forEach((p) => { if (Math.hypot(p.x - p.tx, p.y - p.ty) > 9 * u) pinG.append(el("path", { d: `M${p.tx.toFixed(2)},${p.ty.toFixed(2)}L${p.x.toFixed(2)},${p.y.toFixed(2)}`, class: "lead" })); });
    ps.forEach((p) => {
      const g = el("g", { class: "pin", tabindex: "0", role: "button", "aria-label": `${p.row.n}, ${p.row.w}`, transform: `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) scale(${u.toFixed(4)})` });
      g.append(el("circle", { r: 14, class: "hit" }), el("circle", { r: 7, class: "dot" }));
      g.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { clearTimeout(timer); timer = setTimeout(() => show(p, g, v), open ? 90 : 30); } });
      g.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") later(); });
      g.addEventListener("focus", () => { if (g.matches(":focus-visible")) show(p, g, v); });
      g.addEventListener("click", (e) => { e.stopPropagation(); clearTimeout(timer); show(p, g, v); });
      g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(p, g, v); const a = card.querySelector("a"); if (a) a.focus(); } });
      pinG.append(g);
    });
    labels(ps, v);
  }
  // Names give way to pins and to each other: each town tries four sides, a river name moves off its line a little, or is left out.
  function labels(ps, v) {
    const u = v.u, r = 9 * u, used = ps.map((p) => [p.x - r, p.y - r, p.x + r, p.y + r]);
    const free = (b) => b[0] > v.x + 3 * u && b[2] < v.x + v.w - 3 * u && b[1] > v.y + 3 * u && b[3] < v.y + v.h - 3 * u && !used.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
    $$("#of-svg .town").forEach((t) => {
      const x = +t.dataset.x, y = +t.dataset.y, w = t.dataset.n.length * 6.6 * u, h = 13 * u, ok = +t.dataset.r === 1 || !!st;
      const at = ok && [[x + 6 * u, y + 4 * u, "start"], [x - 6 * u, y + 4 * u, "end"], [x, y - 7 * u, "middle"], [x, y + 16 * u, "middle"], [x + 14 * u, y - 10 * u, "start"], [x + 14 * u, y + 18 * u, "start"], [x - 14 * u, y - 10 * u, "end"], [x - 14 * u, y + 18 * u, "end"]].find(([a, b, k]) => { const l = k === "start" ? a : k === "end" ? a - w : a - w / 2; return free([l, b - h * 0.8, l + w, b + h * 0.2]); });
      t.style.display = at ? "" : "none"; if (!at) return;
      const [a, b, k] = at, l = k === "start" ? a : k === "end" ? a - w : a - w / 2, tx = t.querySelector("text"); used.push([l, b - h * 0.8, l + w, b + h * 0.2]);
      tx.setAttribute("x", a.toFixed(2)); tx.setAttribute("y", b.toFixed(2)); tx.setAttribute("text-anchor", k);
    });
    $$("#of-svg .stn, #of-svg .riv").forEach((t) => {
      const riv = t.classList.contains("riv"), x = +t.dataset.x, y = +t.dataset.y, a = (+(t.dataset.a || 0) * Math.PI) / 180, w = t.textContent.length * (riv ? 5.6 : 11) * u, h = (riv ? 11 : 15) * u;
      const W = Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h, H = Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * h, box = (o) => { const cx = x - Math.sin(a) * o * u, cy = y + Math.cos(a) * o * u; return [cx - W / 2, cy - H / 2, cx + W / 2, cy + H / 2]; };
      const o = (!riv ? [0] : t.textContent === "Caney Fork" ? [0, 13, -13, 27, -27] : [0, 8, -8]).find((k) => free(box(k))), ok = o !== undefined, b = ok && box(o);
      if (ok && riv) t.setAttribute("transform", `translate(${((b[0] + b[2]) / 2).toFixed(2)} ${((b[1] + b[3]) / 2).toFixed(2)}) rotate(${t.dataset.a})`);
      t.style.display = ok ? "" : "none"; if (ok) used.push(b);
    });
  }

  function close() { clearTimeout(timer); if (card) card.remove(); card = null; if (open) open.classList.remove("on"); open = null; }
  const later = () => { clearTimeout(timer); timer = setTimeout(close, 260); };   // time to move from the pin to its card
  function show(p, g, v) {
    if (open === g) return;
    close(); open = g; g.classList.add("on");
    const x = p.row; card = document.createElement("div"); card.className = "of-card";
    card.innerHTML = `<b>${esc(x.n)}</b><p>${x.d ? `<a href="${esc(x.d)}" rel="nofollow noopener" target="_blank">${esc([x.r, x.w].filter(Boolean).join(", "))}</a>` : esc(x.w)}</p>${x.t ? `<p class="muted">${esc(x.t)}</p>` : ""}<p class="c">${x.p ? `<a href="tel:+1${x.p.replace(/\D/g, "")}">${esc(x.p)}</a>` : ""}${x.u ? `<a href="${esc(x.u)}" rel="nofollow noopener" target="_blank">${esc(x.u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : ""}</p>${window.FlyListings && FlyListings.on() ? `<button type="button" class="ad-x" data-rm="${esc(x.n)}">Remove</button>` : ""}`;
    card.addEventListener("pointerenter", () => clearTimeout(timer)); card.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") later(); });
    card.addEventListener("keydown", (e) => { if (e.key === "Escape") { close(); g.focus(); } });
    box.append(card);
    const W = box.clientWidth, H = box.clientHeight, px = (p.x - v.x) / v.u, py = (p.y - v.y) / v.u, cw = card.offsetWidth, ch = card.offsetHeight;
    card.style.left = Math.max(8, Math.min(W - cw - 8, px - cw / 2)) + "px";
    card.style.top = (py - ch - 13 >= 6 ? py - ch - 13 : Math.min(H - ch - 6, py + 13)) + "px";
  }
  document.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]"); if (rm) { FlyListings.remove(rm.dataset.rm, rm); return; }
    if (card && !card.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  function pick(next, push) {
    tab = next;
    $$(".of-tabs a").forEach((a) => (a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    $$("[data-pane]").forEach((n) => { n.hidden = n.dataset.pane !== tab; });
    box.dataset.tab = tab; document.dispatchEvent(new Event("outfitters:tab"));
    if (push) history.pushState({ tab }, "", "/" + tab);
    draw();
  }
  $(".of-tabs").addEventListener("click", (e) => {
    const a = e.target.closest("a"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); if (a.dataset.tab !== tab) pick(a.dataset.tab, true);
  });
  addEventListener("popstate", () => { if (!location.hash) pick(location.pathname.startsWith("/guides") ? "guides" : "shops", false); });
  const bar = $(".of-st"); bar.hidden = false;
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    st = b.dataset.st;
    bar.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $$(".of-list section[data-state]").forEach((s) => { s.hidden = !!st && s.dataset.state !== st; });
    draw();
  });
  box.hidden = false; box.dataset.tab = tab; draw();
  let w = box.clientWidth; new ResizeObserver(() => { if (box.clientWidth !== w) { w = box.clientWidth; draw(); } }).observe(box);
})();
