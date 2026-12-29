// A river's own dated reports and sourced hatch seasons have to move the Fly Picker's ranking.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { run } from "../scripts/fp-check.mjs";
const FP = createRequire(import.meta.url)("../lib/fp-engine.cjs");
const top = (river, date) => FP.recommend({ river, date, fly_type: "any" }).flies.slice(0, 5);
assert.ok(top("south_holston", "2027-07-15").some((f) => /sulfur/i.test(f.food)), "sulphurs on the South Holston in July");
assert.notDeepEqual(top("south_holston", "2027-04-15").map((f) => f.id), top("tellico", "2027-04-15").map((f) => f.id));
assert.ok(top("watauga", "2027-07-15").some((f) => /named in \d+ of \d+ Watauga River reports/.test(f.reason)));
assert.equal(FP.recommend({ river: "toccoa", date: "2027-05-15", fly_type: "any" }).conditions.river.name, "Toccoa River");
const chart = run({ food: 0, fly: 0, thin: 2, near: 0.6, halfLife: 4 }).all, now = run().all;
assert.ok(now.right > chart.right * 1.2, "the river's own reports beat the hatch chart alone at predicting the next one");
console.log("All 5 Fly Picker river checks passed.");
