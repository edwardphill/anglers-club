// The admin page against a real Postgres: only the admin gets the numbers, each kind of signup counts once, and visits add up.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/admin.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
import { dayOf } from "../lib/visits.js";
let n = 0; const ok = (s) => console.log("ok", ++n, s);
assert.equal(dayOf(Date.parse("2026-12-30T05:59:00Z")), "2026-12-29"); assert.equal(dayOf(Date.parse("2026-12-30T06:00:00Z")), "2026-12-30"); ok("a day starts at midnight Central");
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "boss@example.com";
const [api, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-v", "ON_ERROR_STOP=1", "-c", s]); assert.equal(r.status, 0, String(r.stderr)); };
const UA = "Mozilla/5.0 (iPhone) Safari/604.1";
const call = (h, { method = "GET", query = {}, body, token, ua = UA } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "user-agent": ua, "x-forwarded-for": "10.1.1.1", host: "test.example" } }, res);
});
const admin = (token) => call(api, { query: { on: "admin" }, token }), visit = (o = {}) => call(api, { method: "POST", query: { on: "visit" }, ...o });
const sign = async (body, token) => (await call(auth, { method: "POST", body, token })).body, google = (sub, token) => sign({ type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) }, token);
sql("drop schema public cascade; create schema public;");

const boss = await google("boss"), ann = await google("ann"), bob = await sign({ type: "guest", name: "Bob" });
assert.equal((await admin()).status, 401);
for (const t of [ann.token, bob.token]) { const r = await admin(t); assert.equal(r.status, 403); assert.deepEqual(Object.keys(r.body), ["error"]); }
let r = await call(page, { query: { kind: "admin" } }); assert.equal(r.status, 200); assert.match(r.body, /noindex/); assert.ok(!/ann@|Bob/.test(r.body)); ok("only the admin gets the numbers, and the page itself holds none");

r = await admin(boss.token); assert.equal(r.status, 200); assert.equal(r.body.since, null); assert.equal(r.body.days.length, 30); assert.equal(r.body.days[29].visitors, null);
await visit(); await visit({ token: ann.token }); assert.equal((await visit({ token: boss.token })).status, 200); await visit({ ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" }); await visit({ ua: "" });
process.env.VERCEL_ENV = "preview"; await visit(); delete process.env.VERCEL_ENV;
assert.equal((await call(api, { query: { on: "visit" } })).status, 405);
r = (await admin(boss.token)).body; assert.equal(r.days[29].visitors, 2); assert.equal(r.days[29].day, r.today); assert.equal(r.since, r.today); assert.equal(r.days[28].visitors, null); ok("visits add up, without the admin, bots or test copies of the site, and earlier days are blank instead of zero");

assert.deepEqual(r.totals, { all: 3, google: 2, name: 1 }); assert.deepEqual([r.days[29].google, r.days[29].name], [2, 1]);
const phone = await sign({ type: "guest", name: "Ann phone" }); assert.equal((await admin(boss.token)).body.totals.all, 4);
await google("ann", phone.token); r = (await admin(boss.token)).body; assert.equal(r.totals.all, 3); assert.ok(!r.users.some((u) => u.name === "Ann phone"));
await google("bob", bob.token); r = (await admin(boss.token)).body; assert.deepEqual(r.totals, { all: 3, google: 3, name: 0 }); assert.equal(r.users.find((u) => u.name === "Bob").email, "bob@example.com"); ok("someone who starts with a name and adds Google later is one signup");
sql("update users set at = at - 86400000.0 * 40 where email = 'ann@example.com'");
r = (await admin(boss.token)).body; assert.equal(r.days.reduce((t, d) => t + d.google + d.name, 0), 2); assert.equal(r.totals.all, 3); assert.equal(r.users[2].email, "ann@example.com"); assert.ok(r.users[2].seen > r.users[2].at); ok("older signups stay in the total and the list, newest first");

// A database made before this page gets the new table and column.
sql("drop table visits; alter table users drop column merged;");
const { ensureSchema } = await import("../lib/db.js?again"); await ensureSchema(); assert.equal((await visit()).status, 200); assert.equal((await admin(boss.token)).body.days[29].visitors, 1); ok("an existing database is updated in place");
console.log("all admin checks passed");
