// The trout life list against a real Postgres: it needs no club, a tap is enough to log, photos stay private, old lists move over.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/trout.test.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const src = readFileSync(new URL("../src/club.html", import.meta.url), "utf8");
assert.ok(!/act\("catch\./.test(src) && src.includes('data-act="tm-log"')); assert.match(src, /id="toast"[^>]*popover="manual"/); ok("logging doesn't go through a club, and messages show above an open sheet");
assert.match(src, /id="lg-photo"[^>]*data-act="tm-photo"/); assert.match(src, /closest\("#lg-list"\)\) await quickLog/); assert.equal(src.split("TM.edit = out.id").length, 1); ok("the photo and the species are on one screen, the species saves it, and the details form stays closed");
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(0); }
usePsql(conn);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", s], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
sql("drop schema public cascade; create schema public;");
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks;
// A database from before the move: a list kept under a club membership.
sql(`create table clubs (id text primary key); create table members (id text primary key, club_id text, user_id text);
  create table users (id text primary key, google_sub text unique, email text not null default '', name text not null default '', picture text not null default '', at double precision not null, seen double precision not null default 0);
  create table catches (id text primary key, member_id text not null references members(id) on delete cascade, club_id text not null, species_id text not null, caught_on text not null default '', water text not null default '', note text not null default '', at double precision not null);
  insert into users (id, name, at) values ('u1','Old',1); insert into members values ('m1','c1','u1'),('m2','c1',null);
  insert into catches values ('k1','m1','c1','brown-trout','2020-05-01','Clinch','',1),('k2','m2','c1','brook-trout','','','',1);`);
const { SCHEMA_CATCHES } = await import("../lib/db.js");
for (const s of SCHEMA_CATCHES) sql(s);
sql("delete from members where id = 'm1'");
assert.equal(sql("select user_id || '/' || coalesce(member_id, '-') from catches where id = 'k1'"), "u1/-"); assert.equal(sql("select member_id from catches where id = 'k2'"), "m2");
for (const s of SCHEMA_CATCHES) sql(s);
ok("an older list moves from the club membership to the person, survives leaving the club, and the move can run twice");
sql("drop schema public cascade; create schema public;");
const [api, auth] = (await Promise.all(["forum", "auth"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": "10.1.1.1", host: "test.example" } }, res);
});
const GET = (token, query = {}) => call(api, { query: { on: "trout", ...query }, token }), POST = (body, token) => call(api, { method: "POST", query: { on: "trout" }, body, token });
const sign = async (body, token) => (await call(auth, { method: "POST", body, token })).body, google = (sub, token) => sign({ type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) }, token);
assert.deepEqual((await GET()).body.catches, []); assert.equal((await POST({ op: "add", species: "brook-trout" })).status, 401);
const ann = await google("ann"), bo = await google("bo");
let r = await POST({ op: "add", species: "brook-trout" }, ann.token); assert.equal(r.status, 200); const id = r.body.id;
assert.deepEqual([r.body.catches.length, r.body.catches[0].speciesId, r.body.catches[0].caughtOn, r.body.catches[0].photo], [1, "brook-trout", "", false]); ok("the species is all it takes, with no club");
for (const bad of [{ species: "" }, { species: "a b" }, { date: "2999-01-01" }, { date: "x" }, { photo: "bm90IGEganBlZw==" }]) assert.ok((await POST({ op: "add", species: "brook-trout", ...bad }, ann.token)).status >= 400);
r = await POST({ op: "edit", id, date: "2026-12-01", water: "Tellico", note: "Zebra midge" }, ann.token); assert.deepEqual([r.body.catches[0].caughtOn, r.body.catches[0].water], ["2026-12-01", "Tellico"]);
for (const b of [{ op: "edit", id }, { op: "hero", species: "brook-trout", id }]) assert.equal((await POST(b, bo.token)).status, 404); ok("details can be added later, and only by the owner");
const jpg = readFileSync(new URL("fixtures/tiny.jpg", import.meta.url)).toString("base64");
r = await POST({ op: "photo", id, photo: jpg }, ann.token); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(r.body.catches[0].photo && r.body.catches[0].hero > 0); assert.ok(!JSON.stringify(r.body).includes(jpg.slice(0, 60)));
assert.equal((await GET(ann.token, { photo: id })).body[0], 0xff); assert.equal((await GET(bo.token, { photo: id })).status, 404); assert.equal((await GET(undefined, { photo: id })).status, 404); ok("a photo goes on top of the card, and nobody else can open it");
r = await POST({ op: "hero", species: "brook-trout", id: "" }, ann.token); assert.ok(r.body.catches[0].hero === 0 && r.body.catches[0].photo); r = await POST({ op: "hero", species: "brook-trout", id }, ann.token); assert.ok(r.body.catches[0].hero > 0); ok("the top photo swaps between yours and the example");
{ const sharp = (await import("sharp")).default, two = (await sharp({ create: { width: 900, height: 600, channels: 3, background: "#456" } }).jpeg().toBuffer()).toString("base64");
  const was = (await GET(ann.token, { photo: id })).body; assert.equal((await POST({ op: "photo", id, photo: two }, bo.token)).status, 404); assert.ok((await GET(ann.token, { photo: id })).body.equals(was));
  r = await POST({ op: "photo", id, photo: two }, ann.token); assert.equal(r.status, 200); const now = (await GET(ann.token, { photo: id })).body; assert.ok(!now.equals(was));
  assert.equal((await sharp((await GET(ann.token, { photo: id, w: "400" })).body).metadata()).width, 400); assert.equal((await GET(bo.token, { photo: id, w: "400" })).status, 404); ok("the owner, and nobody else, can change a photo, and lists get a small copy"); }
const guest = await sign({ type: "guest", name: "Ann" }); await POST({ op: "add", species: "brown-trout", photo: jpg }, guest.token);
const back = await google("ann", guest.token); assert.equal((await GET(back.token)).body.catches.length, 2); ok("fish logged before signing in come along to the Google account");
assert.equal((await POST({ op: "remove", id }, bo.token)).body.catches.length, 0); assert.equal((await GET(back.token)).body.catches.length, 2); assert.equal((await POST({ op: "remove", id }, back.token)).body.catches.length, 1); ok("only the owner can delete a fish");
const { SPECIES, COUNTED } = await import("../lib/trout-ids.js"), win = {}; new Function("window", readFileSync(new URL("../src/trout-species.js", import.meta.url), "utf8"))(win);
assert.deepEqual([...SPECIES], win.TROUT_SPECIES.map((r) => r[0])); assert.deepEqual([...COUNTED], win.TROUT_SPECIES.filter((r) => !r[8]).map((r) => r[0])); ok("the server counts the same species as the checklist");
const BOARD = async (token) => (await GET(token, { board: "1" })).body, form = win.TROUT_SPECIES.find((r) => r[8] === "f")[0];
sql("delete from catches"); assert.deepEqual((await BOARD()).rows, []); assert.equal((await GET(back.token)).body.board, true); assert.equal((await POST({ op: "board", on: false })).status, 401);
await call(auth, { method: "POST", body: { type: "rename", name: "Ann Walker" }, token: back.token }); await call(auth, { method: "POST", body: { type: "rename", name: "bo@example.com" }, token: bo.token });
for (const s of ["brook-trout", "brook-trout", "brown-trout", form, "not-a-trout"]) await POST({ op: "add", species: s }, back.token);
await POST({ op: "add", species: form }, bo.token); let b = await BOARD(back.token);
assert.deepEqual(b, { of: COUNTED.size, rows: [{ name: "Ann", caught: 2, you: true }, { name: "Angler", caught: 0, you: false }] }); assert.equal((await BOARD()).rows[0].you, false); ok("the leaderboard lists everyone with a fish by first name and count, most first, and nothing else");
r = await POST({ op: "board", on: false }, back.token); assert.equal(r.body.board, false); assert.equal((await GET(back.token)).body.board, false); assert.equal((await BOARD()).rows.length, 1);
await POST({ op: "board", on: true }, back.token); assert.equal((await BOARD()).rows.length, 2); ok("anyone can come off and go back on");
const shy = await sign({ type: "guest", name: "Shy" }); await POST({ op: "add", species: "brown-trout" }, shy.token); await POST({ op: "board", on: false }, shy.token); await google("ann", shy.token); assert.deepEqual((await BOARD()).rows.map((x) => x.name), ["Angler"]); ok("coming off carries over to an older Google account");
console.log("trout: ok"); process.exit(0);
