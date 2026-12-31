// The town pages (/fishing/near/<town>): each answers its three questions from the site's own data, and no two are the same.
import assert from "node:assert/strict";
import { TOWNS, AREAS, townPath } from "../lib/areas.js";
import { townPage } from "../lib/town-pages.js";

const base = "https://tvangler.com", now = Date.parse("2026-12-31T15:00:00Z"), page = (slug, more = {}) => townPage({ base, town: TOWNS.find((t) => t.slug === slug), now, ...more });
const answers = new Set();
for (const t of TOWNS) {
  const h = townPage({ base, town: t, now }), title = /<title>([^<]*)/.exec(h)[1];
  assert.ok(AREAS.some((a) => a.slug === t.area), t.name); assert.ok(!/undefined|NaN|\[object|null/.test(h), t.name); assert.ok(title.length <= 65, title);
  assert.ok(h.includes(`<link rel="canonical" href="${base}${townPath(t)}">`) && h.includes('"FAQPage"') && !h.includes("—"));
  for (const q of ["Where can you fish for trout near", "When are trout stocked near", "What flies work near"]) assert.ok(h.includes(`<h2>${q} ${t.city}`), t.name);
  const a = /<h2>Where can you fish[^<]*<\/h2>\n<p>([^<]*)<\/p>[\s\S]*?<h2>What flies/.exec(h)[0].replaceAll(t.city, ""); assert.ok(!answers.has(a), t.name + " says the same as another town"); answers.add(a);
}
console.log(`ok ${TOWNS.length} towns, each with its own answers, a title that fits and no holes`);
const h = page("townsend-tn"); assert.ok(h.includes("January 7, 2027: Gatlinburg Streams") && h.includes('href="/rivers/little-river"'));
assert.ok(!page("bryson-city-nc").includes("/rivers/little-river"), "a river over the ridge isn't nearby"); assert.ok(page("asheville-nc").includes("Delayed Harvest waters only"));
assert.ok(page("blue-ridge-ga").includes("doesn&#39;t publish dates ahead of time") || page("blue-ridge-ga").includes("doesn't publish dates ahead of time"));
assert.ok(page("townsend-tn", { shops: [{ name: "<b>Shop</b>", city: "Townsend", state: "TN", lat: 35.67, lon: -83.75 }] }).includes("&lt;b&gt;Shop"));
console.log("ok the next stocking, state lines, what North Carolina and Georgia don't publish, and shop names are escaped");
