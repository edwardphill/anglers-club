// The live chat against a real Postgres.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/chat.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run this."); process.exit(0); }
let n = 0; const ok = (s) => console.log("ok", ++n, s);
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "boss@example.com";
const [api, auth] = (await Promise.all(["forum", "auth"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", s]); assert.equal(r.status, 0, String(r.stderr)); return String(r.stdout).trim(); };
const call = (h, { method = "GET", query = {}, body, who, ip = "10.1.1.1" } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); } };
  h({ method, query, body, headers: { authorization: who ? `Bearer ${who.token}` : "", "user-agent": "Mozilla/5.0 Safari/604.1", "x-forwarded-for": ip } }, res);
});
const get = async (who, query = {}) => (await call(api, { query: { on: "chat", ...query }, who })).body;
const post = (who, body, ip) => call(api, { method: "POST", query: { on: "chat" }, body, who, ip });
const say = (who, body, to, ip) => post(who, { op: "say", body, to }, ip);
const guest = async (name) => (await call(auth, { method: "POST", body: { type: "guest", name } })).body;
const google = async (sub, who) => (await call(auth, { method: "POST", who, body: { type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub + " Smith" }) } })).body;
const live = (k) => call(api, { method: "POST", query: { on: "live" }, body: { id: k.repeat(24) } });
const bodies = (r) => r.msgs.map((m) => m.body);
sql("drop schema public cascade; create schema public;");

const ann = await guest("Ann Jones"), bob = await guest("Bob"), gus = await google("gus"), boss = await google("boss"), id = (w) => w.user.id;
await live("a"); assert.equal((await say(ann, "hi")).status, 409); await live("b"); assert.equal((await say(ann, "Anyone on the Caney?")).status, 200); ok("the room opens at two people");
assert.equal((await say(null, "x")).status, 401); let r = await get(null); assert.deepEqual(bodies(r), ["Anyone on the Caney?"]); assert.equal(r.msgs[0].name, "Ann"); assert.equal(r.msgs[0].from, undefined); assert.ok(!JSON.stringify(r).includes(id(ann))); ok("anyone can read the room, by first names, without ids; talking takes a name");
for (const t of ["", "   ", "see www.spam.example", "go to spam.com now", "x".repeat(501), "you f@ggot"]) assert.equal((await say(bob, t)).status, 400, t); assert.equal((await say(bob, "Size 18, a.m. only. 2.5 ft of water")).status, 200); ok("links, slurs, blanks and long messages are refused, ordinary ones aren't");

await get(bob); await get(gus); assert.deepEqual((await get(ann)).here.map((p) => p.name), ["Bob", "gus"]); assert.equal((await say(ann, "hey", id(boss))).status, 403);
const pk = await get(null, { op: "peek" }); assert.deepEqual(pk.here.map((p) => p.name), ["Ann", "Bob", "gus"]); assert.ok(!JSON.stringify(pk).includes(id(ann))); ok("the closed chat shows who has it open, without ids");
assert.equal((await say(ann, "private one", id(bob))).status, 200); assert.equal((await get(bob, { op: "peek" })).unread, 1); assert.deepEqual(bodies(await get(gus)).includes("private one"), false); assert.deepEqual(bodies(await get(gus, { with: id(bob) })), []); assert.deepEqual(bodies(await get(boss, { with: id(ann) })), []);
assert.deepEqual(bodies(await get(bob, { with: id(ann) })), ["private one"]); assert.equal((await get(bob, { op: "peek" })).unread, 0); assert.equal((await call(api, { query: { on: "chat", with: id(ann) } })).status, 401); ok("a private message reaches one person and nobody else, the admin included");

await say(gus, "keep me", id(ann)); await say(gus, "room", ""); sql("update chat_msgs set at = at - 25 * 3600e3::float8"); assert.deepEqual(bodies(await get(ann, { with: id(gus) })), []); assert.deepEqual(bodies(await get(gus, { with: id(ann) })), ["keep me"]); assert.deepEqual((await get(gus)).talks.map((t) => t.name), ["Ann"]);
await say(bob, "new"); assert.equal(sql("select count(*) from chat_msgs where conn <> ''"), "1"); assert.equal(sql("select string_agg(body, '|' order by at) from chat_msgs"), "keep me|new"); ok("after a day messages are deleted, except conversations of someone signed in with Google");
await post(ann, { op: "clear", user: id(gus) }); assert.deepEqual(bodies(await get(gus, { with: id(ann) })), []); assert.equal(sql("select count(*) from chat_msgs where to_id is not null"), "0"); ok("either person can delete the conversation");

await say(ann, "bad thing", id(bob)); const bad = (await get(bob, { with: id(ann) })).msgs[0].id; assert.equal((await post(gus, { op: "report", id: bad })).status, 404); await post(bob, { op: "report", id: bad }); assert.deepEqual(bodies(await get(bob, { with: id(ann) })), []);
await post(ann, { op: "clear", user: id(bob) }); assert.equal((await call(api, { query: { on: "chat", op: "reported" }, who: bob })).status, 403); r = await get(boss, { op: "reported" }); assert.equal(r.reported[0].body, "bad thing"); assert.equal((await get(boss, { op: "peek" })).reports, 1); assert.equal((await get(bob, { op: "peek" })).reports, 0); ok("a reported private message reaches the admin, even if its writer deletes the conversation");
await post(boss, { op: "delete", id: bad }); assert.equal((await get(boss, { op: "reported" })).reported.length, 0);
await say(ann, "rude"); const rude = (await get(bob)).msgs.at(-1).id; await post(bob, { op: "report", id: rude }); assert.ok(!bodies(await get(bob)).includes("rude")); assert.ok(bodies(await get(null)).includes("rude")); await post(gus, { op: "report", id: rude }); assert.ok(bodies(await get(null)).includes("rude")); await post(boss, { op: "report", id: rude }, "10.2.2.2"); assert.ok(!bodies(await get(null)).includes("rude")); await post(boss, { op: "keep", id: rude }); assert.ok(bodies(await get(null)).includes("rude")); ok("reports from two connections, not two names, take a message out of the room, and the admin can put it back");

await post(bob, { op: "block", user: id(ann) }); assert.ok(!bodies(await get(bob)).includes("rude")); assert.ok(!bodies(await get(ann)).includes("new")); assert.equal((await say(ann, "hey", id(bob))).status, 403); assert.ok(!(await get(ann)).here.some((p) => p.name === "Bob")); await post(bob, { op: "unblock", user: id(ann) }); assert.equal((await say(ann, "hey", id(bob))).status, 200); ok("a block keeps two people apart both ways");

for (const op of ["ban", "unban", "delete", "keep"]) assert.equal((await post(bob, { op, user: id(ann), id: rude })).status, 403);
await say(ann, "again", "", "10.7.7.7"); await post(boss, { op: "ban", user: id(ann) }); assert.equal((await say(ann, "still here", "", "10.8.8.8")).status, 403); assert.ok(!bodies(await get(null)).includes("rude"));
const ann2 = await guest("Ann2"), cat = await google("cat"); assert.equal((await say(ann2, "back", "", "10.7.7.7")).status, 403); assert.equal((await say(cat, "neighbor", "", "10.7.7.7")).status, 200); assert.equal((await say(ann2, "other wifi", "", "10.6.6.6")).status, 200);
const annG = await google("cat", ann); assert.equal((await say(annG, "sneaky", "", "10.5.5.5")).status, 403); ok("a ban holds through a new name on the same connection and through signing in, and spares others there who use Google");

const { saveProfile, profileInput } = await import("../lib/profiles.js"); await saveProfile({ ...gus.user, g: true }, profileInput({ first: "Augustus", about: "Mostly streamers." })); sql("update profiles set status = 'live'"); await get(gus); await say(gus, "profile check");
r = await get(bob); const gm = r.msgs.at(-1); assert.equal(gm.name, "Augustus"); assert.equal(gm.face.about, "Mostly streamers."); assert.equal(gm.uid, undefined); assert.equal(r.here.find((p) => p.id === id(gus)).face.first, "Augustus"); r = await get(null); assert.ok(r.msgs.at(-1).face && !JSON.stringify(r).includes(id(gus))); sql("update profiles set status = 'held'"); assert.equal((await get(bob)).msgs.at(-1).face, undefined); ok("a member's profile shows in the chat only while it is up");
let last; for (let i = 0; i < 13; i++) last = await say(gus, "m" + i); assert.equal(last.status, 429); const crowd = []; for (let i = 0; i < 4; i++) crowd.push(await guest("G" + i)); let got = []; for (let i = 0; i < 36; i++) got.push((await say(crowd[i % 4], "c" + i, "", "10.3.3.3")).status); assert.equal(got.filter((x) => x === 200).length, 30); ok("one person can't flood the room, and neither can one connection with many names");
const page = (await import("../api/page.js")).default, see = (kind) => new Promise((resolve) => { const o = {}; page({ method: "GET", query: { kind }, headers: { host: "test.example" } }, { statusCode: 200, setHeader() {}, status() { return this; }, end: resolve, send: resolve }); });
const [cp, map, ai, feed] = [await see("chat"), await see("sitemap"), await see("llms"), await see("feed")].map(String);
assert.ok(cp.includes("<h1>Fly fishing chat</h1>") && cp.includes('/chat">') && cp.includes("index,follow") && cp.includes('"FAQPage"')); JSON.parse(cp.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]); assert.ok(map.includes("/chat</loc>") && ai.includes("/chat)"));
await say(bob, "zanzibar secret spot"); for (const t of [cp, await see("chat"), await see("sitemap"), await see("llms"), await see("feed"), await see("robots")]) assert.ok(!String(t).includes("zanzibar")); assert.ok(String(await see("robots")).includes("Disallow: /api/")); ok("the chat's page is in the sitemap and llms.txt, and no message is on it, in them or in the feed");
console.log("all chat checks passed");
