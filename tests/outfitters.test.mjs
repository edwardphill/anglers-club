// The shops and guides directory: the data is complete and tidy, and /shops and /guides show it. The add and remove checks need PGTEST.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { outfittersPage } = await import("../lib/outfitters.js");
const { OUTFITTERS, merged } = await import("../lib/listings.js");
const { q } = await import("../lib/db.js");
const { parseFeed, headlines, newsPage } = await import("../lib/news.js");
const D = { shops: merged("shop", []), guides: merged("guide", []) };
assert.equal(D.guides.length, OUTFITTERS.guides.length);
let n = 0; const ok = (l) => console.log("ok", ++n, l);
const all = [...D.shops, ...D.guides], phone = /^\d{3}-\d{3}-\d{4}$/;
for (const x of all) {
  assert.ok(x.name && x.city && ["TN", "NC", "GA"].includes(x.state), x.name + " has a town and state");
  assert.ok(x.lat > 34 && x.lat < 37 && x.lon > -88 && x.lon < -81, x.name + " is on the map");
  assert.ok(!x.phone || phone.test(x.phone), x.name + " phone"); assert.ok(!x.website || /^https?:\/\/[^\s]+$/.test(x.website), x.name + " website");
  assert.ok(x.phone || x.website, x.name + " can be reached");
}
for (const x of D.shops) assert.ok(x.phone && x.website && x.address && /^\d{5}$/.test(x.zip), x.name + " has a full address, phone and website");
assert.equal(new Set(all.map((x) => x.name)).size, all.length, "no repeats");
assert.ok(!all.some((x) => /bass pro|cabela|academy sports|orvis|walmart|sportsman's warehouse/i.test(x.name)), "no chains or big-box stores");
for (const want of ["Fly South", "The Hatch Outfitters", "Music City Anglers"]) assert.ok(all.some((x) => x.name === want), want);
ok("every shop and guide has a place, a way to reach it and no repeats");
const s = outfittersPage({ base: "https://t.example", tab: "shops" }), g = outfittersPage({ base: "https://t.example", tab: "guides" });
assert.ok(s.includes('href="/shops" data-tab="shops" aria-current="page"') && g.includes('href="/guides" data-tab="guides" aria-current="page"'));
assert.ok(s.includes('href="tel:+16153410420"') && s.includes('class="of-list" data-pane="guides" hidden') && g.includes('class="of-list" data-pane="shops" hidden'));
assert.ok(s.includes('canonical" href="https://t.example/shops"') && g.includes('canonical" href="https://t.example/guides"'));
for (const p of [s, g]) { const ld = JSON.parse(/ld\+json">([\s\S]*?)<\/script>/.exec(p)[1]); assert.ok(ld.mainEntity.itemListElement.length >= 30); JSON.parse(/id="of-data">([\s\S]*?)<\/script>/.exec(p)[1]); }
ok("both addresses open the same page on their own tab, with phone links, a canonical link and list data");
const map = readFileSync(new URL("../public/drawn-map.js", import.meta.url), "utf8");
for (const p of [s, g]) assert.ok(p.includes('src="/drawn-map.js"') && p.includes('data-z="all"') && !/leaflet|unpkg|nationalmap/i.test(p));
assert.ok(map.includes('"Caney Fork"') && !/https?:\/\/(?!www\.w3\.org)/.test(map.replace(/^\/\/.*$/gm, "")), "the drawn map is built and asks no other site for anything");
assert.ok(all.filter((x) => /Caney Fork/.test(x.waters || "")).length >= 8);
ok("the map is the site's own drawing, with no outside map service, and the Caney Fork guides are listed");
// ---- news ----
const now = Date.parse("2026-12-28T12:00:00Z");
const xml = `<rss><channel><title>X</title><item><title><![CDATA[Trout &amp; <b>Dams</b>]]></title><link>https://a.example/1?utm_source=rss&#038;utm_medium=rss</link><pubDate>Wed, 09 Dec 2026 17:08:04 +0000</pubDate></item>
<item><title>Old</title><link>https://a.example/2</link><pubDate>Wed, 09 Dec 2020 17:08:04 +0000</pubDate></item><item><title>Bad</title><link>javascript:alert(1)</link><pubDate>Wed, 09 Dec 2026 17:08:04 +0000</pubDate></item></channel></rss>`;
assert.deepEqual(parseFeed(xml, "A", now).map((x) => [x.title, x.url]), [["Trout & Dams", "https://a.example/1"]]);
assert.equal(parseFeed(xml.replace("Trout &amp; <b>Dams</b>", "Georgia Fishing Report: December 18, 2026"), "A", now).length, 0);
const got = await headlines(now, async (u) => { if (/drake/.test(u)) return { ok: true, text: async () => xml }; throw new Error("down"); });
assert.equal(got.length, 1);
let np = newsPage({ base: "https://t.example", added: [], feed: got, now });
assert.ok(/nw-top"[^>]*><a href="https:\/\/www\.hatchmag\.com[^>]*>Prestigious Traver/.test(np) && /wider news<\/h2><ul><li><a [^>]*>Shoulder season/.test(np) && np.split("Shoulder season").length === 2 && np.indexOf("Edward Hill in the Times Free Press") > np.indexOf("Supreme Court") && np.includes("Shoulder season") && !/fishing report</i.test(np) && np.includes("Trout &amp; Dams") && np.includes("@FifthDayFlyFishing"));
np = newsPage({ base: "https://t.example", added: [{ name: "Big <news>", website: "https://b.example/" }], feed: got, now }); assert.ok(np.includes('data-listing="Big &lt;news&gt;"'));
np = newsPage({ base: "https://t.example", feed: [], now: now + 90 * 864e5 }); assert.ok(!np.includes("Traver") && np.includes("Shoulder season"));
ok("the news page shows titles and links only, drops old and unsafe items, survives a feed being down, and puts an added headline on top");
{
  const { coming, EVENTS } = await import("../lib/events.js"), { festivalsPage } = await import("../lib/festivals.js"), at = (t) => festivalsPage({ base: "https://t.example", now: Date.parse(t) });
  for (const x of EVENTS) assert.ok(x.name && x.place && x.hours && /^https:\/\//.test(x.url) && [x.from, x.to, x.listed].every((d) => /^\d{4}-\d\d-\d\d$/.test(d)) && x.from <= x.to && /, (TN|NC|GA)$/.test(x.town), x.name + " is complete");
  const p = at("2026-12-30T18:00:00Z"), list = coming(Date.parse("2026-12-30T18:00:00Z"));
  assert.ok(p.includes("<h1>Fly Fishing Festivals</h1>") && !/festival/i.test(newsPage({ base: "https://t.example", now: Date.parse("2026-12-30T18:00:00Z") }).split("<main>")[1].split("<footer>")[0]) && p.includes('<time datetime="2027-01-09"><span>Jan</span> 9\u201310</time>') && p.includes("Fly Fishing &amp; Whiskey") && p.includes('<span>Apr</span> 24</time>'));
  assert.ok(p.includes('data-fest="Fly Fishing Film Tour, Asheville, NC, 2027-03-13" data-kind="film"') && p.includes('data-fest="FLOW Fest Expo, Asheville, NC, 2027-03-13" data-kind="festival"'));
  assert.ok(EVENTS.every((x) => `${x.name}, ${x.town}, ${x.from}`.length <= 100), "Analytics cuts a value at 100 characters");
  assert.ok(list.every((x, i) => !i || list[i - 1].from <= x.from));
  assert.ok(at("2027-01-11T03:00:00Z").includes("<b>The Fly Fishing Show<") && !at("2027-01-11T07:00:00Z").includes("The Fly Fishing Show<"), "up through the last evening, gone the next day");
  const none = at("2027-06-15T12:00:00Z"); assert.ok(none.includes("No festivals have dates posted") && !none.includes("Film nights</h2>"), "no empty calendar");
  const ld = JSON.parse(/ld\+json">([\s\S]*?)<\/script>/.exec(p)[1]).mainEntity.itemListElement.map((x) => x.item);
  assert.ok(ld.length === list.length && ld.every((e) => e.name && e.startDate && e.endDate && e.location.address.addressRegion && e.url && /[^.]\.$|[ap]\.m\.$/.test(e.description) && !/\.\.|at downtown/.test(e.description))); assert.ok(/<title>([^<]*)/.exec(p)[1].length <= 65);
  assert.ok(EVENTS.every((x) => x.at && (x.kind === "film" ? x.size === "film" : ["show", "town"].includes(x.size))), "every event has a size and a place, so the filters can find it");
  assert.ok(p.includes('data-size="show" data-at="33.954,-83.386"') && p.includes('id="ff-zip"') && p.includes("<noscript><style>.ff{display:none}") && !none.includes('id="ff-zip"'));
  const z = JSON.parse(readFileSync(new URL("../public/zips/3.json", import.meta.url), "utf8")); assert.deepEqual(z["37402"].map(Math.round), [35, -85]); assert.ok(Object.keys(z).every((k) => /^3\d{4}$/.test(k)));
  ok("the festival calendar is in date order, and each event comes off the day after it ends");
}

// ---- the grouse map, for people with the link ----
{
  const { grouse } = await import("../lib/grouse.js"), { existsSync } = await import("node:fs");
  const at = (query = {}, cookie = "", file) => grouse({ query, headers: { cookie } }, "https://t.example", file);
  let r = at(); assert.ok(r.body.includes("@epassanohill") && !/ebird/i.test(r.body) && r.cache === "private, no-store");
  assert.ok(at({ key: "wrong-key-wrong-key" }).body.includes("That link doesn't work anymore")); assert.equal(at({}, "grouse=wrong-key-wrong-key", "gbif_grouse_tn.json").status, 404); assert.equal(at({}, "", "index.html").status, 404);
  assert.ok(!existsSync(new URL("../public/grouse/index.html", import.meta.url)) && !existsSync(new URL("../public/grouse/data", import.meta.url)));
  if (process.env.GROUSE_KEY) { r = at({ key: process.env.GROUSE_KEY }); assert.equal(r.status, 302); assert.ok(at({}, "grouse=" + process.env.GROUSE_KEY).body.includes("Ruffed Grouse")); }
  const { withOnx } = await import("../lib/grouse.js"), was = process.env.GROUSE_ONX_KEY; process.env.GROUSE_ONX_KEY = "not-the-right-key-at-all";
  assert.ok(!at().body.includes("onX")); assert.equal(at({}, "", "TN-Grouse-Since-2000.gpx").status, 404);
  if (was) process.env.GROUSE_ONX_KEY = was; else delete process.env.GROUSE_ONX_KEY;
  assert.equal(at({}, "", "TN-Grouse-Since-2000.gpx").status, 404);
  const box = withOnx('<body><h3 style="margin-top:0">Combined dataset (download)</h3></body>'); assert.ok(box.indexOf('id="onx"') > 0 && box.indexOf('id="onx"') < box.indexOf("Combined dataset")); assert.ok(withOnx("<body></body>").includes('id="onx"'));
  const { ownLeaflet } = await import("../lib/grouse.js"), page = ownLeaflet('<link href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js">');
  assert.ok(!page.includes("unpkg")); for (const [, f] of page.matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(existsSync(new URL("../public" + f, import.meta.url)), f);
  ok("the grouse map opens only with its link, and nothing of it is public");
}
// ---- adding and removing, against a real database ----
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (conn.length) {
  const { usePsql } = await import("./pg-adapter.mjs"), { fakeGoogle } = await import("./google-test.mjs"), { spawnSync } = await import("node:child_process");
  usePsql(conn); const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "admin@example.com";
  spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"]);
  const api = (await import("../api/shops.js")).default, auth = (await import("../api/auth.js")).default, page = (await import("../api/page.js")).default;
  const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((done) => { const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { done({ status: this.statusCode, body: o }); }, end(b) { done({ status: this.statusCode, body: b }); } }; h({ method, query, body, headers: { authorization: token ? "Bearer " + token : "", "x-forwarded-for": "10.0.0.9", host: "t.example" } }, res); });
  const who = async (sub) => (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) } })).body.token;
  const admin = await who("admin"), other = await who("someone"), P = (op, b, token = admin) => call(api, { method: "POST", body: { op, ...b }, token }), guides = async () => (await call(page, { query: { kind: "guides" } })).body;
  const g = { kind: "guide", name: "Test Guide", city: "Mt. Juliet", state: "TN", phone: "(615) 555-0101", website: "testguide.com" };
  // anyone signed in with Google adds a shop or a guide; nothing else
  const guest = (await call(auth, { method: "POST", body: { type: "guest", name: "Guest" } })).body.token, mineOf = async (t) => (await call(api, { query: { op: "listings" }, token: t })).body;
  const sh = { kind: "shop", name: "Test Fly Shop", city: "Knoxville", state: "TN", website: "testshop.com" }, shops = async () => (await call(page, { query: { kind: "shops" } })).body;
  assert.equal((await P("listing_add", sh, guest)).status, 403); assert.equal((await P("listing_add", { kind: "news", name: "X", website: "https://x.com" }, other)).status, 403);
  assert.equal((await P("listing_add", sh, other)).status, 200); assert.ok((await shops()).includes(">Test Fly Shop<")); assert.deepEqual(await mineOf(other), { admin: false });
  assert.equal((await P("listing_remove", { kind: "guide", name: "Music City Anglers" }, other)).status, 403); assert.equal((await P("listing_restore", { kind: "shop", name: "Test Fly Shop" }, other)).status, 403);
  for (const [t, code] of [[other, 403], [guest, 403], [undefined, 401]]) assert.equal((await P("listing_remove", { kind: "shop", name: "Test Fly Shop" }, t === undefined ? "" : t)).status, code, "only the admin removes, even what someone else added"); assert.ok((await shops()).includes("Test Fly Shop"));
  await P("listing_remove", { kind: "shop", name: "Test Fly Shop" }); assert.equal((await P("listing_add", sh, other)).status, 409, "what the admin takes down stays down"); await q("delete from listings");
  let h;
  // a guide saved while lists were stored as strings: the page has to open, and the repair turns them back into lists
  await q(`insert into guides (id, slug, user_id, name, city, about, instagrams, rivers, trips, shops, at, updated) select 'gdx', 'old-row', user_id, 'Old Row Guide', 'Brentwoord', 'Floats the Caney Fork.', to_jsonb('[]'::text), to_jsonb('["caney_fork"]'::text), to_jsonb('["float"]'::text), to_jsonb('[]'::text), 1, 1 from (select id as user_id from users limit 1) u`);
  h = "" + await guides(); assert.ok(h.includes("Old Row Guide") && /"n":"Old Row Guide"[^}]*"a":3\d/.test(h), "listed and on the map");
  const { SCHEMA } = await import("../lib/db.js"); for (const x of SCHEMA.filter((y) => /jsonb_typeof/.test(y))) await q(x);
  assert.deepEqual(await q("select jsonb_typeof(rivers) as r, jsonb_typeof(trips) as t from guides where id = 'gdx'"), [{ r: "array", t: "array" }]);
  assert.ok((await call(page, { query: { kind: "river", key: "caney-fork" } })).body.includes("Old Row Guide"));
  // a page here gets a pin, and the admin can take it down from the map page and put it back
  const pins = (x, tab) => JSON.parse(/id="of-data">(.*?)<\/script>/s.exec(x)[1])[tab];
  assert.equal((await P("shop_create", { name: "Page Fly Shop", city: "Franklin", state: "TN", rivers: ["caney_fork"] })).status, 200);
  const sp = pins(await shops(), "shops").find((x) => x.n === "Page Fly Shop"); assert.ok(sp && sp.pg === "page-fly-shop" && Math.abs(sp.a - 35.925) < .01, "a listed shop is pinned at its town");
  assert.ok((await shops()).includes('data-listing="Page Fly Shop" data-page="page-fly-shop"'));
  assert.equal((await P("shop_status", { shop: "page-fly-shop", status: "hidden" }, other)).status, 403);
  await P("shop_status", { shop: "page-fly-shop", status: "hidden" }); await P("guide_status", { guide: "old-row", status: "hidden" });
  assert.ok(!(await shops()).includes("Page Fly Shop") && !(await guides()).includes("Old Row Guide"));
  assert.deepEqual((await mineOf(admin)).removed, [{ kind: "shop", name: "Page Fly Shop", page: "page-fly-shop" }, { kind: "guide", name: "Old Row Guide", page: "old-row" }]);
  await P("shop_status", { shop: "page-fly-shop", status: "active" }); assert.ok((await shops()).includes("Page Fly Shop"));
  assert.equal((await P("listing_add", { ...sh, name: "Far Shop", city: "Memphis" })).status, 400, "a town the map doesn't show is turned down"); await q("delete from fly_shops");
  await q("delete from guides where id = 'gdx'");
  assert.equal((await P("listing_add", { ...g, city: "Nowhereville" })).status, 400); assert.equal((await P("listing_add", { ...g, phone: "123" })).status, 400); assert.equal((await P("listing_add", { ...g, phone: "", website: "" })).status, 400);
  assert.equal((await P("listing_add", g)).status, 200); h = await guides(); assert.ok(h.includes(">Test Guide<") && h.includes("tel:+16155550101") && h.includes('href="https://testguide.com/"'));
  assert.equal((await P("listing_add", { ...g, name: "music city anglers" })).status, 409);
  assert.equal((await P("listing_remove", { kind: "guide", name: "Music City Anglers" })).status, 200); assert.ok(!(await guides()).includes("Music City Anglers"));
  assert.deepEqual((await call(api, { query: { op: "listings" }, token: admin })).body, { admin: true, removed: [{ kind: "guide", name: "Music City Anglers" }] });
  assert.equal((await P("listing_restore", { kind: "guide", name: "Music City Anglers" })).status, 200); h = await guides(); assert.ok(h.includes(">Music City Anglers<") && h.includes("615-829-6249"));
  assert.equal((await P("listing_remove", { kind: "guide", name: "Test Guide" })).status, 200); assert.ok(!(await guides()).includes("Test Guide"));
  assert.equal((await P("listing_add", { kind: "news", name: "Sulphurs are on", website: "https://example.com/x" })).status, 200); assert.ok((await call(page, { query: { kind: "news" } })).body.includes("Sulphurs are on"));
  assert.equal((await P("listing_add", { kind: "news", name: "Bad", website: "javascript:alert(1)" })).status, 400);
  ok("only the admin can add, remove and put back; a bad town, phone or link is refused; the page changes at once");
}
readFileSync(new URL("../public/outfitters.js", import.meta.url)); console.log("outfitters: ok");
process.exit(0);
