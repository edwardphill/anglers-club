// The hunting season pages: the data, what each season says on a given day, and the pages over HTTP from the dev server
// (vercel.json's rewrites). No database needed: everything comes from data/hunting.json.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { HUNT, BIRDS, status, applying, birdBySlug, openSpans, birdPath, spanText, ASK } from "../lib/hunting.js";
import { birdPage, huntingIndex } from "../lib/hunting-pages.js";
import { imgs } from "../lib/bird-look.js";
let n = 0; const ok = (m) => { n++; console.log("ok", n, m); };

// ---- the data ----
const day = /^\d{4}-\d\d-\d\d$/, real = (d) => day.test(d) && new Date(d + "T00:00:00Z").toISOString().startsWith(d);
const keys = new Set(Object.keys(HUNT.sources)), text = JSON.stringify(HUNT);
for (const [name, url] of Object.values(HUNT.sources)) assert.ok(name && /^https:\/\//.test(url), url);
for (const b of BIRDS) {
  for (const s of b.seasons) { assert.ok(s.bag && keys.has(s.src), s.name); s.spans.forEach(([a, z], i) => assert.ok(real(a) && real(z) && a <= z && (!i || s.spans[i - 1][1] < a), `${b.slug}: ${s.name}`)); }
  for (const k of [...b.sources, ...b.rules.map((r) => r[1]), ...b.where.map((r) => r[1]), ...(b.extra || []).map((x) => x.src), ...(b.steps ? [].concat(b.steps.src) : []), ...(b.licenseSrc || [])]) assert.ok(keys.has(k), `${b.slug}: no source ${k}`);
  assert.ok(b.title.length <= 65 && b.title.includes("Tennessee") && b.title.includes(HUNT.season), b.title);
  assert.ok(b.description.length >= 110 && b.description.length <= 165, `${b.slug} description is ${b.description.length}`);
  for (const p of Object.values(imgs(b)).filter((x) => !x.includes(" "))) assert.ok(existsSync(new URL("../public" + p, import.meta.url)), p);
  assert.ok(b.art.credit && b.art.plate && b.faq.length >= 3 && b.licenses.length);
  assert.ok(!birdPath(b).match(/\d{4}/), "the address outlives the season");
}
assert.ok(!/\u2014/.test(text)); ok("every season has real dates in order, a limit and a source, and every bird has its pictures and credit");

// ---- what a season says on a day ----
const crane = birdBySlug("sandhill-crane"), duck = birdBySlug("duck"), dove = birdBySlug("dove");
const says = (b, d) => status(b, d).text;
assert.equal(says(dove, "2026-09-28"), "Open today, through September 28, 2026."); assert.equal(says(dove, "2026-09-29"), "Closed today. Opens October 10, 2026.");
assert.equal(says(dove, "2027-01-15"), "Open today, through January 15, 2027."); assert.match(says(dove, "2027-01-16"), /^Closed\. The 2026–27 season ended January 15, 2027/);
assert.match(says(duck, "2026-11-30"), /Opens December 5/); assert.match(says(duck, "2027-02-06"), /ended January 31/, "a youth day isn't duck season for everyone");
assert.equal(openSpans(crane).length, 1);
assert.match(says(crane, "2027-01-14"), /^Open today, through January 31, 2027\. The Southeast Crane Zone closes January 15 to 17\.$/);
for (const d of ["2027-01-15", "2027-01-16", "2027-01-17"]) assert.match(says(crane, d), /most of the state.*Southeast Crane Zone is closed today and opens again January 18/);
assert.equal(says(crane, "2027-01-18"), "Open today, through January 31, 2027.");
assert.match(applying(crane, "2026-09-30"), /open through September 30/); assert.match(applying(crane, "2026-10-01"), /closed September 30, 2026\. The 2027 dates aren't posted/);
assert.match(applying(duck, "2027-01-04"), /in person/); assert.ok(!/January 4/.test(applying(duck, "2027-01-05")), "a passed drawing comes off");
assert.equal(spanText(["2026-11-28", "2026-11-29"]), "November 28 to 29, 2026"); assert.equal(spanText(["2027-02-06", "2027-02-06"]), "February 6, 2027");
ok("open, between parts and over are told apart, and so is the draw");

// ---- the home page's cards ----
const club = readFileSync(new URL("../public/app.js", import.meta.url), "utf8"), cards = (club.match(/^\s*\{ ?"?group"?: ?"hunting"/gm) || []).length;
assert.equal(cards, 6, "six cards fill the rows two, three and six across: after adding or removing one, change .tools-grid:has(.bird) in src/club.html");
assert.ok(club.includes(JSON.stringify(ASK)) && ASK.startsWith("mailto:edward@tvangler.com?subject=")); ok("the hunting cards fill whole rows, and one emails a request for a state or bird");

// ---- the pages ----
const at = Date.parse("2027-01-05T18:00:00Z"), B = "https://t.example";
const ldOf = (h) => JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
for (const b of BIRDS) {
  const h = birdPage({ base: B, bird: b, now: at }), g = ldOf(h), body = h.split("<main>")[1];
  assert.equal((h.match(/<h1/g) || []).length, 1); assert.ok(body.indexOf(status(b, "2027-01-05").text) < body.indexOf("<h2"), b.slug + " answers first");
  assert.ok(h.includes(`<link rel="canonical" href="${B}/hunting/${b.slug}">`) && h.includes(`og:image" content="${B}/birds/audubon-${b.slug}-share.jpg"`));
  assert.ok(!/undefined|\[object|NaN/.test(h), b.slug); assert.ok(h.includes("Checked against TWRA on"));
  const faq = g.find((x) => x["@type"] === "FAQPage"); assert.equal(faq.mainEntity.length, b.faq.length);
  assert.equal(g.find((x) => x["@type"] === "WebPage").breadcrumb.itemListElement.length, 3); assert.ok(!g.some((x) => x["@type"] === "Event"));
  for (const o of BIRDS) if (o !== b) assert.ok(body.includes(`href="/hunting/${o.slug}"`), `${b.slug} links ${o.slug}`);
  assert.ok(body.includes('href="/forum"') && body.includes('data-ev="hunt_link"'));
}
const ix = huntingIndex({ base: B, now: at }); assert.ok(ix.includes("Open today: sandhill cranes, ducks, doves and grouse.") && huntingIndex({ base: B, now: Date.parse("2027-06-01T12:00:00Z") }).includes("None of these seasons is open today"));
assert.ok(ix.includes('data-ev="hunt_request"'));
assert.ok(huntingIndex({ base: B, now: Date.parse("2027-01-16T18:00:00Z") }).includes("sandhill cranes (not in the Southeast Crane Zone)"));
for (const b of BIRDS) assert.equal((birdPage({ base: B, bird: b, now: at }).match(/<span class="sb">(.*?)<\/span>/)[1].match(/<i /g) || []).length, openSpans(b).length, b.slug + "'s bar");
assert.ok(!birdPage({ base: B, bird: crane, now: Date.parse("2027-06-01T12:00:00Z") }).includes("<b>Today</b>"), "no today line out of season");
ok("each page answers in the first lines, links the others, and carries its picture, breadcrumb and questions in the search data");

const port = 5100 + Math.floor(Math.random() * 90), base = `http://localhost:${port}`;
const srv = spawn("node", ["tests/dev-server.mjs"], { env: { ...process.env, PORT: String(port), PGTEST: "" }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((res, rej) => { srv.stdout.on("data", (d) => String(d).includes("ready") && res()); srv.on("exit", () => rej(new Error("dev server exited"))); });
try {
  const get = async (p) => { const r = await fetch(base + p); return { status: r.status, text: await r.text() }; };
  for (const p of ["/hunting", ...BIRDS.map(birdPath)]) assert.equal((await get(p)).status, 200, p);
  for (const p of ["/hunting/dodo", "/hunting/__proto__"]) { const r = await get(p); assert.equal(r.status, 404); assert.match(r.text, /noindex/); }
  const data = JSON.parse((await get("/data/hunting-seasons.json")).text);
  assert.equal(data.birds.length, BIRDS.length); assert.ok(data.birds.every((b) => b.page.startsWith(base) && b.seasons.every((s) => s.source_url)));
  const d = (await get("/dove-fields")).text; assert.ok(d.includes('href="/hunting/dove"') && d.includes("/birds/audubon-dove-1000.jpg"));
  assert.ok((await get("/dove-fields/" + "cheatham-wma")).text.includes('href="/hunting/dove"'));
  ok("the pages, the data file and the dove field pages answer; an unknown bird is a 404");
} finally { srv.kill(); }
console.log(`hunting: ${n} checks passed`);
