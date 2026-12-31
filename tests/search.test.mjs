// What search engines and AI answers read: the tools' own pages, the stocking lists, the rivers month by month, the notices
// to Bing, and Test Shop staying off the site. Run npm run build first.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/search.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { usePsql } from "./pg-adapter.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
const wipe = () => spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"], { encoding: "utf8" });
wipe();
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const { q, ensureSchema, SCHEMA } = await import("../lib/db.js");
const { stockingPage, stockingState } = await import("../lib/stocking-pages.js");
const { riverPage } = await import("../lib/pages.js");
const { riverStocking } = await import("../lib/facts.js");
const { KEY, announce, announceChanges } = await import("../lib/indexnow.js");
let n = 0; const ok = (label) => { n++; console.log("ok", n, label); };
const base = "https://test.example";

// ---- the tools ----
const vj = JSON.parse(read("vercel.json")), titles = new Set();
for (const p of ["stocking", "picker", "trout"]) {
  assert.equal(vj.rewrites.find((r) => r.source === "/" + p).destination, `/${p}.html`);
  const h = read(`public/${p}.html`), t = /<title>([^<]+)<\/title>/.exec(h)[1]; titles.add(t);
  assert.ok(t.length <= 75, t);
  assert.equal((h.match(/rel="canonical"/g) || []).length, 1); assert.match(h, new RegExp(`rel="canonical" href="https://[^"/]+/${p}"`));
  assert.equal((h.match(/<meta name="description"/g) || []).length, 1); assert.equal((h.match(/<title>/g) || []).length, 1);
  const g = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(h)[1])["@graph"]; assert.ok(g.some((x) => x["@type"] === "WebApplication" && x.url.endsWith("/" + p)));
  // The app itself is the same, so a tool can't fall behind the home page.
  const app = /<script src="\/app\.js\?v=\w+"><\/script>/; assert.ok(app.test(h)); assert.equal(app.exec(h)[0], app.exec(read("public/index.html"))[0]);
  assert.equal(h.includes('<link rel="preload" href="/fp.js?v='), p === "picker", "only the Fly Picker's page fetches it straight away");
}
assert.equal(titles.size, 3);
assert.ok(read("public/stocking.html").includes('href="/stocking/tennessee"') && read("public/picker.html").includes('href="/rivers/hiwassee"') && !read("public/picker.html").includes('href="/rivers/magalloway"'));
ok("the stocking map, Fly Picker and trout map each have their own title, description, canonical address and data");

// ---- stocking lists ----
const NOW = Date.UTC(2026, 11, 30, 18), TN = JSON.parse(read("data/stocking-tn.json"));
const tn = stockingPage({ base, state: stockingState("tennessee"), now: NOW });
for (const w of TN.waters) assert.ok(tn.includes(`<strong>${w.name.replace(/&/g, "&amp;").replace(/'/g, "&#39;")}</strong>`), w.name);
assert.ok(tn.includes(`${base}/stocking/tennessee`) && tn.includes("Carroll County") && !tn.includes("Caroll") && tn.includes("Franklin and Moore counties"));
const soon = tn.slice(tn.indexOf("Coming up in"), tn.indexOf("Every water, by county"));
assert.ok(soon.includes("Jan 13, 2027") && !soon.includes("Dec 9") && !soon.includes("Jan 14, 2027"), "two weeks and no more, none of it past");
const count = TN.waters.reduce((s, w) => s + w.ev.length, 0), printed = (tn.slice(tn.indexOf("Every water, by county")).match(/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d+/g) || []).length;
assert.equal(printed, count, "every date is on the page once");
assert.ok(!/\bundefined\b|\[object|NaN/.test(tn));
const nc = stockingPage({ base, state: stockingState("north-carolina"), now: NOW });
assert.ok(nc.includes("Every date on the fall 2026 schedule has passed.") && nc.includes("hasn&#39;t posted the 2027 dates") && nc.includes("Helton Creek"));
const ga = stockingPage({ base, state: stockingState("georgia"), now: NOW, events: [{ day: "2026-12-21", county: "Rabun", water: "Chattooga <DH>" }] });
assert.ok(ga.includes("<strong>Dec 21, 2026</strong>: Chattooga &lt;DH&gt;, Rabun County") && ga.includes("Weekly until July 4, then twice a month."));
assert.ok(stockingPage({ base, state: stockingState("georgia"), now: NOW }).includes("haven't saved a weekly report yet"));
assert.equal(stockingState("texas"), null);
ok("each state's page lists every water and every date in plain text, past dates marked, Georgia's as reported");

// ---- rivers ----
const hw = riverPage({ base, key: "hiwassee", reports: [], archive: [], shops: [], stocking: riverStocking("hiwassee", "2026-12-28"), now: NOW });
assert.ok(hw.includes("What to fish on the Hiwassee River in December") && hw.includes("<h1>Hiwassee River flies, hatches and stocking</h1>"));
assert.ok(/<h2>Hiwassee River stocking dates<\/h2>[^]*The state lists stocking in February to August and October to November/.test(hw), "a river page says when the state stocks it");
const months = [...hw.matchAll(/<summary><strong>(\w+)<\/strong>/g)].map((m) => m[1]);
assert.deepEqual(months, ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November"]);
assert.ok(hw.includes('href="/stocking/tennessee"') && hw.includes("Before you go to the Hiwassee River"));
assert.ok(riverPage({ base, key: "little_river", reports: [], archive: [], shops: [], now: NOW }).includes("littleriveroutfitters.com/pages/fishing/report.htm"));
assert.ok(!hw.includes("littleriveroutfitters.com/pages/fishing/report.htm"));
ok("a river page has this month first and the other eleven after it, and links shops that post their own reports for that river");

// ---- Test Shop ----
await ensureSchema();
const add = (id, slug) => q("insert into fly_shops (id, slug, name, status, at) values ($1, $2, $2, 'active', 1)", [id, slug]);
await add("s1", "test-shop"); await add("s2", "real-shop");
const status = async () => Object.fromEntries((await q("select slug, status from fly_shops")).map((r) => [r.slug, r.status]));
await q("drop index fly_shops_status_idx"); for (const s of SCHEMA) await q(s);
assert.deepEqual(await status(), { "test-shop": "hidden", "real-shop": "active" });
await q("update fly_shops set status = 'active' where slug = 'test-shop'"); for (const s of SCHEMA) await q(s);
assert.equal((await status())["test-shop"], "active", "once: the admin can put it back");
ok("Test Shop is hidden once, no other shop is touched, and the admin can put it back");

// ---- the test guide ----
await q("insert into users (id, name, at) values ('gu1', 'A', 1), ('gu2', 'B', 1)");
const addG = (id, slug, user) => q("insert into guides (id, slug, name, user_id, status, at, updated) values ($1, $2, $2, $3, 'active', 1, 1)", [id, slug, user]);
await addG("g1", "edward-hill-guided-trips", "gu1"); await addG("g2", "real-guide", "gu2");
const gStatus = async () => Object.fromEntries((await q("select slug, status from guides")).map((r) => [r.slug, r.status]));
await q("drop index guides_status_idx"); for (const s of SCHEMA) await q(s);
assert.deepEqual(await gStatus(), { "edward-hill-guided-trips": "hidden", "real-guide": "active" });
await q("update guides set status = 'active' where id = 'g1'"); for (const s of SCHEMA) await q(s);
assert.equal((await gStatus())["edward-hill-guided-trips"], "active", "once: the admin can put it back");
ok("the test guide listing is hidden once, no other guide is touched, and the admin can put it back");

{ const { default: pageRoute } = await import("../api/page.js"), txt = await new Promise((done) => pageRoute({ method: "GET", headers: { host: "tvangler.com" }, query: { kind: "llms" } }, { setHeader() {}, end: done }));
  assert.ok(!/None listed yet|undefined/.test(txt) && /## Fly shops[^]*Little River Outfitters/.test(txt) && /## Fly fishing guides[^]*Music City Anglers/.test(txt)); ok("llms.txt names the fly shops and guides in the directory"); }

// ---- Bing ----
assert.equal(read(`public/${KEY}.txt`), KEY); assert.equal(readdirSync(new URL("../public", import.meta.url)).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f)).length, 1);
let sent = [], code = 200;
globalThis.fetch = async (url, init) => { sent.push([url, JSON.parse(init.body)]); return new Response("", { status: code }); };
assert.equal(await announce(["/rivers/elk"]), false); assert.equal(sent.length, 0, "a preview or a test sends nothing");
process.env.VERCEL_ENV = "production"; process.env.SITE_URL = "https://tvangler.com";
code = 429; assert.deepEqual(await announceChanges(NOW), []); code = 200;
const { default: pageRoute } = await import("../api/page.js"), sitemapNow = await new Promise((done) => pageRoute({ method: "GET", headers: { host: "tvangler.com" }, query: { kind: "sitemap" } }, { setHeader() {}, end: done }));
const first = await announceChanges(NOW); assert.ok(first.includes("/stocking/tennessee") && first.includes("/rivers/elk") && !first.includes("/rivers/magalloway"), "a refused notice is sent again");
for (const [, path] of sitemapNow.matchAll(/<loc>https:\/\/tvangler\.com([^<]*)<\/loc>/g)) assert.ok(first.includes(path), path + " is in the sitemap but Bing isn't told"); assert.ok(first.includes("/trip-planner") && first.includes("/dove-fields") && first.some((p) => p.startsWith("/dove-fields/")) && first.includes("/guides/real-guide"));
assert.equal(sent.at(-1)[1].host, "tvangler.com"); assert.ok(sent.at(-1)[1].urlList.includes("https://tvangler.com/stocking/georgia"));
const calls = sent.length; assert.deepEqual(await announceChanges(NOW), []); assert.equal(sent.length, calls, "nothing changed, nothing sent");
await q("insert into ga_stockings (day, county, water, seen) values ('2026-12-21', 'Rabun', 'Chattooga DH', 1)");
assert.deepEqual((await announceChanges(NOW)).sort(), ["/fishing/near/helen-ga", "/fishing/north-georgia", "/stocking/georgia"]);
globalThis.fetch = async () => { throw new Error("down"); }; assert.equal(await announce(["/"]), false);
ok("Bing is told once about each page that changed, only from the live site, and a failure stops nothing");
console.log(`\nAll ${n} checks passed.`); process.exit(0);
