#!/usr/bin/env node
// Makes the two things the admin page's visitor maps need that the site didn't have:
//   public/state-map.js         the outline of each state and where its number goes, and county lines around us, from the us-atlas package (Census Bureau, public domain)
//   data/nearby-towns.json   where towns are in the states around ours, from the cities.json package (GeoNames, CC BY 4.0).
//                            data/towns.json already has Tennessee, North Carolina and Georgia.
// Run by hand; neither changes from one build to the next.
//   npm pack us-atlas@3 cities.json@1, unpack both, then: node scripts/make-visitor-map.mjs <us-atlas folder> <cities.json folder>
import fs from "node:fs";
import { join } from "node:path";
import { AREA } from "../lib/visitor-map.js";

const [atlas, places] = process.argv.slice(2), read = (...p) => JSON.parse(fs.readFileSync(join(...p), "utf8"));
const FIPS = Object.fromEntries("01AL02AK04AZ05AR06CA08CO09CT10DE11DC12FL13GA15HI16ID17IL18IN19IA20KS21KY22LA23ME24MD25MA26MI27MN28MS29MO30MT31NE32NV33NH34NJ35NM36NY37NC38ND39OH40OK41OR42PA44RI45SC46SD47TN48TX49UT50VT51VA53WA54WV55WI56WY".match(/..../g).map((s) => [s.slice(0, 2), s.slice(2)]));

// Fewer points, dropping any that sit within `eps` of the line without them.
function thin(p, eps) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]); let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = len ? Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / len : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (d > far) { far = d; at = i; } }
  return far <= eps ? [a, b] : [...thin(p.slice(0, at + 1), eps).slice(0, -1), ...thin(p.slice(at), eps)];
}
const T = read(atlas, "states-albers-10m.json"), { scale: k, translate: t } = T.transform;
// Arcs are shared by the states on both sides, so thinning the arcs keeps the borders together.
const arcs = T.arcs.map((a) => { let x = 0, y = 0; return thin(a.map(([dx, dy]) => [(x += dx) * k[0] + t[0], (y += dy) * k[1] + t[1]]), 0.25); });
const ring = (r) => r.flatMap((i, n) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return n ? a.slice(1) : a; });
const area = (r) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2;
function middle(r) { const A = area(r); let x = 0, y = 0; r.forEach(([a, b], i) => { const [c, d] = r[(i + 1) % r.length], f = a * d - c * b; x += (a + c) * f; y += (b + d) * f; }); return [x / 6 / A, y / 6 / A]; }
// A middle that falls on the wrong side of a bay or too near a border is moved.
const NUDGE = { FL: [24, 4], LA: [-14, 0], MI: [4, 8], ID: [-2, 22], CA: [-6, 4], KY: [8, 2], WV: [-7, 5], VA: [10, 4], MN: [-8, 4], AK: [0, -6], HI: [8, 6], NY: [4, 0], OK: [12, 0], TX: [6, 4] };
const out = {};
for (const g of T.objects.states.geometries) {
  const code = FIPS[g.id]; if (!code) continue;
  const polys = (g.type === "Polygon" ? [g.arcs] : g.arcs).map((p) => p.map(ring)).filter((p) => Math.abs(area(p[0])) > 4 || g.arcs.length === 1);
  const big = polys.reduce((a, b) => (Math.abs(area(b[0])) > Math.abs(area(a[0])) ? b : a)), [x, y] = middle(big[0]), [nx, ny] = NUDGE[code] || [0, 0];
  const d = polys.flat().map((r) => "M" + r.slice(0, -1).map((p) => p.map((v) => +v.toFixed(1)).join(" ")).join("L") + "Z").join("");
  out[code] = [d, Math.round(x + nx), Math.round(y + ny)];
}
// County lines for the closer map: the arcs two counties of one state share, near our part of the country (x 560 to 830, y 260 to 500 in the drawing).
const C = read(atlas, "counties-albers-10m.json"), { scale: ck, translate: ct } = C.transform, used = {};
for (const g of C.objects.counties.geometries) for (const i of g.arcs.flat(Infinity)) (used[i < 0 ? ~i : i] ||= []).push(g.id.slice(0, 2));
const lines = C.arcs.map((a, i) => {
  if (!used[i] || used[i].length !== 2 || used[i][0] !== used[i][1]) return "";
  let x = 0, y = 0; const p = a.map(([dx, dy]) => [(x += dx) * ck[0] + ct[0], (y += dy) * ck[1] + ct[1]]);
  return p.some(([u, v]) => u > 560 && u < 830 && v > 260 && v < 500) ? "M" + thin(p, 0.3).map((q) => q.map((v) => +v.toFixed(1)).join(" ")).join("L") : "";
}).join("");
fs.writeFileSync("public/state-map.js", `// The states for the admin page's visitor map: code -> [outline, x, y of its number], in a 975 x 610 drawing.
// Made by scripts/make-visitor-map.mjs from us-atlas (Census Bureau, public domain). Do not edit.
window.STATE_MAP = ${JSON.stringify(out)};
window.COUNTY_LINES = "${lines}";
`);

const near = {}, key = (s) => s.normalize("NFD").toLowerCase().replace(/^(mt\.?|mount) /, "mount ").replace(/[^a-z]+/g, " ").trim();
for (const c of read(places, "cities.json")) {
  const lat = +c.lat, lon = +c.lng;
  if (c.country !== "US" || ["TN", "NC", "GA"].includes(c.admin1) || !/^[A-Z]{2}$/.test(c.admin1) || lat < AREA.y0 || lat > AREA.y1 || lon < AREA.x0 || lon > AREA.x1) continue;
  (near[c.admin1] ||= {})[key(c.name)] ||= [+lat.toFixed(2), +lon.toFixed(2)];
}
fs.writeFileSync("data/nearby-towns.json", "{\n" + Object.keys(near).sort().map((s) => `"${s}": ${JSON.stringify(Object.fromEntries(Object.entries(near[s]).sort()))}`).join(",\n") + "\n}\n");
