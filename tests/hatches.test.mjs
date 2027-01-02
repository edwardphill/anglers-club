// The hatches named beside a page's title (public/rise.js) are all in the Fly Picker's sourced notes, for that river and those months, and
// nothing is named when no big hatch is on.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hatchesFor, hatchChart } from "../lib/facts.js";

const js = readFileSync(new URL("../public/rise.js", import.meta.url), "utf8");
const part = js.slice(js.indexOf("  const FLIES = {"), js.indexOf("  // ---- The rise, in seconds"));
const { HATCHES, FLIES, hatching } = new Function("location", part + "return { HATCHES, FLIES, hatching };")({ pathname: "/" });
for (const [river, , from, to, look, name, said] of HATCHES) {
  assert.ok(FLIES[look], `${name}: no such fly`);
  for (let m = Math.floor(from); ; m = m % 12 + 1) {
    assert.ok(hatchesFor(river, m).some((n) => n.text.toLowerCase().includes(said) && n.url), `${river}, month ${m}: no sourced note names ${said}`);
    if (m === Math.floor(to)) break;
  }
}
const on = (m, d, path = "/") => hatching(new Date(2027, m - 1, d, 12), path).map((h) => `${h[5]} ${h[1]}`);
assert.deepEqual(on(1, 2), ["Blue-winged olives South Holston"]); assert.deepEqual(on(11, 20), on(1, 2)); assert.deepEqual(on(11, 19), []);
assert.ok(on(5, 20).includes("Sulphurs South Holston") && on(5, 1).includes("Sulphurs Clinch") && on(5, 31).includes("Sulphurs Toccoa"));
assert.deepEqual(on(10, 15), [], "a gap in the year stays a gap");
assert.deepEqual(on(5, 20, "/rivers/clinch"), ["Sulphurs Clinch"]); assert.deepEqual(on(5, 20, "/rivers/elk"), [], "a river's page names only its own hatch");
// The plain mayflies wear the colors of one the hatch chart has for that month.
const chart = Object.fromEntries(hatchChart("freestone").map((h) => [h.name, h.months])), names = { olive: "Blue-winged olives", hendrickson: "Hendricksons", marchbrown: "March browns", sulphur: "Sulfurs", drake: "Isonychia (slate drakes)" };
for (const k in names) for (const m of FLIES[k][4]) assert.ok(chart[names[k]][m - 1], `${k} isn't on the chart in month ${m}`);
console.log(`ok hatches: ${HATCHES.length} big hatches, each in the river's sourced notes`);
