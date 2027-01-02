// The Trout Map's chat with a stand-in for Claude: what is sent, what may come back, its limits, and adding what was ticked.
import { spawnSync } from "node:child_process";
import http from "node:http";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run this."); process.exit(0); }
usePsql(conn);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", s], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
sql("drop schema public cascade; create schema public;");
let n = 0; const ok = (s) => console.log("ok", ++n, s);
let sent = null, calls = 0, reply = {}, stop = "end_turn", status = 200;
const model = http.createServer(async (req, res) => { let raw = ""; for await (const c of req) raw += c; sent = JSON.parse(raw); calls++; res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify({ stop_reason: stop, content: [{ type: "thinking", thinking: "" }, { type: "text", text: typeof reply === "string" ? reply : JSON.stringify(reply) }] })); });
await new Promise((r) => model.listen(0, r));
Object.assign(process.env, { ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://localhost:${model.address().port}` });
const [api, auth] = (await Promise.all(["forum", "auth"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const call = (h, body, token, ip = "10.1.1.1") => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); } };
  h({ method: "POST", query: { on: "trout" }, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": ip, host: "test.example" } }, res);
});
const fish = (o) => ({ species: "yellowstone-cutthroat", others: [], water: "Lamar River, Wyoming", sure: true, native: true, why: "Native here.", date: "", lat: 44.9, lon: -110.2, ...o });

reply = { reply: "Which river?", fish: [fish({ others: ["westslope-cutthroat", "nonsense", "yellowstone-cutthroat"] }), fish(), fish({ species: "made-up" }), fish({ species: "brown-trout", water: "x".repeat(300), why: "y".repeat(400), date: "last June", lat: 999 })] };
let r = await call(api, { op: "tell", text: "cutthroat on the Lamar" });
assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.fish.length, 2);
assert.deepEqual(r.body.fish[0].others, ["westslope-cutthroat"]); assert.deepEqual(r.body.fish[0].at, [44.9, -110.2]);
assert.ok(r.body.fish[1].water.length <= 80 && r.body.fish[1].why.length <= 200 && r.body.fish[1].date === "" && r.body.fish[1].at === null);
assert.equal(sql("select count(*) from catches"), "0"); ok("anyone can ask, only fish on the checklist come back, trimmed and without repeats, and nothing is saved");
assert.ok(sent.system[0].text.includes("yellowstone-cutthroat | Yellowstone cutthroat") && sent.system[0].cache_control && !sent.system[0].text.includes("Lamar\"")); assert.equal(sent.messages.at(-1).content, "cutthroat on the Lamar");
await call(api, { op: "tell", text: "the Madison, sorry", history: [{ q: "cutthroat", a: "{}" }, { q: "", a: "x" }, 7] });
assert.deepEqual(sent.messages.map((m) => m.role), ["user", "assistant", "user"]); ok("a follow-up carries what was said before it");

const before = calls; assert.equal((await call(api, { op: "tell", text: " " })).status, 400); assert.equal(calls, before);
for (const [s, st, rep] of [[200, "max_tokens", reply], [200, "refusal", ""], [200, "end_turn", "not json"]]) { status = s; stop = st; reply = rep; assert.equal((await call(api, { op: "tell", text: "browns" }, "", "10.2.2.2")).status, 502); }
status = 529; stop = "end_turn"; assert.equal((await call(api, { op: "tell", text: "browns" }, "", "10.2.2.2")).status, 503); status = 200; reply = { reply: "", fish: [] };
r = await call(api, { op: "tell", text: "hello there" }, "", "10.2.2.2"); assert.ok(r.body.reply && !r.body.fish.length); ok("an answer cut short, refused or garbled is an error, never a list");
let last; for (let i = 0; i < 9; i++) last = await call(api, { op: "tell", text: "browns" }, "", "10.3.3.3"); assert.equal(last.status, 429); ok("a device gets eight a day without signing in");
const key = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY; assert.equal((await call(api, { op: "tell", text: "browns" }, "", "10.4.4.4")).status, 503); process.env.ANTHROPIC_API_KEY = key;

const { token } = (await call(auth, { type: "guest", name: "Ann" })).body;
assert.equal((await call(api, { op: "addmany", fish: [{ species: "brown-trout" }] })).status, 401);
r = await call(api, { op: "addmany", fish: [{ species: "brown-trout", water: "South Holston", date: "2024-05-01" }, { species: "yellowstone-cutthroat", water: "Lamar" }] }, token);
assert.deepEqual(r.body.catches.map((c) => [c.speciesId, c.water, c.caughtOn]), [["brown-trout", "South Holston", "2024-05-01"], ["yellowstone-cutthroat", "Lamar", ""]]);
for (const bad of [[], [{ species: "made-up" }], [{ species: "brown-trout" }, { species: "brook-trout", date: "2999-01-01" }], Array(25).fill({ species: "brown-trout" }), [null], "x"]) assert.equal((await call(api, { op: "addmany", fish: bad }, token)).status, 400);
assert.equal(sql("select count(*) from catches"), "2"); ok("the ticked fish are added together by someone signed in, and one bad one adds none");
console.log("trout-chat: ok"); process.exit(0);
