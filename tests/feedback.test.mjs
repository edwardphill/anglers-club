// Visitors' suggestions against a real Postgres: anyone can send one, only the admin reads them, and there are limits.
// Usage: npm test -- feedback
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "boss@example.com";
const { q } = await import("../lib/db.js");
const [api, auth] = (await Promise.all(["forum", "auth"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const call = (h, { method = "GET", query = {}, body, token, ip = "10.1.1.1" } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": ip } }, res);
});
const send = (body, o = {}) => call(api, { method: "POST", query: { on: "feedback" }, body: { body, page: "/stocking", ...o.more }, ...o });
const mark = (token, id, action) => call(api, { method: "POST", query: { on: "admin" }, body: { op: "feedback", id, action }, token });
const seen = async (token) => (await call(api, { query: { on: "admin" }, token })).body.feedback;
const sign = async (body) => (await call(auth, { method: "POST", body })).body, google = (sub) => sign({ type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) });
await q("drop schema public cascade"); await q("create schema public");

const boss = await google("boss"), bob = await sign({ type: "guest", name: "Bob" });
assert.equal((await send("Hatch charts for the Watauga\n\n\n\n<b>please</b>\u202e")).status, 200);
assert.equal((await send("Boat ramps", { token: bob.token, more: { page: "/x?secret=1" } })).status, 200);
assert.equal((await send("mine", { token: boss.token })).status, 200);
let f = await seen(boss.token);
assert.deepEqual(f.list.map((r) => [r.body, r.name, r.page]), [["mine", "boss", "Trout Stocking"], ["Boat ramps", "Bob", "/x"], ["Hatch charts for the Watauga\n\n<b>please</b>", "", "Trout Stocking"]]);
assert.ok(!JSON.stringify(f).includes("secret")); assert.equal(f.all, 2); assert.equal(f.days[29].n, 2); assert.equal(f.days.length, 30);
ok("anyone can send one, a signed-in name goes with it, and the admin's own aren't counted");

for (const t of [undefined, bob.token]) { const r = await call(api, { query: { on: "admin" }, token: t }); assert.ok([401, 403].includes(r.status)); assert.ok([401, 403].includes((await mark(t, f.list[0].id, "delete")).status)); }
assert.equal((await call(api, { query: { on: "feedback" } })).status, 405);
assert.ok(!("ideas" in (await call(auth, { token: bob.token })).body)); assert.equal((await call(auth, { token: boss.token })).body.ideas, 3);
ok("only the admin can read, tick off or delete them, or sees how many are new");

for (const b of ["", "  \n ", 7, null, "x".repeat(1001)]) assert.equal((await send(b)).status, 400);
assert.equal((await send("buy pills", { more: { website: "http://x" } })).status, 200); assert.equal((await seen(boss.token)).list.length, 3);
ok("empty and very long ones are refused, and a bot's is dropped");

const id = f.list[0].id; assert.equal((await mark(boss.token, id, "done")).status, 200); f = await seen(boss.token); assert.equal(f.list[2].id, id); assert.ok(f.list[2].done); assert.equal((await call(auth, { token: boss.token })).body.ideas, 2);
await mark(boss.token, id, "undo"); assert.ok(!(await seen(boss.token)).list[0].done); await mark(boss.token, id, "delete"); assert.equal((await seen(boss.token)).list.length, 2);
assert.equal((await mark(boss.token, id, "delete")).status, 404); assert.equal((await mark(boss.token, id, "x")).status, 400);
ok("ticking off, putting back and deleting");

let last; for (let i = 0; i < 11; i++) last = await send("again " + i, { ip: "10.2.2.2" }); assert.equal(last.status, 429); assert.equal((await send("from elsewhere", { ip: "10.3.3.3" })).status, 200);
ok("one connection can only send so many in a day");
process.exit(0);
