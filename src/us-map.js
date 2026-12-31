// The drawn map of the whole country under the US Cast Map, in the look of src/drawn-map.js, which moves it, names it and puts pins on it.
// npm run build joins this with data/us-map.json and lib/us-proj.js into public/us-map.js.
//   USMap.frame(W, H)            fits the 50 states in a W x H drawing
//   USMap.markup(id, f, label)   the SVG; each state is a path with data-st, so it can be lit
//   USMap.base, USMap.show       what DrawnMap.start needs to name it
const USMap = (() => {
  const M = US_BASE, WIDE = 1018, TALL = 660;
  function frame(W, H) {
    const s = Math.min(W / WIDE, H / TALL), tx = (W - WIDE * s) / 2, spare = H - TALL * s, ty = Math.min(8, spare / 2) + 7 * s;   // the space left goes under the country, for the figure to drag
    return { W, H, s, tx, ty, perDeg: 24 * s, proj: (lon, lat) => { const [x, y] = usXY(lon, lat); return [tx + x * s, ty + y * s]; } };
  }
  function markup(id, f, label) {
    window.DrawnMap.style();
    const each = (cls) => Object.keys(M.states).map((k) => `<path class="${cls}" data-st="${k}" d="${M.states[k]}"/>`).join("");
    return `<svg id="${id}" class="dm us" viewBox="0 0 ${f.W} ${f.H}" role="group" aria-label="${label}"><g class="z"><g transform="translate(${f.tx.toFixed(3)} ${f.ty.toFixed(3)}) scale(${f.s.toFixed(5)})">
      <g class="us-land">${each("hm")}</g><g class="us-lit"></g><path class="r2" d="${M.small}"/><path class="r1" d="${M.big}"/><path class="lk" d="${M.lakes}"/><g class="us-line">${each("ln")}</g>
      <g class="us-pk">${M.peaks.map(([a, b]) => `<path class="pk" d="${a}"/><path class="sh" d="${b}"/>`).join("")}</g></g>
      <g class="names" aria-hidden="true"></g><g class="marks"></g></g></svg>`;
  }
  return { frame, markup, names: M.names, mid: M.mid, base: { towns: M.towns, rivers: [], states: Object.keys(M.mid).map((k) => [k, ...M.mid[k]]) }, show: { t1: 21, t2: 45, st: [12, 60], pin: 60, stw: 13 } };
})();
