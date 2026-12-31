/* ---------- pan and zoom for the SVG maps ---------- */
// Drag to pan, pinch or Ctrl/trackpad scroll to zoom, plain scroll keeps scrolling the page until
// the map is zoomed in. Taps (no movement) go to opts.onTap. Coordinates are the SVG's viewBox
// units (W x H); zg is the group that gets the transform.
function makePanZoom(svg, zg, W, H, opts = {}) {
  const maxK = opts.maxK || 16, cH = opts.contentH || H, ptr = new Map();   // contentH: the drawing's own height when the frame is taller
  let drag = null, anim = 0;
  const pz = { Z: { k: 1, x: 0, y: 0 }, ppu: 0, W, H };
  const clamp = (z) => { const k = Math.max(1, Math.min(maxK, z.k)); return { k, x: Math.min(0, Math.max(W - W * k, z.x)), y: cH * k <= H ? (H - cH * k) / 2 : Math.min(0, Math.max(H - cH * k, z.y)) }; };
  const toView = (cx, cy) => { const r = svg.getBoundingClientRect(); return [(cx - r.left) * W / r.width, (cy - r.top) * H / r.height]; };
  pz.apply = () => {
    const { k, x, y } = pz.Z;
    zg.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(4)})`);
    svg.classList.toggle("zoomed", k > 1.01);
    const w = svg.getBoundingClientRect().width;
    if (w) pz.ppu = w / W;
    if (opts.onZoom) opts.onZoom(pz);
  };
  pz.unit = () => (pz.ppu ? 1 / (pz.ppu * pz.Z.k) : 0);       // one screen pixel, in map units
  pz.screenOf = (px, py) => { const r = svg.getBoundingClientRect(), s = r.width / W, { k, x, y } = pz.Z; return [r.left + (px * k + x) * s, r.top + (py * k + y) * s]; };
  pz.mapOf = (cx, cy) => { const r = svg.getBoundingClientRect(), s = r.width / W, { k, x, y } = pz.Z; return [((cx - r.left) / s - x) / k, ((cy - r.top) / s - y) / k]; };   // screen to map units
  pz.set = (z) => { cancelAnimationFrame(anim); pz.Z = clamp(z); pz.apply(); };
  pz.zoomAt = (f, px, py) => { const { k, x, y } = pz.Z, nk = Math.max(1, Math.min(maxK, k * f)); pz.set({ k: nk, x: px - (px - x) * (nk / k), y: py - (py - y) * (nk / k) }); };
  pz.animateTo = (t) => {
    t = clamp(t);
    cancelAnimationFrame(anim);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { pz.Z = t; pz.apply(); return; }
    const a = { ...pz.Z }, ca = [(W / 2 - a.x) / a.k, (H / 2 - a.y) / a.k], cb = [(W / 2 - t.x) / t.k, (H / 2 - t.y) / t.k];
    const t0 = performance.now(), dur = 460;
    const step = (now) => {
      let p = Math.min(1, (now - t0) / dur);
      p = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const k = a.k * Math.pow(t.k / a.k, p), cx = ca[0] + (cb[0] - ca[0]) * p, cy = ca[1] + (cb[1] - ca[1]) * p;
      pz.Z = p >= 1 ? t : clamp({ k, x: W / 2 - cx * k, y: H / 2 - cy * k });
      pz.apply();
      if (p < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  };
  pz.centerOn = (px, py, k) => pz.toK(px, py, Math.max(1, Math.min(maxK, k)));   // held to the limit first, or the middle would slide away
  pz.toK = (px, py, k) => pz.animateTo({ k, x: W / 2 - px * k, y: H / 2 - py * k });
  pz.zoomStep = (f) => { const { k, x, y } = pz.Z; pz.centerOn((W / 2 - x) / k, (H / 2 - y) / k, k * f); };
  pz.fitZ = (x0, y0, x1, y1) => { const k = Math.min(maxK, W / (x1 - x0), H / (y1 - y0)); return { k, x: W / 2 - ((x0 + x1) / 2) * k, y: H / 2 - ((y0 + y1) / 2) * k }; };
  pz.fit = (x0, y0, x1, y1, fitMax = 9, pad = 10) => {
    const k = Math.max(1, Math.min(fitMax, W / (x1 - x0 + pad * 2), H / (y1 - y0 + pad * 2)));
    pz.centerOn((x0 + x1) / 2, (y0 + y1) / 2, k);
  };
  const mid = (p, q) => toView((p.x + q.x) / 2, (p.y + q.y) / 2);
  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    cancelAnimationFrame(anim);
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 1) drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, moved: false, z: { ...pz.Z } };
    else if (ptr.size === 2) {
      const [p, q] = [...ptr.values()];
      drag = { pinch: true, d0: Math.max(10, Math.hypot(p.x - q.x, p.y - q.y)), m0: mid(p, q), z: { ...pz.Z }, moved: true };
      if (opts.onLeave) opts.onLeave();
    }
  });
  svg.addEventListener("pointermove", (e) => {
    if (!ptr.has(e.pointerId)) { if (e.pointerType === "mouse" && opts.onHover) opts.onHover(e); return; }
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = drag;
    if (!d) return;
    if (d.pinch) {
      if (ptr.size < 2) return;
      const [p, q] = [...ptr.values()], m = mid(p, q);
      const k = Math.max(1, Math.min(maxK, d.z.k * Math.hypot(p.x - q.x, p.y - q.y) / d.d0));
      const mp = [(d.m0[0] - d.z.x) / d.z.k, (d.m0[1] - d.z.y) / d.z.k];
      pz.Z = clamp({ k, x: m[0] - mp[0] * k, y: m[1] - mp[1] * k });
      pz.apply();
      return;
    }
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      d.moved = true;
      if (opts.onLeave) opts.onLeave();
      if (pz.Z.k > 1.01) { try { svg.setPointerCapture(e.pointerId); } catch (_) {} svg.classList.add("dragging"); }
    }
    if (d.z.k > 1.01) {
      const s = W / svg.getBoundingClientRect().width;
      pz.Z = clamp({ k: d.z.k, x: d.z.x + dx * s, y: d.z.y + dy * s });
      pz.apply();
    }
  });
  const end = (e) => {
    if (!ptr.has(e.pointerId)) return;
    ptr.delete(e.pointerId);
    const d = drag;
    if (e.type === "pointerup" && d && !d.pinch && !d.moved && d.id === e.pointerId && opts.onTap) opts.onTap(e);
    if (!ptr.size) { drag = null; svg.classList.remove("dragging"); }
    else if (d && d.pinch) { const [id, p] = [...ptr.entries()][0]; drag = { id, sx: p.x, sy: p.y, moved: true, z: { ...pz.Z } }; }
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && opts.onLeave) opts.onLeave(); });
  svg.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && pz.Z.k <= 1.001) return;
    e.preventDefault();
    const [px, py] = toView(e.clientX, e.clientY);
    pz.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0025) * (e.deltaMode === 1 ? 16 : 1)), px, py);
  }, { passive: false });
  return pz;
}
