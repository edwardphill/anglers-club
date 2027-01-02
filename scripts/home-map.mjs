// The map at the top of the home page: the site's drawn map with the area it covers brought forward, from Nashville and
// Chattanooga to North Georgia, western North Carolina and Knoxville. A still picture with no pins (the pins are on /shops),
// so it needs no script. npm run build writes public/coverage-wide.svg, public/coverage-phone.svg and public/cast-map-base.svg.
import { ZONE } from "../lib/brand.js";
// Drops the pieces of a path that lie wholly outside the picture. Pieces start with an absolute M and run on in relative steps.
export function near(path, [x, y, w, h]) {
  return path.split(/(?=M)/).filter((s) => {
    const m = /^M(-?[\d.]+),(-?[\d.]+)/.exec(s); if (!m) return true;
    let px = +m[1], py = +m[2], a = px, b = px, c = py, d = py;
    if (/[A-KN-Yb-kn-y]/.test(s.slice(1).replace(/[Zz]/g, ""))) return true;
    for (const [, dx, dy] of s.slice(m[0].length).matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) { px += +dx; py += +dy; a = Math.min(a, px); b = Math.max(b, px); c = Math.min(c, py); d = Math.max(d, py); }
    return b > x && a < x + w && d > y && c < y + h;
  }).join("");
}
// box: what's shown, in map units. px: map units in one screen pixel at the size it's usually seen. names: [text, x, y, anchor].
function draw(M, font, box, px, names, regions) {
  const [x, y, w, h] = box, area = ZONE, n = (v) => +(v * px).toFixed(2), P = (d) => near(d, box), town = Object.fromEntries(M.towns.map(([t, a, b]) => [t, [a, b]]));
  const homes = Object.values(M.home).map(P);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}" width="${Math.round(w / px)}" height="${Math.round(h / px)}"><style>
@font-face{font-family:C;src:url(data:font/woff2;base64,${font}) format("woff2")}
path{fill:none;stroke-linejoin:round;stroke-linecap:round}text{font-family:C,Georgia,serif;fill:#26332B;paint-order:stroke;stroke:#FFFFFF;stroke-width:${n(3.5)};stroke-linejoin:round}</style>
<defs><mask id="m"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/><path d="${area}" style="fill:#000"/></mask></defs>
<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#F1F4F4"/>
<path d="${P(M.others)}" style="fill:#FAFBFB;stroke:#DCE3E3;stroke-width:${n(1)}"/>
${homes.map((d) => `<path d="${d}" style="fill:#FFFFFF;stroke:#8FA09A;stroke-width:${n(1.3)}"/>`).join("")}
<path d="${area}" style="fill:#1F5B45;fill-opacity:.07"/>
<path d="${P(M.small)}" style="stroke:#5AA9CB;stroke-width:${n(1)}"/><path d="${P(M.big)}" style="stroke:#3A8FB5;stroke-width:${n(1.8)}"/><path d="${P(M.lakes)}" style="fill:#BFE0EE;stroke:#4A9CC0;stroke-width:${n(.8)}"/>
${homes.map((d) => `<path d="${d}" style="stroke:#8FA09A;stroke-width:${n(1.3)}"/>`).join("")}
${M.peaks.map(([a, b]) => `<path d="${a}" style="fill:#FFFFFF;stroke:#A3B1AB;stroke-width:${n(1)}"/><path d="${b}" style="stroke:#C3CDC9;stroke-width:${n(.8)}"/>`).join("")}
<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#F1F4F4" fill-opacity=".72" mask="url(#m)"/>
<path d="${area}" style="stroke:#1F5B45;stroke-width:${n(1.2)}"/>
${regions.map(([t, a, b, s]) => `<text x="${a}" y="${b}" text-anchor="middle" style="font-size:${n(s)}px;font-style:italic;fill:#1F5B45">${t}</text>`).join("")}
${names.map(([t, dx, dy, anchor, s]) => { const [a, b] = town[t]; return `<circle cx="${a}" cy="${b}" r="${n(3)}" fill="#26332B"/><text x="${a + n(dx)}" y="${b + n(dy)}" text-anchor="${anchor}" style="font-size:${n(s)}px">${t}</text>`; }).join("")}
</svg>\n`;
}
export function homeMaps(M, font) {
  const names = (big, small, k) => [["Nashville", 0, -9 * k, "middle", big], ["Chattanooga", -7 * k, 5 * k, "end", big], ["Knoxville", 0, -9 * k, "middle", big], ["Asheville", 8 * k, 1, "start", big], ["Boone", 0, 17 * k, "middle", small], ["Bristol", 0, 17 * k, "middle", small]];
  const regions = (s) => [["Middle Tennessee", 128, 186, s], ["North Georgia", 318, 299, s], ["Western North Carolina", 432, 243, s]];
  return { wide: draw(M, font, [-60, 62, 720, 272], .74, names(17, 15, 1.1), regions(14)), phone: draw(M, font, [36, 62, 536, 272], 1.5, names(13, 12, .9), regions(11)),
    // Under the figures on the Cast Map's card. The box is BOX in public/castmap.js.
    cast: draw(M, font, [214, 84, 290, 165], .5, [["Knoxville", 0, 20, "middle", 17], ["Asheville", 0, 21, "middle", 17], ["Bristol", -8, 4, "end", 15]], []) };
}
// The country, small and with no names, for the US Cast Map's card. The box is US in public/castmap.js.
export function usMap(M) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -7 1018 660" width="509" height="330"><style>path{fill:none;stroke-linejoin:round}</style><rect y="-7" width="1018" height="660" fill="#F1F4F4"/>
${Object.values(M.states).map((d) => `<path d="${d}" style="fill:#FFFFFF;stroke:#B4C0BC;stroke-width:1.4"/>`).join("")}<path d="${M.big}" style="stroke:#5AA9CB;stroke-width:1.8"/><path d="${M.lakes}" style="fill:#BFE0EE"/>
${M.peaks.map(([a]) => `<path d="${a}" style="fill:#FFFFFF;stroke:#C3CDC9;stroke-width:1.2"/>`).join("")}</svg>\n`;
}
