// How many people are on the site now, against a real Postgres.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/live.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { LIVE_MS } from "../lib/live.js";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run this."); process.exit(0); }
let n = 0; const ok = (s) => console.log("ok", ++n, s);
usePsql(conn);
const api = (await import("../api/forum.js")).default;
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", s]); assert.equal(r.status, 0, String(r.stderr)); return String(r.stdout).trim(); };
const hi = (id, { ua = "Mozilla/5.0 (iPhone) Safari/604.1", method = "POST", ip = "10.1.1.1" } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); } };
  api({ method, query: { on: "live" }, body: { id }, headers: { "user-agent": ua, "x-forwarded-for": ip } }, res);
});
const A = "a".repeat(24), B = "b".repeat(24), C = "c".repeat(24);
sql("drop schema public cascade; create schema public;");

assert.equal((await hi(A)).body.n, 1); assert.equal((await hi(A)).body.n, 1); assert.equal((await hi(B)).body.n, 2); assert.equal((await hi(A)).body.n, 2); ok("each device counts once, however often it checks in");
for (const [id, o] of [[C, { ua: "Googlebot/2.1" }], [C, { ua: "" }], ["", {}], ["x'; drop", {}], [{ a: 1 }, {}]]) assert.deepEqual((await hi(id, o)).body, {});
assert.equal((await hi(A, { method: "GET" })).status, 405); assert.equal((await hi(A)).body.n, 2); ok("bots and malformed ids don't count");
process.env.VERCEL_ENV = "preview"; assert.equal((await hi(C)).body.n, 3); delete process.env.VERCEL_ENV; assert.equal((await hi(A)).body.n, 2); ok("a test copy of the site shows the number without adding to it");
sql("update live set since = 5"); let j = (await hi(A)).body.joined; assert.equal(j, 5); await hi(A); assert.equal((await hi(B)).body.joined, 5); await hi(C); assert.ok((await hi(A)).body.joined > 5); sql(`delete from live where id = '${C}'`); assert.equal((await hi(A)).body.joined, 5); ok("a newcomer shows as one to everyone else, and checking in again doesn't");
sql(`update live set at = at - ${LIVE_MS + 1000}`); assert.equal((await hi(B)).body.n, 1); assert.equal(sql("select string_agg(id, ',') from live"), B); ok("a device that left stops counting and is deleted, and one that comes back counts again");
await hi(C, { ip: "10.9.9.9" }); assert.equal(sql("select count(*) from attempts where key like '%10.%'"), "0"); sql("update attempts set n = 1500 where key like 'live:%' and n = 1"); assert.equal((await hi(C, { ip: "10.9.9.9", ua: "Mozilla/5.0 another" })).status, 429); assert.equal((await hi(A)).status, 200); ok("one address can't check in without end");
sql("delete from schema_applied; drop table live"); const { ensureSchema } = await import("../lib/db.js?again"); await ensureSchema(); assert.equal((await hi(A)).body.n, 1); ok("an existing database is updated in place");
console.log("all live count checks passed");
