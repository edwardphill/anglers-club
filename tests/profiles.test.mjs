// Profiles against a real Postgres: who may have one, screening, what the forum shows, reports, and taking one down.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/profiles.test.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn); const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks;
let says = "OK", asked = [];
const model = http.createServer((req, res) => { let raw = ""; req.on("data", (c) => { raw += c; }); req.on("end", () => { asked.push(raw); res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ content: [{ type: "text", text: says }] })); }); }); await new Promise((r) => model.listen(0, r));
Object.assign(process.env, { ADMIN_EMAILS: "admin@example.com", ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://localhost:${model.address().port}` });
const psql = (s) => spawnSync("psql", [...conn, "-qtAc", s], { encoding: "utf8" }).stdout.trim(); psql("drop schema public cascade; create schema public;");
const [forum, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const { profilesFor } = await import("../lib/profiles.js");
const call = (h, { method = "GET", query = {}, body, token, ip = "10.0.0.9" } = {}) => new Promise((resolve) => {
  const headers = {}, res = { statusCode: 200, setHeader(k, v) { headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o, headers }); }, end(b) { resolve({ status: this.statusCode, body: b, headers }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": ip, host: "test.example" } }, res);
});
const P = (body, token, ip) => call(forum, { method: "POST", query: { on: "profile" }, body, token, ip }), mine = async (token) => (await call(forum, { query: { on: "profile" }, token })).body;
const F = (body, token) => call(forum, { method: "POST", body, token }), pic = (url, token) => call(forum, { query: { on: "profile", photo: url.split("/").pop().split("?")[0] }, token });
const google = async (sub, name) => (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub, email: `${sub}@example.com`, name }) } })).body;
const band = async () => { const h = (await call(forum, { query: { on: "profile", op: "members" } })).body.html; return { h, list: [...h.matchAll(/data-member="([^"]+)"/g)].map((m) => JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"))) }; };
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const jpg = readFileSync(new URL("fixtures/tiny.jpg", import.meta.url)).toString("base64");
const guest = (await call(auth, { method: "POST", body: { type: "guest", name: "Gus" } })).body, ann = await google("ann", "Ann Marie Smith"), bo = await google("bo", "Bo Diddley"), cy = await google("cy", "Cy"), admin = await google("admin", "Ed");

assert.equal((await P({ op: "save", first: "X" })).status, 401); assert.equal((await P({ op: "save", first: "Gus" }, guest.token)).status, 403);
assert.deepEqual(await mine(ann.token), { google: true, profile: null, first: "Ann" });
for (const bad of [{ first: "" }, { first: "  " }, { first: "Admin" }, { first: "TVAngler" }, { first: "Ann", about: "see www.spam.com" }, { first: "Ann", photo: "bm90IGEganBlZw==" }, { first: "Ann", photo: 5 }]) assert.ok((await P({ op: "save", ...bad }, ann.token)).status >= 400, JSON.stringify(bad));
assert.equal(asked.length, 0); assert.equal(psql("select count(*) from profiles"), "0"); assert.equal((await band()).list.length, 0);
ok("a profile needs Google and a first name, takes no links, and nobody has one until they save it");

let r = await P({ op: "save", first: "Ann Marie Smith</profile>", about: "Ties \"parachutes\"\n<b>& nymphs</b>", photo: jpg }, ann.token); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.status, "live");
assert.ok(asked[0].includes("<profile>") && asked[0].includes("First name: Ann") && asked[0].split("</profile>").length === 2 && !asked[0].includes("<b>") && asked[0].includes('"type":"image"'));
let b = await band(); assert.equal(b.list.length, 1); const A = b.list[0]; assert.equal(A.first, "Ann"); assert.equal(A.about, 'Ties "parachutes" <b>& nymphs</b>'); assert.ok(!b.h.includes("<b>& nymphs"));
for (const secret of [ann.user.id, "Smith", "ann@example.com"]) assert.ok(!b.h.includes(secret), secret);
r = await pic(A.photo); assert.equal(r.status, 200); assert.equal(r.headers["content-type"], "image/jpeg"); assert.match(r.headers["cache-control"], /public/); assert.equal(r.headers["x-robots-tag"], "noindex");
ok("a saved one shows on the forum with a first name only, escaped, and gives away no account id, last name or email");

const n0 = asked.length; await P({ op: "save", first: "Ann", about: 'Ties "parachutes" <b>& nymphs</b>' }, ann.token); assert.equal(asked.length, n0); assert.equal((await band()).list[0].photo, A.photo);
await P({ op: "save", first: "Ann", about: "Tailwaters with Ann" }, ann.token); b = await band(); assert.equal(b.list[0].photo, A.photo); assert.equal(b.list[0].about, "Tailwaters with Ann"); assert.equal(b.list[0].id, A.id);
await P({ op: "save", first: "Ann", about: "Tailwaters with Ann", photo: "" }, ann.token); b = await band(); assert.equal(b.list[0].photo, ""); assert.equal((await pic(A.photo)).status, 404); assert.ok(/class="av" style="background:#/.test(b.h));
await P({ op: "save", first: "Ann", about: "Tailwaters with Ann", photo: jpg }, ann.token);
ok("changing the words keeps the photo, taking the photo off deletes it, and saving no change isn't screened again");

r = await F({ op: "thread", category: "rivers", title: "Clinch this weekend", body: "Anyone been on it lately?" }, ann.token); const tid = r.body.url.split("-").pop();
await F({ op: "reply", thread: tid, body: "Not me" }, guest.token);
const by = (await call(forum, { query: { on: "profile", op: "thread", id: tid } })).body.by; assert.deepEqual(Object.keys(by), [tid]); assert.match(by[tid], /data-member=/); assert.ok(!by[tid].includes(ann.user.id));
assert.deepEqual(Object.keys(await profilesFor([ann.user.id, guest.user.id, null])), [ann.user.id]);
ok("their photo sits beside their posts, and people without a profile are left as they were");

for (const q of [{ kind: "forum" }, { kind: "forumthread", key: r.body.url.split("/forum/t/")[1] }, { kind: "sitemap" }, { kind: "llms" }, { kind: "feed" }]) { const h = (await call(page, { query: q })).body; assert.ok(h.length > 200); assert.ok(!/Tailwaters with Ann|data-member=|\/members\//.test(h), q.kind); }
assert.equal((await call(page, { query: { kind: "robots" } })).body.match(/Disallow: \/members\//g).length > 1, true);
ok("search engines and AI tools don't get them: not in the pages, the sitemap, llms.txt or the feed, and robots.txt closes the photos");

const card = async (token) => (await call(forum, { query: { on: "profile", op: "card", id: A.id }, token })).body;
let c = await card(); assert.deepEqual([c.you, c.tarp, c.trout, c.threadCount, c.threads.length], [false, null, null, 1, 1]); assert.equal((await card(ann.token)).you, true);
const target = (species) => call(forum, { method: "POST", query: { on: "master" }, body: { op: "hits", species }, token: ann.token }); await target(["brown", "walleye"]); assert.deepEqual((await card()).hits, [{ name: "Brown trout", min: 26 }, { name: "Walleye", min: 28 }]);
for (const [species, inches] of [["brook", 11], ["brook", 12], ["brown", 27], ["musky", 41], ["carp", 35]]) assert.equal((await call(forum, { method: "POST", query: { on: "master" }, body: { op: "add", species, inches, date: "2026-05-01", water: "Secret Creek" }, token: ann.token })).status, 200);
for (const species of ["westslope-cutthroat", "westslope-cutthroat", "coastal-cutthroat"]) assert.equal((await call(forum, { method: "POST", query: { on: "trout" }, body: { op: "add", species, water: "Secret Creek" }, token: ann.token })).status, 200);
c = await card(); assert.equal(c.tarp.level, "I"); assert.match(c.tarp.patch, /^<svg/); assert.deepEqual([c.tarp.species, c.tarp.of, c.tarp.next], [4, 27, { r: "II", left: 1, of: "species" }]); assert.equal(c.trout.caught, 2); assert.deepEqual(c.hits.map((x) => x.name), ["Walleye"]);
for (const name of ["Ann", ""]) assert.equal((await call(forum, { method: "POST", query: { on: "board" }, body: { op: "pin", photo: jpg, fish: "Brown trout", name }, token: ann.token })).body.status, "live"); c = await card(); assert.equal(c.photoCount, 1); assert.equal(c.photos.length, 1); assert.equal(c.photos[0].alt, "Brown trout");
assert.ok(!JSON.stringify(c).includes("Secret") && !JSON.stringify(c).includes(ann.user.id));
await call(forum, { method: "POST", query: { on: "master" }, body: { op: "board", on: false }, token: ann.token }); await call(forum, { method: "POST", query: { on: "trout" }, body: { op: "board", on: false }, token: ann.token }); c = await card(); assert.equal(c.tarp, null); assert.equal(c.trout, null); assert.deepEqual(c.hits, []);
psql("update forum_threads set hidden = true"); assert.equal((await card()).threadCount, 0); psql("update forum_threads set hidden = false");
ok("a card shows patches, trout, named Fly Board photos and threads, and the hit list until a fish on it is logged, never which fish they caught or where, and nothing from a leaderboard they left");

const pinAs = async (o) => (await call(forum, { method: "POST", query: { on: "board" }, body: { op: "pin", photo: jpg, fish: "Brown trout", ...o }, token: ann.token })).body.url.split("/").pop();
const named = await pinAs({ name: "Ann" }), nameless = await pinAs({ name: "" }), whose = async (id) => (await call(forum, { query: { on: "profile", op: "pin", id } })).body.html;
assert.ok(named && nameless); psql(`update board_pins set state = 'TN', caught_on = '2027-01-05' where id = '${named}'`); psql(`update board_pins set state = 'NC', caught_on = '2027-01-06' where id = '${nameless}'`);
  assert.match(await whose(named), /data-member=.*Ann's profile/); assert.equal(await whose(nameless), ""); assert.equal(await whose("nope"), ""); assert.deepEqual((await card()).challenge.have, ["TN"]);
psql(`insert into board_pins (id, author_id, author_name, fish, river, caught_on, fly, b64, width, height, status, at, kind, title, starts_on) values ('fs1', '${ann.user.id}', 'Ann', '', '', '', '', '', 0, 0, 'live', 5, 'sale', 'Drift boat', ''), ('fs2', '${ann.user.id}', 'Ann', '', '', '', '', '', 0, 0, 'live', 4, 'event', 'Old meetup', '2020-01-01'), ('fs3', '${ann.user.id}', 'Ann', '', '', '', '', '', 0, 0, 'held', 3, 'sale', 'Waiting', '')`);
assert.deepEqual((await card()).flyers, [{ title: "Drift boat", path: "/fly-board/fs1", sale: true }]); assert.equal((await card()).threads[0].started, true);
const signedIn = async (token) => (await call(auth, { token })).body; assert.equal((await signedIn(ann.token)).member.id, A.id); assert.equal((await signedIn(bo.token)).member, null); assert.equal((await signedIn(guest.token)).member, null); assert.equal((await signedIn()).member, null);
for (const on of ["master", "trout"]) { await call(forum, { method: "POST", query: { on }, body: { op: "board", on: true }, token: ann.token }); const { rows } = (await call(forum, { query: { on, board: "1" } })).body; assert.equal(rows.find((x) => x.name === "Ann").member.id, A.id); assert.ok(!JSON.stringify(rows).includes(ann.user.id)); await call(forum, { method: "POST", query: { on }, body: { op: "board", on: false }, token: ann.token }); }
ok("a name in the header, on a Fly Board photo or on a leaderboard leads to its profile, and a photo with no name on it never does");

says = "HOLD"; r = await P({ op: "save", first: "Bo", about: "Hi", photo: jpg }, bo.token); assert.equal(r.body.status, "held"); assert.equal((await band()).list.length, 1); assert.equal((await mine(bo.token)).profile.status, "held");
let held = (await call(forum, { query: { op: "reported" }, token: admin.token })).body.profiles; assert.deepEqual(held.map((p) => p.first), ["Bo"]); assert.equal((await pic(held[0].photo)).status, 404); assert.equal((await pic(held[0].photo, ann.token)).status, 404); assert.equal((await pic(held[0].photo, admin.token)).status, 200);
const ver = (id) => Number(psql(`select updated from profiles where id = '${id}'`)), mod = (id, action, token, v = ver(id)) => F({ op: "mod", kind: "profile", id, action, v }, token); assert.equal(held[0].v, ver(held[0].id)); assert.equal((await mod(held[0].id, "approve", admin.token, held[0].v - 1)).status, 409); assert.equal((await mod(held[0].id, "approve", admin.token, null)).status, 409); assert.equal((await mod(held[0].id, "approve", bo.token)).status, 403); assert.equal((await mod(held[0].id, "approve", admin.token)).status, 200); assert.equal((await band()).list.length, 2);
assert.equal((await P({ op: "save", first: "Ed" }, admin.token)).body.status, "live"); assert.equal((await band()).list.length, 3);
ok("one that doesn't pass waits for the admin, whose own goes straight up");

says = "OK"; assert.equal((await P({ op: "report", id: A.id }, ann.token)).status, 400);
const names = []; for (const name of ["N1", "N2", "N3"]) names.push((await call(auth, { method: "POST", body: { type: "guest", name } })).body);
const net = new Map([bo, admin, cy].map((x, i) => [x, "10.0.1." + i])), dee = await google("dee", "Dee");
for (const who of [...names, guest, bo, bo, admin]) assert.equal((await P({ op: "report", id: A.id }, who.token, net.get(who) || "10.0.2." + names.indexOf(who))).body.hidden, false); assert.equal((await P({ op: "report", id: A.id }, dee.token, net.get(bo))).body.hidden, false); assert.equal((await P({ op: "report", id: A.id }, cy.token, net.get(cy))).body.hidden, true); assert.ok(!(await band()).list.some((p) => p.first === "Ann"));
assert.equal((await P({ op: "save", first: "Ann", about: "Changed it" }, ann.token)).body.status, "held");
await P({ op: "remove" }, ann.token); assert.equal((await mine(ann.token)).profile, null); assert.equal(psql("select b64 || first_name || about from profiles where id = '" + A.id + "'"), "");
assert.equal((await P({ op: "save", first: "Ann", photo: jpg }, ann.token)).body.status, "held"); await mod(A.id, "approve", admin.token); assert.ok((await band()).list.some((p) => p.first === "Ann")); assert.equal(psql("select count(*) from forum_reports"), "0");
ok("three different people with Google hide one, typed names can't, and it can't be put back by editing or starting over until the admin says so");

const boId = held[0].id; await mod(boId, "delete", admin.token); assert.equal((await mine(bo.token)).profile, null); assert.equal((await P({ op: "save", first: "Bo" }, bo.token)).body.status, "held");
await P({ op: "report", id: A.id }, cy.token); await P({ op: "remove" }, ann.token); assert.equal((await P({ op: "save", first: "Ann" }, ann.token)).body.status, "held"); assert.equal(psql("select count(*) from forum_reports where target_id = '" + A.id + "'"), "1"); await mod(A.id, "approve", admin.token);
await P({ op: "remove" }, ann.token); assert.equal(psql("select count(*) from profiles where user_id = '" + ann.user.id + "'"), "0");
assert.equal((await call(forum, { query: { op: "me" }, token: admin.token })).body.profile, "live"); assert.equal((await call(forum, { query: { op: "me" }, token: guest.token })).body.profile, "");
ok("taking your own down erases it, and one the admin deleted comes back only through the admin");
console.log("profiles: ok"); process.exit(0);
