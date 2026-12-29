// How well does the Fly Picker predict a river's next report? Each dated report is predicted from the
// reports before it only, then compared with the flies it named. Prints the hatch chart alone against the
// chart plus the river's own reports. Run after a build: node scripts/fp-check.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const file = require.resolve("../lib/fp-engine.cjs");
const src = readFileSync(file, "utf8"), DATA = require("../data/flypicker.json");
const engine = (ev) => { const m = { exports: {} }; new Function("module", "require", src.replace(/const EV = \{[^}]*\}/, "const EV = " + JSON.stringify(ev)))(m, createRequire(new URL("../lib/", import.meta.url))); return m.exports; };
const NOW = JSON.parse(/const EV = (\{[^}]*\})/.exec(src)[1].replace(/(\w+):/g, '"$1":'));
const fits = (token, fly) => token.split(" ").every((t) => t.startsWith("food:") ? fly.imitates.some(([f, w]) => f === t.slice(5) && w >= 0.5) : t.startsWith("family:") ? fly.family === t.slice(7) : fly.id === t);
export function run(ev = NOW) {
  const FP = engine(ev), by = {};
  for (const s of DATA.sources.sources) {
    if (!DATA.rivers[s.place]) continue;
    // a report that only says "nymphs" proves nothing, so family-only phrases don't count
    const tokens = s.picks.flatMap((p) => p.match).filter((t) => t.split(" ").some((x) => !x.startsWith("family:")));
    if (!tokens.length) continue;
    const cond = FP.conditions({ river: s.place, date: s.date, before: s.date, fly_type: "any" });
    const top = FP.scoreFlies(cond, FP.activeFoods(cond)).slice(0, 5);
    const right = top.filter((f) => tokens.some((t) => fits(t, DATA.flies[f.id]))).length;
    for (const k of [s.place, "all"]) { const b = (by[k] ||= { n: 0, right: 0, hit: 0, named: 0 }); b.n++; b.right += right / 5; b.hit += right > 0; b.named += top.filter((f) => tokens.includes(f.id)).length / 5; }
  }
  return by;
}
const pct = (x, n) => Math.round(100 * x / n) + "%";
const direct = process.argv[1] && process.argv[1].endsWith("fp-check.mjs");
if (direct && process.argv[2] === "tune") {
  for (const food of [0, .4, .8, 1.5, 3]) for (const fly of [0, 2, 4, 8]) { const a = run({ ...NOW, food, fly }), b = a.all; console.log(food, fly, "right", pct(b.right, b.n), "named", pct(b.named, b.n), "hit", pct(b.hit, b.n)); }
} else if (direct) {
  const a = run({ ...NOW, food: 0, fly: 0 }), b = run(NOW);
  console.log("river, reports, top five picks the next report backs up: chart alone -> with its own reports (named outright)");
  for (const k of Object.keys(b)) console.log(k.padEnd(15), String(b[k].n).padStart(4), pct(a[k].right, a[k].n).padStart(6), "->", pct(b[k].right, b[k].n), `(${pct(a[k].named, a[k].n)} -> ${pct(b[k].named, b[k].n)})`);
}
