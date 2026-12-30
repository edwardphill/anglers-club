// The drawn map of the Southeast, shared by the shops and guides page and the stocking tab: land, rivers and mountains from
// data/map-base.json, pins that gather into a numbered circle when they'd overlap, names that stay out of the way, and
// pan and zoom (src/pan-zoom.js). npm run build joins the three into public/drawn-map.js.
//   DrawnMap.frame(B, W, H)          a projection that fits lon/lat box B in a W x H drawing: { proj, height }
//   DrawnMap.markup(id, f, home, extra)   the SVG; `home` are the states to bring forward, `extra` is drawn over the land
//   DrawnMap.start(svg, f, opts)     pan, zoom, names and pins; returns { pz, pins(list), at(x, y, tol), home(z) }
const DrawnMap = (() => {
  const M = MAP_BASE, NS = "http://www.w3.org/2000/svg";
  const CSS = `
@font-face{font-family:"Libre Caslon Text";src:url(/fonts/libre-caslon-text.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Libre Caslon Text";font-style:italic;src:url(/fonts/libre-caslon-text-italic.woff2) format("woff2");font-display:swap}
.dm{display:block;width:100%;height:auto;touch-action:pan-y;user-select:none;-webkit-user-select:none;background:#E9E4D2}.dm .ga-nm{fill:#26332B;stroke-width:3px}.dm.zoomed{touch-action:none;cursor:grab}.dm.dragging{cursor:grabbing}
.dm path{vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round;fill:none}
.dm .oth{fill:#EDE8D8;stroke:#D2CBB4;stroke-width:1}.dm .away{fill:#F4F0E3;stroke:#B9B8A2;stroke-width:1}.dm .hm{fill:#FCFAF2;stroke:#3F5247;stroke-width:1.4}.dm .wash{stroke:#A9B48F;stroke-opacity:.3;stroke-width:13}
.dm .lk{fill:#C5DBE1;stroke:#79A2B1;stroke-width:.8}.dm .r1{stroke:#6F9DAF;stroke-width:1.9}.dm .r2{stroke:#8FB5C3;stroke-width:1.1}
.dm .pk{fill:#F6F2E4;stroke:#6E7C66;stroke-width:1.1}.dm .sh{stroke:#93A088;stroke-width:.9}
.dm text{font-family:"Libre Caslon Text",Georgia,serif;fill:#26332B;text-anchor:middle;paint-order:stroke;stroke:#FCFAF2;stroke-linejoin:round;pointer-events:none}
.dm .tn text{font-size:13px;stroke-width:3.5px}.dm .tn.t2 text{font-size:12px;fill:#4B5A50}.dm .tn.t3 text{font-size:11.5px;fill:#5F6D63}.dm .tn circle{fill:#26332B}.dm .tn.t3 circle{fill:#5F6D63}
.dm .rv{font-size:11.5px;font-style:italic;fill:#3C6B7E;stroke-width:3px}.dm .st{font-size:14px;letter-spacing:3px;fill:#8B8E78;stroke:none}
.dm .pn text{font-size:12px;font-family:Inter,system-ui,sans-serif;font-weight:600;stroke-width:3.5px}
.dm .pn.on text{font-size:14px;font-weight:700;stroke-width:4.5px}
.dm .mk{cursor:pointer;outline:none}.dm .mk .hit{fill:transparent}.dm .mk .dot{stroke:#fff;stroke-width:2}.dm .mk .ring{fill:none;stroke:#B3382C;stroke-width:2}
.dm .mk .num{font:600 12px Inter,system-ui,sans-serif;fill:#fff;stroke:none}.dm .mk .halo{fill-opacity:.22}
.dm .mk:hover .dot,.dm .mk.on .dot{stroke:#26332B}.dm .mk:focus-visible .dot{stroke:#26332B;stroke-width:3}`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let styled = false;
  function style() { if (styled) return; styled = true; document.head.append(Object.assign(document.createElement("style"), { textContent: CSS })); }

  function frame(B, W, H) {
    const K = M.kx / M.k, sc = W / ((B.x1 - B.x0) * K), h = (B.y1 - B.y0) * sc, VH = Math.round(H || h), oy = (VH - h) / 2, s = sc / M.k;
    return { W, H: VH, contentH: h, perDeg: sc * K, proj: (lon, lat) => [(lon - B.x0) * K * sc, oy + (B.y1 - lat) * sc],
      s, tx: (M.lon0 - B.x0) * K * sc, ty: oy + (B.y1 - M.lat0) * sc };
  }
  function markup(id, f, home, label, extra) {
    style();
    const front = home.map((k) => M.home[k]), back = Object.keys(M.home).filter((k) => !home.includes(k)).map((k) => M.home[k]);
    return `<svg id="${id}" class="dm" viewBox="0 0 ${f.W} ${f.H}" role="group" aria-label="${esc(label)}"><g class="z"><g transform="translate(${f.tx.toFixed(3)} ${f.ty.toFixed(3)}) scale(${f.s.toFixed(5)})">
      <path class="oth" d="${M.others}"/>${back.map((d) => `<path class="away" d="${d}"/>`).join("")}${front.map((d, i) => `<clipPath id="${id}-c${i}"><path d="${d}"/></clipPath><path class="hm" d="${d}"/><path class="wash" d="${d}" clip-path="url(#${id}-c${i})"/>`).join("")}
      <path class="r2" d="${M.small}"/><path class="r1" d="${M.big}"/><path class="lk" d="${M.lakes}"/>${front.map((d) => `<path class="hm" style="fill:none" d="${d}"/>`).join("")}
      <g>${M.peaks.map(([a, b]) => `<path class="pk" d="${a}"/><path class="sh" d="${b}"/>`).join("")}</g></g>
      <g class="names" aria-hidden="true"></g>${extra || ""}<g class="marks"></g></g></svg>`;
  }

  // Pins that share a town or a street are moved a hair apart, so zooming in always separates them.
  function part(list, gap) {
    const p = list.map((x, i) => ({ x: x.lon * 0.81 + 1e-5 * Math.cos(i * 2.4), y: x.lat + 1e-5 * Math.sin(i * 2.4) }));
    for (let n = 0, moved = true; n < 300 && moved; n++) {
      moved = false;
      for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
        const dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, d = Math.hypot(dx, dy) || 1e-9;
        if (d >= gap) continue;
        const s = (gap * 1.02 - d) / 2 / d; p[i].x -= dx * s; p[i].y -= dy * s; p[j].x += dx * s; p[j].y += dy * s; moved = true;
      }
    }
    return p.map((q) => [q.x / 0.81, q.y]);
  }

  // The towns the map can name, for a search box: { n, st, lon, lat }.
  const towns = () => M.towns.map(([n, x, y, , st]) => ({ n, st, lon: M.lon0 + x / M.kx, lat: M.lat0 - y / M.k }));

  // opts: maxK, onPin(id, el), onHover(mark | null, el), focus (pins can be tabbed to), labelPins (pins are named once zoomed in), labelAt (how far in, in pixels per degree; the picked pin is then named at any zoom); a map with marks of its own
  // (Georgia) takes the raw events with onHoverAt and onTapAt, and keeps names off them with blocks(u)
  // group: false keeps every pin separate. A pin is { id, lon, lat, color, ring, label, hollow }. A mark is what's drawn: { ids, x, y, r, color, ring }.
  function start(svg, f, opts) {
    const z = svg.querySelector(".z"), names = svg.querySelector(".names"), marksG = svg.querySelector(".marks");
    let pins = [], marks = [], level = NaN, timer = 0, sel = null;
    const base = (x, y) => [f.tx + x * f.s, f.ty + y * f.s];
    const words = [
      ...M.towns.map(([n, x, y, r]) => ({ n, k: "tn", r, p: base(x, y) })),
      ...M.rivers.map(([n, x, y, a], i) => ({ n, k: "rv", r: i < 6 ? 1 : 2, a, p: base(x, y) })),
      ...M.states.map(([n, x, y]) => ({ n, k: "st", r: 1, p: base(x, y) })),
    ];
    const el = (html) => { const g = document.createElementNS(NS, "g"); g.innerHTML = html; return g; };
    const pz = makePanZoom(svg, z, f.W, f.H, {
      maxK: opts.maxK || 30, onZoom: () => draw(), onLeave: () => { hover(null); if (opts.onLeave) opts.onLeave(); }, onHover: opts.onHoverAt || ((e) => hover(at(e.clientX, e.clientY, 5))),
      onTap: opts.onTapAt || ((e) => { const m = at(e.clientX, e.clientY, e.pointerType === "mouse" ? 5 : 16); if (m) press(m); else if (opts.onMiss) opts.onMiss(); }),
    });
    const px = () => pz.unit();   // one screen pixel in map units
    function press(m) {
      if (m.ids.length === 1) { opts.onPin(m.ids[0], m); return; }
      const q = m.pins, xs = q.map((p) => p.x), ys = q.map((p) => p.y), pad = 60 * px() * pz.Z.k;
      const t = pz.fitZ(Math.min(...xs) - .01, Math.min(...ys) - .01, Math.max(...xs) + .01, Math.max(...ys) + .01);
      // Close enough to pull the nearest two apart, and no closer, so what's around them stays in view.
      let near = Infinity; q.forEach((a, i) => q.slice(i + 1).forEach((b) => { near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); }));
      const k = Math.min(opts.maxK || 30, Math.max(pz.Z.k * 1.7, Math.min(t.k * (f.W - pad * 2) / f.W * .8, 32 / (near * pz.ppu))));
      hover(null); pz.centerOn((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, k);
    }
    let over = null;
    function hover(m) { if (m === over) return; over = m; svg.style.cursor = m ? "pointer" : ""; if (opts.onHover) opts.onHover(m); }
    function at(cx, cy, tol) {
      let best = null, bd = Infinity;
      marks.forEach((m) => { const [sx, sy] = pz.screenOf(m.x, m.y), d = Math.hypot(sx - cx, sy - cy) - m.r; if (d < tol && d < bd) { bd = d; best = m; } });
      return best;
    }
    // group: false keeps every pin on the map. Ones that would cover each other are eased apart by a few pixels.
    function ease() {
      const u = px(), r = f.perDeg / u < 70 ? 4.6 : f.perDeg / u < 130 ? 6 : 7, gap = (2 * r + 2.5) * u, p = pins.map((q) => ({ x: q.x, y: q.y }));
      for (let n = 0, moved = true; n < 160 && moved; n++) {
        moved = false;
        for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
          let dx = p[j].x - p[i].x, dy = p[j].y - p[i].y; const d = Math.hypot(dx, dy) || 1e-9; if (d >= gap) continue;
          const s = (gap - d) / 2 / d; p[i].x -= dx * s; p[i].y -= dy * s; p[j].x += dx * s; p[j].y += dy * s; moved = true;
        }
        if (n < 120) p.forEach((q, i) => { q.x += (pins[i].x - q.x) * .03; q.y += (pins[i].y - q.y) * .03; });
      }
      return { r, out: pins.map((q, i) => ({ pins: [q], ids: [q.id], x: p[i].x, y: p[i].y })) };
    }
    function gather() {
      if (opts.group === false) { const e = ease(); place(e.out, e.r); return; }
      const u = px(), R = 21 * u, out = [];
      const order = [...pins].sort((a, b) => (b.id === sel) - (a.id === sel) || a.x - b.x);
      order.forEach((p) => {
        const m = p.id === sel ? null : out.filter((c) => c.ids[0] !== sel).map((c) => [Math.hypot(c.x - p.x, c.y - p.y), c]).filter(([d]) => d < R).sort((a, b) => a[0] - b[0])[0];
        if (!m) { out.push({ pins: [p], ids: [p.id], x: p.x, y: p.y }); return; }
        const c = m[1], n = c.pins.length; c.x = (c.x * n + p.x) / (n + 1); c.y = (c.y * n + p.y) / (n + 1); c.pins.push(p); c.ids.push(p.id);
      });
      // Averages drift, so circles that ended up touching are joined.
      for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j]; if (a.ids[0] === sel || b.ids[0] === sel || Math.hypot(a.x - b.x, a.y - b.y) > (a.pins.length > 1 && b.pins.length > 1 ? R * 1.5 : R * 1.1)) continue;
        const n = a.pins.length, k = b.pins.length; a.x = (a.x * n + b.x * k) / (n + k); a.y = (a.y * n + b.y * k) / (n + k); a.pins.push(...b.pins); a.ids.push(...b.ids); out.splice(j, 1); i = -1; break;
      }
      place(out, 7);
    }
    function place(out, small) {
      marks = out.map((m) => {
        const n = m.ids.length, one = m.pins[0], same = m.pins.every((p) => p.color === one.color);
        return { ...m, r: n === 1 ? (one.id === sel ? small + 2.5 : small) : 11 + Math.min(6, Math.sqrt(n)), color: same ? one.color : "#33463B", ring: m.pins.some((p) => p.ring) };
      });
      over = null;
      marksG.textContent = "";
      marks.forEach((m) => {
        const n = m.ids.length;
        m.el = el(`${n > 1 ? `<circle class="halo" r="${m.r + 4}" fill="${m.color}"/>` : `<circle class="hit" r="${opts.group === false ? m.r + 2 : 14}"/>`}${m.ring ? `<circle class="ring" r="${m.r + 4}"/>` : ""}${n === 1 && m.pins[0].hollow ? `<circle class="dot" r="${m.r - .6}" fill="#fff" style="stroke:${m.color};stroke-width:2.2"/>` : `<circle class="dot" r="${m.r}" fill="${m.color}"${small < 5 ? ` style="stroke-width:1.2"` : ""}/>`}${n > 1 ? `<text class="num" dy=".35em">${n}</text>` : ""}`);
        m.el.setAttribute("class", "mk" + (m.ids[0] === sel ? " on" : ""));
        if (opts.focus) {
          m.el.setAttribute("tabindex", "0"); m.el.setAttribute("role", "button"); m.el.setAttribute("aria-label", n > 1 ? `${n} here. Zoom in.` : m.pins[0].label);
          m.el.addEventListener("focus", () => { if (m.el.matches(":focus-visible")) hover(m); });
          m.el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(m); } });
        }
        marksG.append(m.el);
      });
    }
    // Names go where nothing else is: big towns first, then rivers, then small towns once there's room for them.
    function name() {
      const u = px(); if (!u) return;
      const { k, x, y } = pz.Z, v = [-x / k, -y / k, (f.W - x) / k, (f.H - y) / k], deg = f.perDeg / u, used = marks.map((m) => [m.x - (m.r + 3) * u, m.y - (m.r + 3) * u, m.x + (m.r + 3) * u, m.y + (m.r + 3) * u]); if (opts.blocks) used.push(...opts.blocks(u));
      const free = (b) => b[0] > v[0] + 4 * u && b[2] < v[2] - 4 * u && b[1] > v[1] + 4 * u && b[3] < v[3] - 4 * u && !used.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
      const out = [];
      const beside = (px0, py0, w, h, r) => [[r, 0, 0], [-r - w, 0, 0], [-w / 2, -r - h / 2, 0], [-w / 2, r + h / 2, 0], [r * .7, -r - h * .2, 0], [r * .7, r + h * .2, 0], [-r * .7 - w, -r - h * .2, 0], [-r * .7 - w, r + h * .2, 0]].map(([dx, dy]) => [px0 + dx * u, py0 + (dy - h / 2) * u, px0 + (dx + w) * u, py0 + (dy + h / 2) * u]).find(free);
      const near = (x0, y0, w, h, r) => beside(x0, y0, w, h, r) || beside(x0, y0, w, h, r + 13) || beside(x0, y0, w, h, r + 26);   // past a pin that sits on the town
      const put = (b, cls, body, a) => { used.push(b); out.push(`<g class="${cls}" transform="translate(${((b[0] + b[2]) / 2).toFixed(2)} ${((b[1] + b[3]) / 2).toFixed(2)}) scale(${u.toFixed(5)})${a ? ` rotate(${a})` : ""}"><text dy=".35em" ${cls === "rv" || cls === "st" ? `class="${cls}"` : ""}>${body}</text></g>`); };
      const town = (w) => { const W = w.n.length * 6.7 + 6, b = (w.r === 1 ? near : beside)(w.p[0], w.p[1], W, 15, 6); if (!b) return; put(b, "tn t" + w.r, esc(w.n)); used.push([w.p[0] - 3 * u, w.p[1] - 3 * u, w.p[0] + 3 * u, w.p[1] + 3 * u]); out.push(`<g class="tn" transform="translate(${w.p[0].toFixed(2)} ${w.p[1].toFixed(2)}) scale(${u.toFixed(5)})"><circle r="2.2"/></g>`); };
      const river = (w) => {
        const a = (w.a * Math.PI) / 180, L = w.n.length * 5.9 + 4, W = Math.abs(Math.cos(a)) * L + Math.abs(Math.sin(a)) * 13, H = Math.abs(Math.sin(a)) * L + Math.abs(Math.cos(a)) * 13;
        const b = [-8, 9, 0, ...(w.r === 1 ? [-20, 20, -29, 29] : [])].map((o) => { const cx = w.p[0] - Math.sin(a) * o * u, cy = w.p[1] + Math.cos(a) * o * u; return [cx - (W * u) / 2, cy - (H * u) / 2, cx + (W * u) / 2, cy + (H * u) / 2]; }).find(free);
        if (b) put(b, "rv", esc(w.n), w.a);
      };
      const T = (r) => words.filter((w) => w.k === "tn" && w.r === r), Rv = (r) => words.filter((w) => w.k === "rv" && w.r === r);
      const pin = (m, cw, cls) => { const t = m.pins[0].label, s = t.length > 30 ? t.slice(0, 29) + "…" : t, b = beside(m.x, m.y, s.length * cw + 4, 15, m.r + 5); if (b) put(b, cls, esc(s)); };
      if (opts.labelAt) marks.filter((m) => m.ids[0] === sel).forEach((m) => pin(m, 7.6, "pn on"));   // the picked pin is named first, at any zoom
      // Big towns' dots are held first, so no name lands on one. The Caney Fork is short and hemmed in, so it goes before the towns.
      T(1).forEach((w) => { w.dot = [w.p[0] - 3 * u, w.p[1] - 3 * u, w.p[0] + 3 * u, w.p[1] + 3 * u]; used.push(w.dot); });
      Rv(1).filter((w) => w.n === "Caney Fork").forEach(river); T(1).forEach(town);
      if (opts.labelPins && deg > (opts.labelAt || 260)) marks.filter((m) => m.ids.length === 1 && !(opts.labelAt && m.ids[0] === sel) && m.x > v[0] && m.x < v[2] && m.y > v[1] && m.y < v[3]).slice(0, 40).forEach((m) => pin(m, 6.5, "pn"));
      Rv(1).filter((w) => w.n !== "Caney Fork").forEach(river);
      if (deg > 60) words.filter((w) => w.k === "st").forEach((w) => { const W = w.n.length * 11.4, b = [w.p[0] - (W / 2) * u, w.p[1] - 9 * u, w.p[0] + (W / 2) * u, w.p[1] + 9 * u]; if (deg < 260 && free(b)) put(b, "st", esc(w.n)); });
      if (deg > 95) Rv(2).forEach(river);
      if (deg > 130) T(2).forEach(town);
      if (deg > 240) T(3).forEach(town);
      names.innerHTML = out.join("");
    }
    // Every frame of a pan or zoom keeps marks and names the same size on screen; regrouping waits for a real change of scale,
    // and names are placed again once the map stops moving.
    function draw() {
      const u = px(); if (!u) return;
      const l = Math.round(Math.log2(1 / u) * 5);
      if (l !== level) { level = l; gather(); }
      marks.forEach((m) => m.el.setAttribute("transform", `translate(${m.x.toFixed(2)} ${m.y.toFixed(2)}) scale(${u.toFixed(5)})`));
      if (names.childNodes.length) names.childNodes.forEach((g) => { const t = g.getAttribute("transform"); g.setAttribute("transform", t.replace(/scale\([^)]*\)/, `scale(${u.toFixed(5)})`)); });
      clearTimeout(timer); timer = setTimeout(name, names.childNodes.length ? 90 : 0);
      if (opts.onDraw) opts.onDraw(u, pz);
    }
    return {
      pz, at, marks: () => marks, redraw: () => { level = NaN; pz.apply(); },
      pins(list, selected) { const p = part(list, opts.gap || 0.012); pins = list.map((q, i) => { const [x, y] = f.proj(...p[i]); return { ...q, x, y }; }); sel = selected == null ? null : selected; level = NaN; pz.apply(); },
      fit(list, max) { const p = list.map((q) => f.proj(q.lon, q.lat)), m = f.W * .06, t = pz.fitZ(Math.min(...p.map((q) => q[0])) - m, Math.min(...p.map((q) => q[1])) - m, Math.max(...p.map((q) => q[0])) + m, Math.max(...p.map((q) => q[1])) + m); if (t.k > max) { const cx = (f.W / 2 - t.x) / t.k, cy = (f.H / 2 - t.y) / t.k; return { k: max, x: f.W / 2 - cx * max, y: f.H / 2 - cy * max }; } return t; },
    };
  }
  return { frame, markup, start, towns };
})();
