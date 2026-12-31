// The Cast Map against a real Postgres: who may add a trip, what everyone sees, what never leaves, club trips and the link for a friend.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/castmap.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn); const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "admin@example.com"; delete process.env.ANTHROPIC_API_KEY;
const psql = (s) => spawnSync("psql", [...conn, "-qtAc", s], { encoding: "utf8" }).stdout.trim(); psql("drop schema public cascade; create schema public;");
const [forum, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const { WATERS, water, waterIn, facts, tidy, dropPast, AHEAD, MOST, COLORS } = await import("../lib/castmap.js");
const { addDays, todayAt } = await import("../lib/facts.js");
const call = (h, { method = "GET", query = {}, body, token, ip = "10.0.0.9" } = {}) => new Promise((resolve) => {
  const headers = {}, res = { statusCode: 200, setHeader(k, v) { headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o, headers }); }, end(b) { resolve({ status: this.statusCode, body: b, headers }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": ip, host: "test.example" } }, res);
});
const P = (body, token) => call(forum, { method: "POST", query: { on: "cast" }, body, token }), list = async (token) => (await call(forum, { query: { on: "cast", ...(token ? { me: "1" } : {}) }, token })).body;
const google = async (sub, name) => (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub, email: `${sub}@example.com`, name }) } })).body;
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const today = todayAt(), D = (k) => addDays(today, k), save = (o, token) => P({ op: "save", river: "tellico", day: D(2), ...o }, token);

assert.equal(new Set(WATERS.map((w) => w.id)).size, WATERS.length); assert.ok(WATERS.length > 150);
for (const w of WATERS) { assert.match(w.id, /^[a-z0-9-]{3,80}$/); assert.ok(w.lat > 33 && w.lat < 37.2 && w.lon > -90.5 && w.lon < -80, w.id); assert.ok(!/\b(TW|SP|pond|lake$)\b|[()/]/i.test(w.name) || /below Lake/.test(w.name), w.name); }
assert.equal(tidy("W. Prong Little Pigeon R. (Pigeon Forge)"), "West Prong Little Pigeon River");
const nash = { lat: 36.16, lon: -86.78 };
for (const [text, id] of [["Caney Fork, Happy Hollow", "caney-fork"], ["the Clinch", "clinch"], ["Elk River", "elk"], ["Elk Creek", "elk-creek-nc"], ["Elk Lake", ""], ["South Holston", "south-holston"], ["Tellico Lake", ""], ["Somewhere good", ""], ["", ""]]) assert.equal((waterIn(text, nash) || { id: "" }).id, id, text);
ok("every river on the list is moving water with its own id, and a club's own words find the right one or none");

const guest = (await call(auth, { method: "POST", body: { type: "guest", name: "Gus" } })).body, ann = await google("ann", "Ann Marie Smith"), bo = await google("bo", "Bo Diddley"), boss = await google("admin", "Edward Hill"), fake = await google("fake", "Admin");
assert.equal((await save({})).status, 401); assert.equal((await save({}, guest.token)).status, 403);
for (const bad of [{ river: "my secret creek" }, { river: "" }, { river: 5 }, { day: D(-1) }, { day: D(AHEAD + 1) }, { day: "2027-13-45" }, { day: "soon" }]) assert.equal((await save(bad, ann.token)).status, 400, JSON.stringify(bad));
assert.equal(psql("select count(*) from cast_trips"), "0");
ok("a trip needs Google, a river from the list and a day from today to 90 days out");

const mine = (await save({ color: COLORS[2], company: false }, ann.token)).body.id; await save({ day: D(3), river: "clinch", named: false }, bo.token); await save({ day: D(4) }, fake.token);
let l = await list(); assert.deepEqual(l.trips.map((t) => [t.river, t.name, t.company]), [["tellico", "Ann", false], ["clinch", "", true], ["tellico", "", true]]); assert.equal(l.trips[0].color, COLORS[2]);
assert.ok(l.trips.every((t) => !("id" in t) && !("you" in t))); for (const secret of [ann.user.id, bo.user.id, "Smith", "Diddley", "example.com", "Admin"]) assert.ok(!JSON.stringify(l).includes(secret), secret);
l = await list(ann.token); assert.equal(l.trips[0].id, mine); assert.equal(l.trips[0].you, true); assert.ok(!l.trips[1].id); assert.equal(l.me.color, COLORS[2]); assert.ok((await list(boss.token)).trips.every((t) => t.id));
ok("everyone sees river, day and first name, nobody's account or last name; a name left off or kept for the site doesn't show");

assert.match((await call(forum, { query: { on: "cast" } })).headers["cache-control"], /s-maxage=15/); assert.equal((await call(forum, { query: { on: "cast", me: "1" }, token: ann.token })).headers["cache-control"], "no-store");
const home = await call(forum, { query: { on: "cast", op: "home" } }); assert.equal(home.body.trips.length, 3); assert.deepEqual(Object.keys(home.body.trips[0]).sort(), ["at", "color"]); assert.ok(!JSON.stringify(home.body).includes("Ann"));
ok("the home page card gets places and colors, no names, and a signed-in answer is never kept");

await save({ river: "hiwassee" }, ann.token); assert.deepEqual((await list()).trips.filter((t) => t.name === "Ann").map((t) => t.river), ["hiwassee"]);
for (let i = 10; i < 10 + MOST - 1; i++) assert.equal((await save({ day: D(i) }, ann.token)).status, 200); assert.equal((await save({ day: D(40) }, ann.token)).status, 400); assert.equal((await save({ day: D(10), river: "elk" }, ann.token)).status, 200);
psql(`delete from cast_trips where day >= '${D(10)}'`);
ok("a second trip on one day replaces the first, and there is a limit to how many one person has up");

const link = (id) => call(page, { query: { kind: "casttrip", id } }); const own = (await list(ann.token)).trips.find((t) => t.you).id;
let r = await link(own); assert.equal(r.status, 200); assert.ok(r.body.includes("Ann is going to the Hiwassee River")); assert.ok(r.body.includes('content="noindex') && r.headers["x-robots-tag"] === "noindex" && r.headers["cache-control"] === "no-store"); assert.ok(!r.body.includes("Smith") && !r.body.includes(ann.user.id));
const bos = (await list(bo.token)).trips.find((t) => t.you).id; assert.ok((await link(bos)).body.includes("A friend is going to the Clinch River")); assert.equal((await link("nope")).status, 404);
ok("the link for a friend names the person unless they left it off, and search engines are told to stay out");

for (const q of [{ kind: "castmap" }, { kind: "sitemap" }, { kind: "llms" }, { kind: "feed" }]) { const h = (await call(page, { query: q })).body; assert.ok(h.length > 200); assert.ok(!/\bAnn\b/.test(h) && !h.includes(own), q.kind); }
assert.ok((await call(page, { query: { kind: "sitemap" } })).body.includes("/cast-map</loc>"));
ok("no trip or name is in the map page's HTML, the sitemap, llms.txt or the feed");

assert.equal((await P({ op: "remove", id: own }, bo.token)).status, 404); assert.equal((await P({ op: "remove", id: own }, ann.token)).status, 200); assert.equal((await link(own)).status, 404); assert.equal((await P({ op: "remove", id: bos }, boss.token)).status, 200);
ok("you can take off your own and not someone else's, the admin can take off any, and the link dies with it");

psql(`insert into clubs (id, name, city, state, tz, lat, lon, region, at) values ('c1', 'Nashville <Anglers>', 'Nashville', 'TN', 'America/Chicago', 36.16, -86.78, 'south', 1), ('c2', 'Bozeman', 'Bozeman', 'MT', 'America/Denver', 45.7, -111, 'west', 1)`);
const trip = (id, club, water, day, more = "'fish', false") => psql(`insert into trips (id, club_id, host_id, water, date, at, notes, meet, kind, canceled) values ('${id}', '${club}', 'm1', '${water}', '${day}', 1, 'gate code 1234', 'Joe house', ${more})`);
trip("t1", "c1", "Caney Fork below the dam", D(5)); trip("t2", "c1", "A pond we know", D(6)); trip("t3", "c1", "Elk River", D(6), "'hunt', false"); trip("t4", "c1", "Elk River", D(6), "'fish', true"); trip("t5", "c2", "Madison", D(6)); trip("t6", "c1", "Elk River", D(-1));
l = await list(); assert.deepEqual(l.clubs, [{ club: "Nashville <Anglers>", url: "/#club-c1", day: D(5), river: "caney-fork" }, { club: "Nashville <Anglers>", url: "/#club-c1", day: D(6), river: "", water: "A pond we know" }]);
ok("clubs' fishing trips show by club name, without notes, meeting place or members; hunts, canceled, past and far-off ones don't");

await P({ op: "save", river: "tellico", day: D(1) }, bo.token); const P2 = (body, token) => call(forum, { method: "POST", query: { on: "profile" }, body, token });
psql(`insert into profiles (user_id, id, first_name, about, status, at, updated) values ('${bo.user.id}', 'pfbo', 'Bobby', 'Ties flies', 'live', 1, 1)`);
l = await list(); assert.equal(l.trips[0].name, "Bobby"); assert.equal(l.trips[0].member.id, "pfbo"); let c = (await call(forum, { query: { on: "profile", op: "card", id: "pfbo" } })).body; assert.equal(c.trip.river, "Tellico River"); assert.equal(c.trip.day, D(1)); assert.match(c.trip.art, /^<svg/);
await P({ op: "save", river: "tellico", day: D(1), named: false }, bo.token); assert.ok(!JSON.stringify((await list()).trips).includes("pfbo")); assert.equal((await call(forum, { query: { on: "profile", op: "card", id: "pfbo" } })).body.trip, null); assert.ok(P2);
ok("a profile's name and photo show with the trip and the trip on the profile, until the name is left off");

psql(`insert into chat_bans (user_id, at) values ('${bo.user.id}', 1)`); assert.equal((await save({}, bo.token)).status, 403);
psql(`update cast_trips set day = '${D(-1)}'`); assert.equal((await list()).trips.length, 0); await dropPast(); assert.equal(psql("select count(*) from cast_trips"), "0");
ok("someone banned from the chat can't add one, and a trip is deleted once its day is over");

const f = facts(water("tellico"), "2027-01-02", "2026-12-30"); assert.deepEqual(f.flies, ["Copper John #16", "Zebra Midge #20"]); assert.equal(f.stock, "Next in the week of January 24"); assert.equal(f.page, "/rivers/tellico");
assert.equal(facts(water("big-soddy-creek-tn"), "2027-01-06", "2026-12-30").stock, "Scheduled for the week of January 3"); assert.ok(facts(water("citico-creek-tn"), "2027-01-02", "2026-12-30").small);
assert.deepEqual(facts(water("davidson-river-nc"), "2027-01-02").flies, []); for (const w of WATERS) facts(w, D(3), today);
r = await call(forum, { query: { on: "cast", op: "facts", river: "tellico", day: D(1) } }); assert.equal(r.status, 200); assert.equal((await call(forum, { query: { on: "cast", op: "facts", river: "x", day: D(1) } })).status, 400);
ok("a trip comes with that river's flies and stocking dates, and nothing is made up where there are none");
process.exit(0);
