// The Tennessee Master Angler tracker against a real Postgres: the levels, the lengths, privacy, and a list that follows a sign-in.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/master.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
import { SPECIES, standing, percents } from "../lib/master.js";
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const keys = Object.keys(SPECIES), of = (...l) => l.map((species) => ({ species }));
assert.equal(keys.length, 27); assert.deepEqual([SPECIES.brook.min, SPECIES.brown.min, SPECIES.rainbow.min, SPECIES.blue_cat.min, SPECIES.gar.min], [10, 26, 24, 36, 45]);
for (const [l, level, left] of [[[], 0, 5], [Array(4).fill("brook"), 0, 1], [Array(5).fill("brook"), 1, 4], [keys.slice(0, 4), 0, 1], [[...keys.slice(0, 4), "brook"], 1, 1], [keys.slice(0, 5), 2, 5], [keys.slice(0, 9), 2, 1], [keys.slice(0, 10), 3, 5], [keys.slice(0, 15), 4, 5], [keys.slice(0, 19), 4, 1], [keys.slice(0, 20), 5, null], [keys, 5, null]]) {
  const s = standing(of(...l)); assert.equal(s.level, level, l.length + " fish"); assert.equal(s.next ? s.next.left : null, left, l.length + " next");
}
ok("27 species, and the five levels change over at 5 fish and 5, 10, 15 and 20 species");
for (const [fish, sp, program, caught] of [[0, 0, 0, 0], [1, 1, 4, 3], [5, 1, 24, 3], [5, 5, 40, 18], [12, 7, 48, 25], [10, 10, 60, 37], [19, 19, 96, 70], [20, 20, 100, 74], [27, 27, 100, 100]]) { const p = percents(fish, sp); assert.deepEqual([p.program, p.caught], [program, caught], fish + " fish, " + sp + " species"); }
ok("each patch is 20% with part credit for the next, and fish caught is out of 27");
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks;
const [api, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": "10.1.1.1", host: "test.example" } }, res);
});
const GET = (token) => call(api, { query: { on: "master" }, token }), POST = (body, token) => call(api, { method: "POST", query: { on: "master" }, body, token });
const sign = async (body, token) => (await call(auth, { method: "POST", body, token })).body, google = (sub, token) => sign({ type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) }, token);
spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"]);
let r = await call(page, { query: { kind: "master" } }); assert.equal(r.status, 200); assert.equal(r.body.match(/data-sp="/g).length, 27); assert.equal(r.body.match(/data-level="/g).length, 5); assert.match(r.body, /isn&#39;t part of TWRA|isn't part of TWRA/); ok("the page lists every species and level and says it isn't the state's");
assert.equal((await GET()).status, 401); const add = { op: "add", species: "brown", inches: "26", date: "2026-12-01", water: "Clinch River" }; assert.equal((await POST(add)).status, 401); ok("a list needs a sign-in");
const ann = await sign({ type: "guest", name: "Ann" });
for (const bad of [{ species: "" }, { species: "constructor" }, { inches: "25.75" }, { inches: "" }, { inches: "x" }, { inches: "500" }, { date: "2999-01-01" }, { date: "" }, { status: "won" }]) assert.equal((await POST({ ...add, ...bad }, ann.token)).status, 400, JSON.stringify(bad));
ok("short fish, unknown species and bad dates are refused");
r = await POST(add, ann.token); assert.equal(r.body.catches[0].by, "2027-03-01"); assert.equal(r.body.catches[0].inches, 26); const id = r.body.catches[0].id; ok("a fish at the minimum counts, and has 90 days to be mailed");
for (let i = 0; i < 4; i++) r = await POST({ ...add, species: "brook", inches: "10.1", status: "certified" }, ann.token);
assert.deepEqual([r.body.official.level, r.body.logged.level, r.body.official.fish], [0, 1, 4]); r = await POST({ op: "status", id, status: "certified" }, ann.token); assert.equal(r.body.official.level, 1); ok("the official level counts only certified fish");
const bo = await google("bo"); assert.equal((await GET(bo.token)).body.catches.length, 0); assert.equal((await POST({ op: "status", id, status: "caught" }, bo.token)).status, 404); await POST({ op: "remove", id }, bo.token); assert.equal((await GET(ann.token)).body.catches.length, 5); ok("nobody can see, change or delete someone else's list");
const ann2 = await google("ann", ann.token); assert.equal((await GET(ann2.token)).body.catches.length, 5); assert.equal((await GET((await google("ann")).token)).body.catches.length, 5);
const phone = await sign({ type: "guest", name: "Ann P" }); await POST({ ...add, species: "walleye", inches: "28" }, phone.token); const posted = await call(api, { method: "POST", body: { op: "thread", category: "rivers", title: "Clinch this week", body: "How is it fishing below the dam?" }, token: phone.token }); assert.equal(posted.status, 200, JSON.stringify(posted.body));
const back = await google("ann", phone.token); assert.equal((await call(api, { query: { op: "me" }, token: back.token })).body.own.threads.length, 1); r = await GET(back.token); assert.equal(r.body.catches.length, 6); assert.equal(r.body.user.google, true); ok("signing in with Google keeps the list, follows to a second device and brings that device's fish and forum posts along");
r = await POST({ op: "remove", id }, back.token); assert.equal(r.body.catches.length, 5); ok("a fish can be deleted");
const jpg = (await import("node:fs")).readFileSync(new URL("fixtures/tiny.jpg", import.meta.url)).toString("base64"), PIC = (pid, token) => call(api, { query: { on: "master", photo: pid }, token });
r = await POST({ ...add, photo: jpg }, back.token); const pic = r.body.catches.find((c) => c.photo).id; assert.equal(r.body.catches.filter((c) => c.photo).length, 1); assert.equal((await PIC(pic, back.token)).body[0], 0xff); assert.equal((await PIC(pic, bo.token)).status, 404); assert.equal((await PIC(pic)).status, 404);
const plain = r.body.catches.find((c) => !c.photo).id; assert.equal((await POST({ op: "photo", id: plain, photo: jpg }, bo.token)).status, 404); assert.equal((await POST({ op: "photo", id: plain, photo: "eA==" }, back.token)).status, 415); r = await POST({ op: "photo", id: plain, photo: jpg }, back.token); assert.equal(r.body.catches.filter((c) => c.photo).length, 2); ok("a photo can go on with the fish or later, and only its owner can open it");
const BOARD = async (token) => (await call(api, { query: { on: "master", board: "1" }, token })).body.rows;
await call(auth, { method: "POST", body: { type: "rename", name: "Ann Walker" }, token: back.token }); assert.equal((await GET(back.token)).body.board, true); assert.equal((await POST({ op: "board", on: false })).status, 401);
let b = await BOARD(); assert.equal(b.length, 1); assert.deepEqual(Object.keys(b[0]).sort(), ["caught", "name", "patches", "program", "species", "you"]); assert.deepEqual([b[0].name, b[0].you], ["Ann", false]); assert.equal((await BOARD(back.token))[0].you, true); ok("the leaderboard lists anyone with a fish, by first name and counts and nothing else");
for (const species of keys.slice(0, 6)) await POST({ ...add, species, inches: "60" }, bo.token); await call(auth, { method: "POST", body: { type: "rename", name: "bo@example.com" }, token: bo.token });
b = await BOARD(); assert.deepEqual(b.map((x) => x.name), ["Angler", "Ann"]); assert.ok(b[0].program > b[1].program); ok("the most progress goes first, and an email typed as a name isn't shown");
r = await POST({ op: "board", on: false }, back.token); assert.equal(r.body.board, false); assert.equal((await BOARD()).length, 1); await POST({ op: "board", on: true }, back.token); assert.equal((await BOARD()).length, 2); ok("anyone can come off and go back on");
const shy = await sign({ type: "guest", name: "Shy" }); await POST(add, shy.token); await POST({ op: "board", on: false }, shy.token); await google("ann", shy.token); assert.deepEqual((await BOARD()).map((x) => x.name), ["Angler"]); ok("coming off carries over to an older Google account");
const H = (species, token) => POST({ op: "hits", species }, token), hit = async () => (await GET(bo.token)).body.hits;
assert.equal((await H(["brook"])).status, 401); for (const bad of [undefined, "brook", ["constructor"], ["brook", 5], Array(61).fill("brook")]) assert.equal((await H(bad, bo.token)).status, 400, JSON.stringify(bad)); assert.deepEqual(await hit(), []);
r = await H(["walleye", "brown", "brown"], bo.token); assert.deepEqual(r.body.hits, ["brown", "walleye"]); assert.deepEqual((await GET(back.token)).body.hits, []); assert.deepEqual((await H(["gar"], bo.token)).body.hits, ["gar"]); assert.deepEqual((await H([], bo.token)).body.hits, []); ok("a hit list takes only the program's species, saves whole, and is each person's own");
const dev = await sign({ type: "guest", name: "Dev" }); await H(["musky"], dev.token); await google("bo", dev.token); assert.deepEqual(await hit(), ["musky"]); const dev2 = await sign({ type: "guest", name: "Dev" }); await H(["carp"], dev2.token); await google("bo", dev2.token); assert.deepEqual(await hit(), ["musky"]); ok("one picked before signing in comes along, and never replaces the account's own");
assert.ok(!JSON.stringify(await BOARD()).includes("usky")); assert.match((await call(page, { query: { kind: "master" } })).body, /id="hit-list"/); ok("the leaderboard doesn't carry it, and the page has a place for it");
console.log("all master checks passed");
