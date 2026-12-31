// The Three-State Trout Challenge against a real Postgres: what counts, who finished first, filling in blanks, the pages.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/challenge.test.mjs
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
process.env.ANTHROPIC_API_KEY = "test"; delete process.env.GOOGLE_CLIENT_ID;
const psql = (sql) => spawnSync("psql", [...conn, "-qtAc", sql], { encoding: "utf8" }).stdout.trim();
let says = "OK"; globalThis.fetch = async () => ({ ok: true, json: async () => ({ content: [{ type: "text", text: says }] }) });
let clock = Date.parse("2026-12-30T18:00:00Z"); Date.now = () => ++clock;
const go = (s) => { clock = Date.parse(s + "T18:00:00Z"); };
const [forum, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": "10.0." + (clock % 250) + ".1", host: "test.example" } }, res);
});
const P = (body, token) => call(forum, { method: "POST", query: { on: "board" }, body, token }), ME = async (token) => (await call(forum, { query: { on: "board", op: "challenge" }, token })).body;
const PAGE = (kind, x = {}) => call(page, { query: { kind, ...x } }), guest = async (name) => (await call(auth, { method: "POST", body: { type: "guest", name } })).body.token;
spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"]);
const { callTool } = await import("../lib/mcp.js");
const photo = readFileSync(new URL("../public/board/cork.jpg", import.meta.url)).toString("base64");
const pin = async (token, x) => { const r = await P({ op: "pin", photo, fish: "Rainbow trout", ...x }, token); assert.equal(r.status, 200, JSON.stringify(r.body)); return { ...r.body, id: r.body.url.split("/").pop() }; };
let n = 0; const ok = (s) => console.log("ok", ++n, s);

let r = await PAGE("challenge"); assert.equal(r.status, 200); assert.ok(r.body.includes("Starts January 1") && !r.body.includes("data-pin-open=")); ok("before the year starts the page says so and takes no photos");
const ann = await guest("Ann Lee"), bo = await guest("Bo"), cy = await guest("Cy");
assert.equal((await pin(ann, { state: "TN", date: "2026-12-29", name: "Ann Lee" })).challenge, ""); assert.deepEqual((await ME(ann)).have, {}); ok("last year's fish don't count");

go("2027-01-05");
r = await PAGE("challenge"); assert.ok(r.body.includes('data-pin-open="NC"') && r.body.includes("Nobody has finished yet") && !r.body.includes("Everyone so far"));
for (const x of [{ fish: "Smallmouth bass", state: "TN" }, { fish: "Speckled trout", state: "GA" }, { fish: "Brown trout" }, { fish: "", state: "TN" }]) assert.equal((await pin(bo, { date: "2027-01-02", ...x })).challenge, "", JSON.stringify(x));
assert.equal((await pin(bo, { state: "TN" })).challenge, ""); assert.deepEqual((await ME(bo)).have, {}); ok("a bass, a seatrout, or a photo with no state, day or fish doesn't count");
assert.equal((await pin(ann, { river: "caney fork river", date: "2027-01-03", name: "Ann Lee" })).challenge, "TN"); assert.equal(psql("select state from board_pins where river = 'caney fork river'"), "TN"); ok("a known river fills in its own state");
assert.equal((await pin(ann, { state: "XX", river: "Somewhere", date: "2027-01-03" })).challenge, "");
says = "HOLD"; const held = await pin(ann, { state: "NC", date: "2027-01-04", fish: "brook trout" }); says = "OK";
assert.equal(held.challenge, ""); let me = await ME(ann); assert.deepEqual([Object.keys(me.have), me.waiting, me.done], [["TN"], ["NC"], null]); ok("a photo waiting to be looked at doesn't count yet, and its owner is told");

go("2027-02-01"); const cyLast = []; for (const s of ["TN", "NC", "GA"]) cyLast.push(await pin(cy, { state: s, date: "2027-01-20", name: "" }));
me = await ME(cy); assert.equal(me.done.no, 1); assert.equal(me.done.id, cyLast[2].id); assert.ok(me.badge.includes("first to finish"));
go("2027-02-03"); await pin(ann, { state: "NC", date: "2027-02-02", name: "Ann Lee" }); const last = await pin(ann, { state: "GA", date: "2027-01-02", name: "Ann Lee" }); assert.equal(last.challenge, "GA"); assert.deepEqual(last.added, { state: "GA", step: "3", finish: "later" }); assert.deepEqual(cyLast.map((x) => [x.added.step, x.added.finish]), [["1", ""], ["2", ""], ["3", "first"]]); assert.equal((await pin(ann, { state: "GA", date: "2027-01-02", name: "Ann Lee" })).added, null);
me = await ME(ann); assert.equal(me.done.no, 2); assert.equal(me.done.on, "February 3, 2027"); assert.ok(!me.badge.includes("first to finish")); ok("first is by when the third photo went up, not by the day written on the fish");
r = await PAGE("challenge"); assert.ok(/class="nm">Angler</.test(r.body) && r.body.includes(">Ann</a>") && !r.body.includes("Ann Lee") && !/undefined|NaN|Invalid/.test(r.body)); ok("the page shows first names only, and no name for someone who left it off their photos");
r = await PAGE("challengebadge", { id: last.id }); assert.equal(r.status, 200); assert.ok(r.body.includes("Ann caught trout in all three states") && r.body.includes("challenge/share-2027.png") && /noindex/.test(r.body));
r = await PAGE("challengebadge", { id: cyLast[2].id }); assert.ok(r.body.includes("share-2027-first.png")); assert.equal((await PAGE("challengebadge", { id: cyLast[0].id })).status, 404); ok("each finisher has a badge page, and nobody else does");

const di = await guest("Di"); go("2027-01-10"); await pin(di, { state: "TN", date: "2027-01-09", name: "Di" }); await pin(di, { state: "NC", date: "2027-01-09", name: "Di" }); const blank = await pin(di, { fish: "", name: "Di" });
go("2027-02-10"); me = await ME(di); assert.deepEqual(me.fill.map((x) => [x.id, x.need]), [[blank.id, ["fish", "state", "date"]]]);
const fill = (x, t = di) => P({ op: "fill", id: blank.id, fish: "Brown trout", state: "GA", date: "2027-01-08", ...x }, t);
for (const bad of [{ fish: "" }, { fish: "Carp" }, { fish: "Trout at www.spam.com" }, { state: "" }, { date: "" }, { date: "2026-12-30" }, { date: "2027-06-01" }]) assert.equal((await fill(bad)).status, 400, JSON.stringify(bad)); assert.equal((await fill({}, ann)).status, 404);
r = await fill({}); assert.equal(r.status, 200); assert.equal(r.body.done.no, 3); assert.deepEqual(r.body.added, { state: "GA", step: "3", finish: "later" }); assert.equal((await ME(cy)).done.no, 1); ok("a blank can be filled in later, but only by its owner, and it counts from then, so it can't take first place");
await fill({ state: "TN" }); assert.equal(psql(`select state from board_pins where id = '${blank.id}'`), "GA"); ok("what a photo already says can't be changed");
let tries = 0; while ((await fill({}, bo)).status !== 429) assert.ok(++tries < 60); assert.ok(tries >= 30); ok("filling in has a daily limit");
await P({ op: "remove", id: cyLast[0].id }, cy); assert.equal((await ME(ann)).done.no, 1); assert.equal((await ME(cy)).done, null); ok("taking a photo down takes its state off");
assert.deepEqual((await ME()).have, {});
assert.ok((await PAGE("board")).body.includes("ts-strip") && (await PAGE("sitemap")).body.includes("/three-state-trout<") && (await PAGE("llms")).body.includes("/three-state-trout)")); const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec((await PAGE("challenge")).body)[1])["@graph"], evt = ld.find((g) => g["@type"] === "Event");
assert.deepEqual([evt.startDate, evt.endDate, evt.location.length], ["2027-01-01", "2027-12-31", 3]); assert.ok((await PAGE("feed")).body.includes("Three-State Trout Challenge 2027 is open"));
const tool = await callTool("three_state_challenge", {}, { base: "https://t.example" }); assert.equal(tool.finished, 2); assert.equal(tool.first_place_open, false); assert.equal(tool.page, "https://t.example/three-state-trout?utm_source=mcp&utm_medium=assistant"); assert.ok(!/Ann|"Di"/.test(JSON.stringify(tool)));
ok("the Fly Board, the sitemap, llms.txt, the feed, the page's data and the MCP tool all have it, and the tool names nobody");
go("2028-01-03"); r = await PAGE("challenge"); assert.ok(r.body.includes("challenge is over") && !r.body.includes("data-pin-open=") && r.body.includes(">Ann</a>")); assert.ok(!(await PAGE("board")).body.includes("ts-strip")); ok("after the year the results stay and the pointers go");
for (const f of ["badge-2027.svg", "share-2027.png", "share-2027-first.png"]) assert.ok(existsSync(new URL("../public/challenge/" + f, import.meta.url)), f);
console.log("all challenge checks passed");
