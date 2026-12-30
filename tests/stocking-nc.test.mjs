// North Carolina's Delayed Harvest dates (data/stocking-nc.json): every water on the state's table is there once, dated as
// posted, and pinned inside the map; the files the Stocking tab loads are built from it. No database needed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (p) => readFileSync(join(root, p), "utf8");
const D = JSON.parse(read("data/stocking-nc.json"));
assert.equal(D.waters.length, 33); assert.equal(new Set(D.waters.map((w) => w.name + "|" + w.county)).size, 33);
assert.equal(new Set(D.waters.map((w) => w.county)).size, 19);
const day = (n, c) => D.waters.find((w) => w.name === n && w.county === c).ev[0][0];
assert.equal(day("Helton Creek", "Ashe"), "2026-11-02"); assert.equal(day("North Toe River", "Mitchell"), "2026-11-13"); assert.equal(day("Tuckasegee River", "Swain"), "2026-11-04"); assert.equal(day("Tuckasegee River", "Jackson"), "2026-11-03");
for (const w of D.waters) {
  assert.ok(w.lon > D.bounds[0] && w.lon < D.bounds[1] && w.lat > D.bounds[2] && w.lat < D.bounds[3], w.name + " is on the map");
  assert.ok(D.regions[w.region] && w.ev.length === 1 && /^2026-11-\d\d$/.test(w.ev[0][0]), w.name);
}
assert.deepEqual(D.waters.filter((w) => w.countyPin).map((w) => w.name), ["Trout Lake", "Lake Coffey"], "the two lakes without a known spot say so");
const js = read("public/stocking-nc.js"), app = read("public/index.html") + read("public/app.js");
assert.deepEqual(JSON.parse(js.slice(js.indexOf("window.STOCKING_NC = ") + 21).replace(/;\s*$/, "")), D, "run npm run build");
assert.ok(app.includes('data-sksa="NC"') && app.includes("/stocking-nc.js"), "the built app has the North Carolina switch: run npm run build");
console.log("ok stocking-nc: 33 waters in 19 counties, dated and pinned");
