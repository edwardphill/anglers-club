// A database connection that goes silent (frozen function, closed pooler socket) must not hang a request.
// Uses a fake driver whose connections can be told to freeze; no database needed.
// Usage: node tests/db-stall.test.mjs
import assert from "node:assert/strict";

globalThis.__nacQueryMs = 150;
process.env.POSTGRES_URL = "postgres://x@localhost/x";
const { q, ensureSchema, resetConnection, LANES } = await import("../lib/db.js");

// Each new connection takes the next mode in `plan` ("ok" once the plan runs out).
let plan = [], conns = [], executed = [];
globalThis.__nacSqlFactory = () => {
  const c = { id: conns.length, mode: plan[conns.length] || "ok", ended: false };
  conns.push(c);
  return {
    unsafe(text) {
      executed.push([c.id, text]);
      if (c.mode === "slow") return new Promise((ok, no) => { setTimeout(() => (c.ended ? no(Object.assign(new Error("ended"), { code: "CONNECTION_DESTROYED" })) : ok([{ conn: c.id }])), 80); });
      if (c.mode === "freeze") return new Promise(() => {});
      if (c.mode === "closed") return Promise.reject(Object.assign(new Error("closed"), { code: "CONNECTION_CLOSED" }));
      if (c.mode === "bad") return Promise.reject(Object.assign(new Error("syntax error"), { code: "42601" }));
      return Promise.resolve([{ conn: c.id }]);
    },
    end() { c.ended = true; return Promise.resolve(); },
  };
};
const start = (...modes) => { resetConnection(); plan = modes; conns = []; executed = []; };

// 1. A read on a frozen connection is cut off; the connection is closed; the read succeeds on a new one.
start("freeze", "ok");
let t = Date.now();
assert.deepEqual(await q("select 1"), [{ conn: 1 }]);
assert.ok(Date.now() - t < 1000, "read finished quickly");
assert.equal(conns.length, 2, "a fresh connection was made");
assert.ok(conns[0].ended, "the stalled connection was closed");

// 2. The next statement keeps using the new connection (no churn).
assert.deepEqual(await q("select 2"), [{ conn: 1 }]);
assert.equal(conns.length, 2);

// 3. A write that stalls is not repeated: the caller gets a clean 503.
start("ok", "ok");
await q("select 1");
conns[0].mode = "freeze"; // the live connection goes silent between requests
await assert.rejects(q("insert into t values (1)"), (e) => e.status === 503 && /slow to answer/.test(e.message));
assert.equal(executed.filter(([, s]) => s.startsWith("insert")).length, 1, "the write ran once");
assert.deepEqual(await q("select 3"), [{ conn: 1 }], "and the next statement gets a fresh connection");

// 4. A connection the server already closed: reads retry on a fresh connection.
start("closed", "ok");
assert.deepEqual(await q("select 1"), [{ conn: 1 }]);

// 5. A bad statement is the caller's error: no retry, connection kept.
start("bad", "ok");
await assert.rejects(q("select nope"), (e) => e.code === "42601");
assert.equal(conns.length, 1);
assert.equal(conns[0].ended, false);

// 6. Both tries stalled: a 503, not a hang.
start("freeze", "freeze");
t = Date.now();
await assert.rejects(q("select 1"), (e) => e.status === 503);
assert.ok(Date.now() - t < 1500);

// 7. ensureSchema is not left pending forever by a stalled connection.
start("freeze", "freeze", "ok");
await assert.rejects(ensureSchema(), (e) => e.status === 503);
await ensureSchema();

// 8. Two requests share the frozen connection (the admin page asks for its numbers while the page says hello). The second
// one to give up must not close the fresh connection the first is already using, so both reads succeed.
start("freeze", "slow", "ok");
const first = q("select 1");
await new Promise((r) => setTimeout(r, 40));
const second = q("select 2");
assert.deepEqual(await Promise.all([first, second]), [[{ conn: 1 }], [{ conn: 1 }]]);
assert.equal(conns.length, 2, "one fresh connection, shared");
assert.equal(conns[1].ended, false);

// 9. A connection left alone longer than it is kept open isn't trusted: the next statement, a write too, gets a new one.
globalThis.__nacIdleMs = 50;
start("ok", "ok");
await q("select 1");
assert.deepEqual(await q("insert into t values (1)"), [{ conn: 0 }], "still in use: kept");
conns[0].mode = "freeze";
await new Promise((r) => setTimeout(r, 70));
t = Date.now();
assert.deepEqual(await q("insert into t values (2)"), [{ conn: 1 }]);
assert.ok(Date.now() - t < 100, "without waiting for the old one to stall");
assert.ok(conns[0].ended);
// But never while something is still running on it.
start("slow", "ok");
globalThis.__nacIdleMs = 20;
const slow = q("select 1");
await new Promise((r) => setTimeout(r, 40));
assert.deepEqual(await q("select 2"), [{ conn: 0 }]);
assert.deepEqual(await slow, [{ conn: 0 }]);

// 10. Never more statements in flight than there are connections, or the pooler goes silent (the home page took 4
// seconds). The rest wait, in order, and a failed one gives its place up too.
globalThis.__nacIdleMs = 20000;
let inFlight = 0, most = 0;
resetConnection();
globalThis.__nacSqlFactory = () => ({
  async unsafe(text) {
    most = Math.max(most, ++inFlight);
    await new Promise((r) => setTimeout(r, 10));
    inFlight--;
    if (text === "select bad") throw Object.assign(new Error("syntax error"), { code: "42601" });
    return [{ text }];
  },
  end() { return Promise.resolve(); },
});
const many = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => q(i % 4 ? `select ${i}` : "select bad")));
assert.equal(most, LANES);
many.forEach((r, i) => (i % 4 ? assert.deepEqual(r.value, [{ text: `select ${i}` }]) : assert.equal(r.reason.code, "42601")));
assert.deepEqual(await q("select 99"), [{ text: "select 99" }]);

console.log("db stall handling: ok");
