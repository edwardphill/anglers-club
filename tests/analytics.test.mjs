// Runs src/analytics.js in a stand-in browser: silent without an ID, and never sends a club ID or query text.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const src = readFileSync(new URL("../src/analytics.js", import.meta.url), "utf8");
function run(id, url, queued = [], referrer = "") {
  const u = new URL(url), added = [], on = {};
  const w = { flyq: queued, URL, URLSearchParams, location: { origin: u.origin, pathname: u.pathname, search: u.search },
    document: { title: "Smith Family Club", referrer, addEventListener: (k, f) => { on[k] = f; }, createElement: () => ({}), head: { appendChild: (s) => added.push(s) } } };
  w.window = w; vm.runInNewContext(src.replace("__GA_ID__", id), w);
  return { w, added, on, sent: () => (w.dataLayer || []).map((a) => Array.from(a)) };
}
const off = run("", "https://f.ai/"); off.w.flyq.push(["x"]);
assert.equal(off.added.length, 0); assert.equal(off.sent().length, 0);
const a = run("G-TEST123", "https://f.ai/?club=SECRET&utm_source=tfp#club-SECRET", [["view", { path: "/" }], ["view", { path: "/club/calendar" }]], "https://p.test/a?email=me@x.com");
const all = JSON.stringify(a.sent());
assert.ok(!/SECRET|me@x/.test(all));
assert.ok(!/Smith Family/.test(JSON.stringify(run("G-TEST123", "https://f.ai/fly-board/abc").sent())));
assert.match(all, /utm_source=tfp/);
assert.equal(a.sent().filter((x) => x[1] === "page_view").length, 2);
const r = run("G-TEST123", "https://f.ai/river-watch/chattanooga");
const link = (pathname, dataset = {}) => ({ target: { closest: () => ({ origin: "https://f.ai", pathname, dataset, textContent: "Go" }) } });
r.on.click(link("/picker")); r.on.click(link("/x", { ev: "subscribe_click" }));
const ev = r.sent().filter((x) => x[0] === "event").map((x) => [x[1], x[2].site]);
assert.deepEqual(JSON.parse(JSON.stringify(ev)), [["page_view", "river_watch"], ["to_flyfisher", "river_watch"], ["subscribe_click", "river_watch"]]);
console.log("ok analytics");
