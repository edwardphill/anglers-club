// The search over the stocking maps finds every water, county and town on them, and only those.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const ok = (m) => console.log("ok  " + m);
const noop = () => {}, M = {};
new Function("window", read("public/drawn-map.js"))(M);
const load = (st) => {
  const D = JSON.parse(read(`data/stocking-${st.toLowerCase()}.json`)); D.waters.forEach((w, i) => { w.id = i; w.cs = w.county.split(", "); });
  const SK = { data: D, B: st === "TN" ? { x0: -90.45, x1: -81.5, y0: 34.85, y1: 36.8 } : { x0: -84.45, x1: -80.15, y0: 34.9, y1: 36.72 } }, GA = { data: D, cc: { ...D.counties, ...D.reportCounties } };
  const f = new Function("SK", "GA", "DrawnMap", "window", "document", "gaCounty", read("src/map-find.js") + "\nreturn { FIND, findHits, findSpots };")(SK, GA, M.DrawnMap, M, { addEventListener: noop }, (w) => w.county + " County");
  return { D, find: (q) => f.findHits(st === "GA" ? f.FIND.GA : f.FIND.TN, q) };
};
const tn = load("TN");
assert.deepEqual(tn.find("tellico").map((s) => s.n), ["Tellico Reservoir", "Tellico River", "Tellico Plains"]);
assert.equal(tn.find("tellico river")[0].sub, "Monroe County");
assert.equal(tn.find("Monroe County")[0].sub, "6 stocked");
assert.equal(tn.find("nantahala").length, 0); assert.equal(tn.find("  ").length, 0);
ok("Tellico turns up the river, the reservoir and the town, and a county counts waters it shares");
for (const st of ["TN", "NC", "GA"]) {
  const { D, find } = load(st);
  for (const w of D.waters) assert.ok(find(w.name).some((s) => s.kind === "water" && s.n === w.name), `${st}: ${w.name}`);
}
ok("every water on the three maps can be found by its name");
