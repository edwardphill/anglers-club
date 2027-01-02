// Upvotes on the News page: who may, one each, taking one back, only real stories, and what a profile card shows.
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn); const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "admin@example.com";
globalThis.fetch = async () => { throw new Error("no network in tests"); };   // the feeds are down; the page still has its own stories
const { q } = await import("../lib/db.js"); await q("drop schema public cascade"); await q("create schema public");
const [forum, auth, page, shops] = (await Promise.all(["forum", "auth", "page", "shops"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const { stampOf } = await import("../lib/news-votes.js"), { callTool } = await import("../lib/mcp.js");
const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": "10.0.0.9", host: "test.example" } }, res);
});
const V = (body, token) => call(forum, { method: "POST", query: { on: "news" }, body, token }), votes = async (token) => (await call(forum, { query: { on: "news" }, token })).body;
const enter = async (body) => (await call(auth, { method: "POST", body })).body, google = (sub, name) => enter({ type: "google", credential: G.mint({ sub, email: `${sub}@example.com`, name }) });
const un = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const news = async () => { const h = (await call(page, { query: { kind: "news" } })).body; return { h, rows: [...h.matchAll(/<button[^>]*class="up"[^>]*data-url="([^"]*)" data-title="([^"]*)" data-source="([^"]*)" data-stamp="([^"]*)"[^>]*>.*?<b>(\d*)<\/b>/g)].map((m) => ({ url: un(m[1]), title: un(m[2]), source: un(m[3]), stamp: m[4], n: m[5] })) }; };
let n = 0; const ok = (s) => console.log("ok", ++n, s);

const ann = await google("ann", "Zebulon Smith"), bo = await google("bo", "Bo"), admin = await google("admin", "Ed"), guest = await enter({ type: "guest", name: "Gus" });
let { rows } = await news(); assert.ok(rows.length >= 2); assert.ok(rows.every((r) => r.n === "" && r.stamp === stampOf(r))); assert.equal(new Set(rows.map((r) => r.url)).size, rows.length);
const s = rows[0], col = rows.find((r) => r.source === "Edward Hill, Times Free Press"), up = (x) => ({ up: true, url: x.url, title: x.title, source: x.source, stamp: x.stamp }); assert.ok(col);
assert.equal((await V(up(s))).status, 401); assert.equal((await V(up(s), guest.token)).status, 403); assert.deepEqual(await votes(), { votes: {}, mine: [] });
ok("every story on the page has an upvote, and it takes a Google sign-in");

let r = await V(up(s), ann.token); assert.deepEqual([r.status, r.body], [200, { votes: 1, profile: false }]); assert.equal((await V(up(s), ann.token)).body.votes, 1); assert.equal((await V(up(s), bo.token)).body.votes, 2); await V(up(col), ann.token);
let v = await votes(ann.token); assert.equal(v.votes[s.url], 2); assert.deepEqual(new Set(v.mine), new Set([s.url, col.url])); assert.deepEqual((await votes()).mine, []); assert.ok(!JSON.stringify(await votes()).includes("Zebulon"));
const again = await news(); assert.equal(again.rows[0].n, "2"); assert.deepEqual(again.rows.map((x) => x.url), rows.map((x) => x.url)); assert.ok(!again.h.includes("Zebulon"));
ok("one each, counted on the page without names, and the order of the page stays the same");

for (const bad of [{ title: "Buy my flies" }, { url: "https://spam.example/" }, { source: "The Times" }, { stamp: "" }, { stamp: undefined }, { up: "yes" }, { url: 5 }]) assert.equal((await V({ ...up(s), ...bad }, bo.token)).status, 409, JSON.stringify(bad));
assert.equal((await q("select 1 from news_votes")).length, 3);
ok("a headline or link that didn't come from the page is refused");

await q("insert into profiles (user_id, id, first_name, about, photo_id, b64, width, height, status, at, updated) values ($1, 'pfann', 'Ann', '', '', '', 0, 0, 'live', 1, 1)", [ann.user.id]);
const card = async () => (await call(forum, { query: { on: "profile", op: "card", id: "pfann" } })).body;
let c = await card(); assert.equal(c.newsCount, 2); assert.deepEqual(c.news[0], { url: col.url, title: col.title }); assert.equal((await V(up(s), ann.token)).body.profile, true);
assert.equal((await V({ up: false, url: col.url }, bo.token)).body.votes, 1); assert.equal((await V({ up: false, url: col.url }, ann.token)).body.votes, 0); c = await card(); assert.deepEqual(c.news.map((x) => x.url), [s.url]);
ok("a profile shows what its owner upvoted, until they take it back, and nobody can take back someone else's");

const L = (op, x) => call(shops, { method: "POST", body: { op, kind: "news", ...x }, token: admin.token });
assert.equal((await L("listing_add", { name: "Sulphurs are on", website: "https://example.com/x" })).status, 200); const pin = (await news()).rows.find((x) => x.url === "https://example.com/x"); assert.ok(pin);
assert.equal((await V(up(pin), ann.token)).status, 200); assert.equal((await card()).newsCount, 2); await L("listing_remove", { name: "Sulphurs are on" }); c = await card(); assert.equal(c.newsCount, 1); assert.ok(!c.news.some((x) => x.url === pin.url));
ok("a headline the admin takes down leaves profiles too");

await V(up(col), bo.token); const got = await callTool("fishing_news", {}, { base: "https://t.example" }); assert.equal(got.columns.find((x) => x.url === col.url).upvotes, 1); assert.ok(!JSON.stringify(got).includes("Zebulon"));
ok("AI tools get the number and nobody's name");
console.log("news-votes: ok"); process.exit(0);
