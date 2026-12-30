// The picture on the locked grouse page: public/grouse-map-wide.svg and -phone.svg. Run by hand on a machine that has
// private/grouse-data (node scripts/grouse-teaser.mjs); npm run build doesn't. Sightings are counted in squares about 25 miles
// across and only those counts are drawn, as a soft haze, so the file itself holds no spots, names, dates or sources. Private
// field sightings are left out.
import { readFileSync, writeFileSync } from "node:fs";
import { near } from "./home-map.mjs";
const at = (p) => new URL("../" + p, import.meta.url), M = JSON.parse(readFileSync(at("data/map-base.json"), "utf8"));
const font = readFileSync(at("public/fonts/libre-caslon-text.woff2")).toString("base64");
const [head, ...rows] = readFileSync(at("private/grouse-data/grouse_observations.csv"), "utf8").trim().split("\n").map((l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, "")));
const col = (k) => head.indexOf(k), CELL = .36, cells = {}; let total = 0;
for (const r of rows) {
  if (!(+r[col("count")] > 0) || r[col("source")] === "field-sighting") continue;
  const c = [r[col("lng")], r[col("lat")]].map((v, i) => Math.floor(v / (i ? CELL : CELL * 1.24))).join(); cells[c] = (cells[c] || 0) + 1; total++;
}
const most = Math.log(1 + Math.max(...Object.values(cells)));
const haze = Object.entries(cells).map(([c, n]) => { const [a, b] = c.split(",").map(Number); return [((a + .5) * CELL * 1.24 - M.lon0) * M.kx, (M.lat0 - (b + .5) * CELL) * M.k, .12 + .5 * Math.log(1 + n) / most].map((v) => +v.toFixed(2)); });
function draw(box, px, size) {
  const [x, y, w, h] = box, n = (v) => +(v * px).toFixed(2), P = (d) => near(d, box), town = Object.fromEntries(M.towns.map(([t, a, b]) => [t, [a, b]])), tn = P(M.home.TN);
  const rect = `x="${x}" y="${y}" width="${w}" height="${h}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}" width="${Math.round(w / px)}" height="${Math.round(h / px)}"><style>
@font-face{font-family:C;src:url(data:font/woff2;base64,${font}) format("woff2")}
path{fill:none;stroke-linejoin:round;stroke-linecap:round}text{font-family:C,Georgia,serif;fill:#26332B;paint-order:stroke;stroke:#FCFAF2;stroke-width:${n(3.5)};stroke-linejoin:round}</style>
<rect ${rect} fill="#EDE8D8"/><path d="${tn}" style="fill:#FCFAF2;stroke:#3F5247;stroke-width:${n(1.4)}"/>
<path d="${P(M.small)}" style="stroke:#B5CCD4;stroke-width:${n(.8)}"/><path d="${P(M.big)}" style="stroke:#8FB5C3;stroke-width:${n(1.5)}"/><path d="${P(M.lakes)}" style="fill:#C5DBE1;stroke:#8FB5C3;stroke-width:${n(.6)}"/>
${M.peaks.map(([a, b]) => `<path d="${a}" style="fill:#F6F2E4;stroke:#A9B19F;stroke-width:${n(.9)}"/><path d="${b}" style="stroke:#BEC6B4;stroke-width:${n(.7)}"/>`).join("")}
<path d="${tn}" style="stroke:#3F5247;stroke-width:${n(1.4)}"/>
<defs><radialGradient id="h"><stop offset="0" stop-color="#A8301F"/><stop offset=".35" stop-color="#A8301F" stop-opacity=".72"/><stop offset=".7" stop-color="#A8301F" stop-opacity=".2"/><stop offset="1" stop-color="#A8301F" stop-opacity="0"/></radialGradient><clipPath id="t"><path d="${tn}"/></clipPath></defs>
<g clip-path="url(#t)" fill="url(#h)">${haze.map(([a, b, o]) => `<circle cx="${a}" cy="${b}" r="${+(CELL * M.k * 1.25).toFixed(1)}" fill-opacity="${o}"/>`).join("")}</g>
${[["Nashville", 0, -9, "middle"], ["Chattanooga", 0, 19, "middle"], ["Knoxville", 0, -9, "middle"], ["Bristol", -8, -5, "end"]].map(([t, dx, dy, a]) => `<circle cx="${town[t][0]}" cy="${town[t][1]}" r="${n(3)}" fill="#26332B"/><text x="${town[t][0] + n(dx)}" y="${town[t][1] + n(dy)}" text-anchor="${a}" style="font-size:${n(size)}px">${t}</text>`).join("")}
</svg>\n`;
}
writeFileSync(at("public/grouse-map-wide.svg"), draw([60, 78, 470, 200], .52, 17)); writeFileSync(at("public/grouse-map-phone.svg"), draw([60, 74, 470, 214], 1.31, 13));
console.log(total, "sightings in", haze.length, "squares");
