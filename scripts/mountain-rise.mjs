// The end of the home page: the skyline of public/ridge.svg again, large, its five bands coming up one behind another as the
// page is scrolled to its end, with Mount Le Conte's height counting up beside the peak. The styles are in src/club.html
// ("Home: the mountain rises"); there is no script. It is only decoration, so screen readers skip it.
export function mountainRise(ridgeSvg) {
  const bands = [...ridgeSvg.matchAll(/fill="(#\w+)" d="M([^"]+?)L2400,300L0,300Z"/g)];
  if (bands.length !== 5) throw new Error("public/ridge.svg no longer has five bands ending at L2400,300L0,300Z");
  const r = Math.round, tenth = (n) => Math.round(n * 10) / 10;
  const layers = bands.map(([, color, d], i) => {
    const p = d.split("L").map((s) => s.split(",").map(Number)).filter((q, j, all) => !j || q[0] !== all[j - 1][0]);
    // Curves through the midpoints, so no corners show at this size. Each band runs on below the picture, so none shows its foot while it moves.
    let x = 0, y = r(p[0][1]), path = `M0 ${y}`;
    for (let j = 1; j < p.length - 1; j++) {
      const mx = (p[j][0] + p[j + 1][0]) / 2, my = (p[j][1] + p[j + 1][1]) / 2;
      path += `q${r(p[j][0]) - x} ${tenth(p[j][1] - y)} ${r(mx) - x} ${tenth(my - y)}`;
      x = r(mx); y = tenth(my);
    }
    return `<svg class="r${i}" viewBox="0 40 2400 260" preserveAspectRatio="none"><path fill="${color}" d="${path}L2400 ${p.at(-1)[1]}V600H0z"/></svg>`;
  });
  return `<div class="rise" aria-hidden="true">${layers.join("")}<p class="peak"><b>Mount Le Conte</b><span></span></p></div>`;
}
