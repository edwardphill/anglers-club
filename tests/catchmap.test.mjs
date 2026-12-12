// The Catch Map: USGS NHD rivers through /api/nhd (with the USGS service stood in for), and catches through
// /api/catchmap: private to their owner, photos stripped and private, a trout checked off on the Trout Map once.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/catchmap.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";

const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"], { encoding: "utf8" });
process.env.NHD_LAYER_URL = "https://nhd.test/MapServer/4";
process.env.ANTHROPIC_API_KEY = "test-key";
process.env.ANTHROPIC_BASE_URL = "https://claude.test";

// ---- the USGS service and Claude, stood in for ----
let nhdCalls = [], nhdDown = false;
const feat = (comid, name, lp, order, hs, paths) => ({ attributes: { COMID: comid, GNIS_NAME: name, LevelPathI: lp, StreamOrde: order, Hydroseq: hs }, geometry: { paths } });
// Caney Fork below Center Hill, three reaches of one river (lp 500), digitized downstream, listed out of order;
// plus an unnamed ditch right beside the test point.
const CANEY = [
  feat(3, "Caney Fork", 500, 6, 100, [[[-85.90, 36.12], [-85.95, 36.14]]]),
  feat(1, "Caney Fork", 500, 6, 300, [[[-85.80, 36.08], [-85.85, 36.10]]]),
  feat(2, "Caney Fork", 500, 6, 200, [[[-85.90, 36.12], [-85.85, 36.10]]]),   // digitized backwards
];
const DITCH = feat(9, null, 900, 1, 50, [[[-85.8252, 36.0909], [-85.8248, 36.0911]]]);
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url));
  if (u.host === "nhd.test") {
    nhdCalls.push(Object.fromEntries(u.searchParams));
    if (nhdDown) return new Response("down", { status: 503 });
    const where = u.searchParams.get("where") || "";
    let features = [];
    if (u.searchParams.get("geometryType") === "esriGeometryPoint") features = [DITCH, ...CANEY];
    else if (/LevelPathI = 500/.test(where)) features = CANEY;
    else features = [CANEY[0]];
    return Response.json({ features, exceededTransferLimit: false });
  }
  if (u.host === "claude.test") {
    const body = JSON.parse(opts.body);
    assert.equal(body.messages[0].content[0].type, "image");
    return Response.json({ content: [{ type: "text", text: '{"species":"Brown trout","confidence":"high","why":"Red and black spots, buttery flanks"}' }] });
  }
  return realFetch(url, opts);
};

const handlers = {
  auth: (await import("../api/auth.js")).default,
  clubs: (await import("../api/clubs.js")).default,
  action: (await import("../api/action.js")).default,
  state: (await import("../api/state.js")).default,
  nhd: (await import("../api/nhd.js")).default,
  catchmap: (await import("../api/catchmap.js")).default,
};
function call(name, { method = "GET", query = {}, body, token, ip = "10.0.0.9" } = {}) {
  return new Promise((resolve) => {
    const headers = {};
    const res = {
      statusCode: 200,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      status(c) { this.statusCode = c; return this; },
      json(o) { resolve({ status: this.statusCode, body: o, headers }); },
      end(b) { resolve({ status: this.statusCode, raw: b, headers }); },
    };
    handlers[name]({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": ip } }, res);
  });
}
const guest = async (name) => { const r = await call("auth", { method: "POST", body: { type: "guest", name } }); assert.equal(r.status, 200); return r.body; };
let n = 0; const ok = (l) => { n++; console.log("ok", n, l); };
const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCnRRRXyZ9qf//Z";

// ---- rivers ----
let r = await call("nhd", { query: { band: "0" } });
assert.equal(r.status, 200, JSON.stringify(r.body));
assert.equal(r.body.f.length, 1); assert.deepEqual(r.body.f[0].slice(0, 5), [3, "Caney Fork", 500, 6, 100]);
assert.ok(/USGS/.test(r.body.credit) && /s-maxage/.test(r.headers["cache-control"]));
assert.ok(/StreamOrde >= 5/.test(nhdCalls[0].where) && nhdCalls[0].outSR === "4326");
const before = nhdCalls.length;
r = await call("nhd", { query: { band: "0" } }); assert.equal(r.status, 200); assert.equal(nhdCalls.length, before, "served from the cache");
ok("band 0 is the state's big rivers from NHD, compacted, credited and cached");

r = await call("nhd", { query: { band: "2", cx: "-85.875", cy: "36.125" } }); assert.equal(r.status, 200);
assert.equal(nhdCalls.at(-1).geometry, "-85.875,36.125,-85.75,36.25");
r = await call("nhd", { query: { band: "2", cx: "-85.8", cy: "36.1" } }); assert.equal(r.status, 400);
r = await call("nhd", { query: { band: "1", cx: "-70", cy: "36" } }); assert.equal(r.status, 400);
r = await call("nhd", { query: { band: "7" } }); assert.equal(r.status, 400);
ok("cells must sit on the band's grid and inside Tennessee");

r = await call("nhd", { query: { path: "500" } }); assert.equal(r.status, 200);
assert.equal(r.body.name, "Caney Fork");
assert.deepEqual(r.body.line, [[-85.80, 36.08], [-85.85, 36.10], [-85.90, 36.12], [-85.95, 36.14]]);
r = await call("nhd", { query: { path: "abc" } }); assert.equal(r.status, 400);
ok("a whole river comes back as one line, upstream to downstream, reaches turned the right way");

r = await call("nhd", { query: { near: "36.0905,-85.8250" } }); assert.equal(r.status, 200);
assert.equal(r.body.river.name, "Caney Fork", "a named river beats the ditch beside it"); assert.equal(r.body.river.lp, 500);
assert.ok(r.body.river.dist > 20 && r.body.river.dist < 100, String(r.body.river.dist));
r = await call("nhd", { query: { near: "51,-85" } }); assert.equal(r.status, 400);
nhdDown = true;
r = await call("nhd", { query: { near: "36.0905,-85.8250" } }); assert.equal(r.status, 502); assert.ok(/USGS/.test(r.body.error));
r = await call("nhd", { query: { path: "500" } }); assert.equal(r.status, 200, "cached rivers still load while USGS is down");
nhdDown = false;
ok("the river at a point prefers a named river; a USGS outage is a clear error, and cached rivers keep working");

// ---- catches ----
r = await call("catchmap"); assert.equal(r.status, 200); assert.equal(r.body.me, null); assert.deepEqual(r.body.catches, []); assert.equal(r.body.identify, true);
r = await call("catchmap", { method: "POST", body: { type: "add", data: { lat: 36.1, lon: -85.8, species: "Musky" } } }); assert.equal(r.status, 401);
ok("no name, no catches; saving needs a name");

const ed = await guest("Edward"), kyle = await guest("Kyle");
const c1 = await call("clubs", { method: "POST", token: ed.token, body: { name: "Nashville Anglers Club", city: "Nashville", state: "TN", kinds: "both", waters: [], tz: "America/Chicago", lat: 36.16, lon: -86.78, region: "south" } });
assert.equal(c1.status, 200, JSON.stringify(c1.body));
const clubId = c1.body.id || c1.body.club?.id;
assert.ok(clubId);

const river = { comid: 1, lp: 500, name: "Caney Fork", order: 6, dist: 40 };
r = await call("catchmap", { method: "POST", token: ed.token, body: { type: "add", data: { lat: 36.0905, lon: -85.825, troutId: "brown-trout", caughtOn: "2026-10-18", length: "17", fly: "#18 sowbug", river, photo: JPEG } } });
assert.equal(r.status, 200, JSON.stringify(r.body));
assert.equal(r.body.catch.river, "Caney Fork"); assert.equal(r.body.catch.lp, 500); assert.equal(r.body.catch.length, 17); assert.ok(r.body.catch.photo);
assert.deepEqual(r.body.trout, { id: "brown-trout", added: ["Nashville Anglers Club"], already: false, noClub: false });
const first = r.body.catch;
let s = await call("state", { query: { club: clubId }, token: ed.token });
assert.ok(s.body.catches.some((c) => c.speciesId === "brown-trout" && c.water === "Caney Fork" && c.caughtOn === "2026-10-18"));
ok("a trout catch is saved on its river and checked off on the Trout Map in the person's club");

r = await call("catchmap", { method: "POST", token: ed.token, body: { type: "add", data: { lat: 36.0905, lon: -85.825, troutId: "brown-trout", river } } });
assert.equal(r.body.trout.already, true); assert.deepEqual(r.body.trout.added, []);
s = await call("state", { query: { club: clubId }, token: ed.token });
assert.equal(s.body.catches.filter((c) => c.speciesId === "brown-trout").length, 1, "not added twice");
r = await call("catchmap", { method: "POST", token: kyle.token, body: { type: "add", data: { lat: 36.0905, lon: -85.825, troutId: "coastal-rainbow", river } } });
assert.equal(r.body.trout.noClub, true);
ok("a species already on the list isn't added again; with no club the catch still saves and says so");

r = await call("catchmap", { method: "POST", token: ed.token, body: { type: "add", data: { lat: 36.0905, lon: -85.825, species: "Smallmouth bass" } } });
assert.equal(r.status, 200); assert.equal(r.body.catch.river, "Caney Fork", "matched on the server when the browser sent no river"); assert.equal(r.body.trout, null);
r = await call("catchmap", { method: "POST", token: ed.token, body: { type: "add", data: { lat: 36.0905, lon: -85.825, species: "Smallmouth bass", offRiver: true } } });
assert.equal(r.body.catch.river, ""); assert.equal(r.body.catch.lp, null);
for (const bad of [{ lat: 60, lon: -85, species: "Musky" }, { lat: 36, lon: -85, species: "Shark" }, { lat: 36, lon: -85, troutId: "Bad Id!" }, { lat: 36, lon: -85, species: "Musky", caughtOn: "2099-01-01" }, { lat: 36, lon: -85, species: "Musky", photo: "not-a-jpeg!" }]) {
  r = await call("catchmap", { method: "POST", token: ed.token, body: { type: "add", data: bad } });
  assert.ok(r.status >= 400 && r.status < 500, JSON.stringify(bad));
}
ok("other fish, off-river points and bad input");

r = await call("catchmap", { token: ed.token });
assert.equal(r.body.me.name, "Edward"); assert.equal(r.body.catches.length, 4); assert.ok(r.body.trout.includes("brown-trout"));
r = await call("catchmap", { token: kyle.token }); assert.equal(r.body.catches.length, 1);
let p = await call("catchmap", { query: { photo: first.photo }, token: ed.token });
assert.equal(p.status, 200); assert.equal(p.headers["content-type"], "image/jpeg"); assert.ok(Buffer.isBuffer(p.raw) && p.raw[0] === 0xff);
p = await call("catchmap", { query: { photo: first.photo }, token: kyle.token }); assert.equal(p.status, 404);
p = await call("catchmap", { query: { photo: first.photo } }); assert.equal(p.status, 404);
ok("catches and photos are private to their owner");

r = await call("catchmap", { method: "POST", token: ed.token, body: { type: "identify", photo: JPEG } });
assert.equal(r.status, 200); assert.equal(r.body.species, "Brown trout"); assert.equal(r.body.troutId, "brown-trout"); assert.equal(r.body.confidence, "high");
ok("Claude names the fish from the photo");

r = await call("catchmap", { method: "POST", token: kyle.token, body: { type: "delete", id: first.id } });
r = await call("catchmap", { token: ed.token }); assert.equal(r.body.catches.length, 4, "someone else can't delete it");
r = await call("catchmap", { method: "POST", token: ed.token, body: { type: "delete", id: first.id } }); assert.equal(r.status, 200);
r = await call("catchmap", { token: ed.token }); assert.equal(r.body.catches.length, 3);
p = await call("catchmap", { query: { photo: first.photo }, token: ed.token }); assert.equal(p.status, 404, "its photo goes too");
s = await call("state", { query: { club: clubId }, token: ed.token });
assert.ok(s.body.catches.some((c) => c.speciesId === "brown-trout"), "the life list keeps the species");
ok("deleting a catch removes it and its photo, and leaves the life list alone");

console.log(`\n${n} catch map checks passed`);
process.exit(0);
