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
const { WATERS, waterIn, tidy, dropPast, STAYS, COLORS } = await import("../lib/castmap.js");
const { addDays, todayAt } = await import("../lib/facts.js");
const call = (h, { method = "GET", query = {}, body, token, ip = "10.0.0.9" } = {}) => new Promise((resolve) => {
  const headers = {}, res = { statusCode: 200, setHeader(k, v) { headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o, headers }); }, end(b) { resolve({ status: this.statusCode, body: b, headers }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": ip, host: "test.example" } }, res);
});
const P = (body, token) => call(forum, { method: "POST", query: { on: "cast" }, body, token }), list = async (token) => (await call(forum, { query: { on: "cast", ...(token ? { me: "1" } : {}) }, token })).body;
const google = async (sub, name) => (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub, email: `${sub}@example.com`, name }) } })).body;
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const today = todayAt(), D = (k) => addDays(today, k), save = (o, token) => P({ op: "save", river: "tellico", ...o }, token);

assert.equal(new Set(WATERS.map((w) => w.id)).size, WATERS.length); assert.ok(WATERS.length > 150);
for (const w of WATERS) { assert.match(w.id, /^[a-z0-9-]{3,80}$/); assert.ok(w.lat > 33 && w.lat < 37.2 && w.lon > -90.5 && w.lon < -80, w.id); assert.ok(!/\b(TW|SP|pond|lake$)\b|[()/]/i.test(w.name) || /below Lake/.test(w.name), w.name); }
assert.equal(tidy("W. Prong Little Pigeon R. (Pigeon Forge)"), "West Prong Little Pigeon River");
const nash = { lat: 36.16, lon: -86.78 };
for (const [text, id] of [["Caney Fork, Happy Hollow", "caney-fork"], ["the Clinch", "clinch"], ["Elk River", "elk"], ["Elk Creek", "elk-creek-nc"], ["Elk Lake", ""], ["South Holston", "south-holston"], ["Tellico Lake", ""], ["Somewhere good", ""], ["", ""]]) assert.equal((waterIn(text, nash) || { id: "" }).id, id, text);
ok("every river on the list is moving water with its own id, and a club's own words find the right one or none");

const guest = (await call(auth, { method: "POST", body: { type: "guest", name: "Gus" } })).body, ann = await google("ann", "Ann Marie Smith"), bo = await google("bo", "Bo Diddley"), boss = await google("admin", "Edward Hill"), fake = await google("fake", "Admin");
assert.equal((await save({})).status, 401); assert.equal((await save({}, guest.token)).status, 403);
for (const bad of [{ river: "my secret creek" }, { river: "" }, { river: 5 }]) assert.equal((await save(bad, ann.token)).status, 400, JSON.stringify(bad));
assert.equal(psql("select count(*) from cast_trips"), "0");
ok("going on the map needs Google and a river from the list");

const mine = (await save({ color: COLORS[2], company: false }, ann.token)).body.id; await save({ river: "clinch", named: false }, bo.token); await save({}, fake.token);
let l = await list(); assert.deepEqual(l.trips.map((t) => [t.river, t.name, t.company]), [["tellico", "", true], ["clinch", "", true], ["tellico", "Ann", false]]); assert.equal(l.trips[2].color, COLORS[2]);
assert.ok(l.trips.every((t) => !("id" in t) && !("you" in t) && !("day" in t))); for (const secret of [ann.user.id, bo.user.id, "Smith", "Diddley", "example.com", "Admin"]) assert.ok(!JSON.stringify(l).includes(secret), secret);
l = await list(ann.token); assert.equal(l.trips[2].id, mine); assert.equal(l.trips[2].you, true); assert.ok(!l.trips[1].id); assert.equal(l.me.color, COLORS[2]); assert.ok((await list(boss.token)).trips.every((t) => t.id));
ok("everyone sees the river and first name, no date and nobody's account or last name; a name left off or kept for the site doesn't show");

assert.match((await call(forum, { query: { on: "cast" } })).headers["cache-control"], /s-maxage=15/); assert.equal((await call(forum, { query: { on: "cast", me: "1" }, token: ann.token })).headers["cache-control"], "no-store");
const home = await call(forum, { query: { on: "cast", op: "home" } }); assert.equal(home.body.trips.length, 3); assert.deepEqual(Object.keys(home.body.trips[0]).sort(), ["at", "color"]); assert.ok(!JSON.stringify(home.body).includes("Ann"));
ok("the home page card gets places and colors, no names, and a signed-in answer is never kept");

await save({ river: "hiwassee" }, ann.token); assert.deepEqual((await list()).trips.filter((t) => t.name === "Ann").map((t) => t.river), ["hiwassee"]);
assert.equal((await list(ann.token)).trips.find((t) => t.you).id, mine);
psql(`insert into cast_trips (id, user_id, river, day, at) values ('old1', '${ann.user.id}', 'elk', '${D(3)}', 1), ('old2', '${ann.user.id}', 'clinch', '${D(4)}', 2)`); assert.equal((await save({ river: "hiwassee" }, ann.token)).status, 200);
assert.equal(psql(`select string_agg(id || ' ' || day, ',') from cast_trips where user_id = '${ann.user.id}'`), `${mine} ${D(STAYS)}`);
ok("one figure a person: another river moves it, the friend's link stays the same, and it is up for 90 days from the last move");

const link = (id) => call(page, { query: { kind: "casttrip", id } }); const own = (await list(ann.token)).trips.find((t) => t.you).id;
let r = await link(own); assert.equal(r.status, 200); assert.ok(r.body.includes("Ann is fishing the Hiwassee River")); assert.ok(r.body.includes('content="noindex') && r.headers["x-robots-tag"] === "noindex" && r.headers["cache-control"] === "no-store"); assert.ok(!r.body.includes("Smith") && !r.body.includes(ann.user.id));
const bos = (await list(bo.token)).trips.find((t) => t.you).id; assert.ok((await link(bos)).body.includes("A friend is fishing the Clinch River")); assert.equal((await link("nope")).status, 404);
ok("the link for a friend names the person unless they left it off, and search engines are told to stay out");

for (const q of [{ kind: "castmap" }, { kind: "uscast" }, { kind: "sitemap" }, { kind: "llms" }, { kind: "feed" }]) { const h = (await call(page, { query: q })).body; assert.ok(h.length > 200); assert.ok(!/\bAnn\b/.test(h) && !h.includes(own), q.kind); }
assert.ok((await call(page, { query: { kind: "sitemap" } })).body.includes("/cast-map</loc>"));
ok("no trip or name is in the map page's HTML, the sitemap, llms.txt or the feed");

assert.equal((await P({ op: "remove", id: own }, bo.token)).status, 404); assert.equal((await P({ op: "remove", id: own }, ann.token)).status, 200); assert.equal((await link(own)).status, 404); assert.equal((await P({ op: "remove", id: bos }, boss.token)).status, 200);
ok("you can take off your own and not someone else's, the admin can take off any, and the link dies with it");

psql(`insert into clubs (id, name, city, state, tz, lat, lon, region, at) values ('c1', 'Nashville <Anglers>', 'Nashville', 'TN', 'America/Chicago', 36.16, -86.78, 'south', 1), ('c2', 'Bozeman', 'Bozeman', 'MT', 'America/Denver', 45.7, -111, 'west', 1)`);
const trip = (id, club, water, day, more = "'fish', false") => psql(`insert into trips (id, club_id, host_id, water, date, at, notes, meet, kind, canceled) values ('${id}', '${club}', 'm1', '${water}', '${day}', 1, 'gate code 1234', 'Joe house', ${more})`);
trip("t1", "c1", "Caney Fork below the dam", D(5)); trip("t2", "c1", "A pond we know", D(6)); trip("t3", "c1", "Elk River", D(6), "'hunt', false"); trip("t4", "c1", "Elk River", D(6), "'fish', true"); trip("t5", "c2", "Madison", D(6)); trip("t6", "c1", "Elk River", D(-1));
l = await list(); assert.deepEqual(l.clubs, [{ club: "Nashville <Anglers>", url: "/#club-c1", day: D(5), river: "caney-fork" }, { club: "Nashville <Anglers>", url: "/#club-c1", day: D(6), river: "", water: "A pond we know" }]);
ok("clubs' fishing trips show by club name, without notes, meeting place or members; hunts, canceled, past and far-off ones don't");

await P({ op: "save", river: "tellico" }, bo.token); const P2 = (body, token) => call(forum, { method: "POST", query: { on: "profile" }, body, token });
psql(`insert into profiles (user_id, id, first_name, about, status, at, updated) values ('${bo.user.id}', 'pfbo', 'Bobby', 'Ties flies', 'live', 1, 1)`);
l = await list(); assert.equal(l.trips[0].name, "Bobby"); assert.equal(l.trips[0].member.id, "pfbo"); let c = (await call(forum, { query: { on: "profile", op: "card", id: "pfbo" } })).body; assert.equal(c.trip.river, "Tellico River"); assert.ok(!("day" in c.trip)); assert.match(c.trip.art, /^<svg/);
await P({ op: "save", river: "tellico", named: false }, bo.token); assert.ok(!JSON.stringify((await list()).trips).includes("pfbo")); assert.equal((await call(forum, { query: { on: "profile", op: "card", id: "pfbo" } })).body.trip, null); assert.ok(P2);
ok("a profile's name and photo show with the trip and the trip on the profile, until the name is left off");

psql(`insert into chat_bans (user_id, at) values ('${bo.user.id}', 1)`); assert.equal((await save({}, bo.token)).status, 403);
psql(`update cast_trips set day = '${D(-1)}'`); assert.equal((await list()).trips.length, 0); await dropPast(); assert.equal(psql("select count(*) from cast_trips"), "0");
ok("someone banned from the chat can't add one, and a figure is deleted once its last day is over");

psql("delete from cast_trips; delete from chat_bans");
const { usWater, usList, usFind, STATES, KNOWN } = await import("../lib/us-waters.js"), { usXY } = await import("../lib/us-proj.js"), drawn = JSON.parse((await import("node:fs")).readFileSync(new URL("../data/us-map.json", import.meta.url), "utf8"));
const seen = new Set(); assert.equal(Object.keys(STATES).length, 50); assert.deepEqual(Object.keys(drawn.states).sort(), Object.keys(STATES).sort());
for (const st in STATES) for (const w of usList(st)) { assert.ok(!seen.has(w.id), w.id); seen.add(w.id); assert.match(w.id, /^[a-z0-9.-]{3,80}$/); const [x, y] = usXY(w.lon, w.lat); assert.ok(x > 0 && x < 1018 && y > -8 && y < 655, w.id); }
for (const st in KNOWN) for (const name of KNOWN[st]) assert.ok(usList(st).some((w) => w.known && w.name === name), `${st} ${name}`);
for (const [n, x, y] of drawn.towns) if (n === "Denver") { const p = usXY(-104.99, 39.74); assert.ok(Math.hypot(p[0] - x, p[1] - y) < .2, "the drawing and the pins use one projection"); }
assert.equal(usFind("madison mt")[0].id, "mt.madison-river"); assert.equal(usFind("tellico")[0].id, "tellico"); assert.deepEqual(usFind("x"), []); assert.equal(usWater("mt.nope"), null); assert.equal(usList("ZZ"), null); assert.equal(usList("__proto__"), null);
ok("the US list covers 50 states, every river has its own id and lands on the drawing, and the well-known ones are there");

const us = async (token) => (await call(forum, { query: { on: "cast", us: "1", ...(token ? { me: "1" } : {}) }, token })).body;
assert.equal((await save({ river: "mt.madison-river" }, ann.token)).status, 200); assert.equal((await save({ river: "tellico" }, bo.token)).status, 200); assert.equal((await save({ river: "mt.no-such-river" }, ann.token)).status, 400);
let u = await us(); assert.deepEqual(u.trips.map((t) => t.river), ["tellico", "mt.madison-river"]); assert.deepEqual(u.rivers.map((r) => [r[0], r[6]]), [["tellico", "TN"], ["mt.madison-river", "MT"], ["caney-fork", "TN"]]); assert.deepEqual((await list()).trips.map((t) => t.river), ["tellico"]);
const card = (await call(forum, { query: { on: "cast", us: "1", op: "home" } })).body; assert.deepEqual(card.lit.map((x) => x[0]), ["TN", "MT"]); assert.ok(!JSON.stringify(card).includes("Ann"));
const far = (await us(ann.token)).trips.find((t) => t.you).id; r = await link(far); assert.ok(r.body.includes("Ann is fishing the Madison River") && r.body.includes("Montana") && r.body.includes('content="noindex') && r.body.includes('href="/us-cast-map"'));
for (const kind of ["castmap", "uscast"]) assert.ok((await call(page, { query: { kind } })).body.includes('<a href="/cast-map" aria-current="page">Cast Map</a>'), kind);
const tab = (await call(page, { query: { kind: "castmap" } })).body; assert.ok(tab.indexOf('id="cm-map"') > 0 && tab.indexOf('id="us-figs"') > tab.indexOf('id="cm-map"'), "the home area's map, then the country's");
r = await call(page, { query: { kind: "uscast" } }); assert.equal(r.status, 200); assert.ok(!/\bAnn\b/.test(r.body) && r.body.includes("<h1 class=\"cm-h\">US Cast Map"));
assert.equal((await call(forum, { query: { on: "cast", op: "rivers", st: "MT" } })).status, 200); assert.equal((await call(forum, { query: { on: "cast", op: "rivers", st: "zz" } })).status, 400);
ok("a trip anywhere in the country shows on the US map, one at home shows on both, and the link and the card keep the same rules");

psql("delete from cast_spots; delete from cast_trips; delete from attempts; update profiles set status = 'live'");
psql(`insert into cast_trips (id, user_id, river, day, at) values ('early', '${bo.user.id}', 'tellico', '${D(9)}', 1)`);
const score = async (t) => (await call(forum, { query: { on: "profile", op: "card", id: "pfbo" }, token: t })).body.cast, points = async () => (await list(bo.token)).me.score.points, go = async (river, named = true) => (await save({ river, named }, bo.token)).body.won;
assert.equal(await points(), 10); assert.deepEqual(await score(), { spots: 1, points: 10 });
assert.equal(await go("tellico"), 0); assert.equal(await go("clinch"), 10); assert.equal(await go("tellico"), 0); assert.equal(await go("clinch"), 0); assert.equal(await go("hiwassee"), 10); assert.equal((await list(bo.token)).me.score.more, false); assert.equal(await go("elk"), 0); assert.equal(await points(), 30);
psql(`update cast_spots set day = '${D(-1)}'`); const both = await Promise.all(["elk", "caney-fork", "doe", "mt.madison-river"].map((x) => go(x))); assert.equal(both.reduce((a, b) => a + b), 20); assert.equal(await points(), 50);
assert.ok(!/tellico|clinch|hiwassee/.test(psql("select string_agg(spot, ',') from cast_spots")));
ok("a new spot earns points, two a day at most even all at once, going back earns none, and a figure from before counts as the first");
await go("clinch", false); assert.equal((await score()).points, 40); assert.equal((await score(bo.token)).points, 50);
psql(`update users set trout_hidden = true where id = '${bo.user.id}'`); assert.equal(await score(), null); assert.equal((await score(bo.token)).points, 50); assert.ok(!JSON.stringify((await list()).trips).includes("points"));
ok("the score is on the profile, without spots their name was off, and only for them when they left a leaderboard");

psql("delete from cast_trips; delete from attempts");
const shared = (await save({ river: "tellico" }, ann.token)).body.id, who = async (token) => (await call(forum, { query: { on: "cast", op: "trip", id: shared }, token })).body, join = (token, id = shared) => P({ op: "join", id }, token);
assert.equal((await join()).status, 401); assert.equal((await join(guest.token, "nope")).status, 404); assert.equal((await join(ann.token)).status, 400); assert.equal((await join(guest.token)).status, 200); assert.equal((await join(guest.token)).status, 200);
const nobody = (await call(auth, { method: "POST", body: { type: "guest", name: "" } })).body; if (nobody.token) assert.equal((await join(nobody.token)).status, 400);
let w = await who(); assert.deepEqual(w, { host: false, joined: [{ name: "Gus" }] }); w = await who(guest.token); assert.equal(w.joined[0].you, true); w = await who(ann.token); assert.equal(w.host, true); assert.ok(w.joined[0].id && !w.joined[0].you);
assert.deepEqual((await list(ann.token)).trips.find((t) => t.you).joined.map((j) => j.name), ["Gus"]); assert.ok(!JSON.stringify([await list(), await us(), await list(guest.token)]).includes("Gus")); assert.ok(!(await link(shared)).body.includes("Gus"));
assert.equal(psql("select count(*) from cast_trips"), "1");
ok("a friend is in with only a first name: people with the link see it, the map doesn't, and it puts nobody on the map");
assert.equal((await P({ op: "leave", id: w.joined[0].id }, bo.token)).status, 404); assert.equal((await P({ op: "leave", id: w.joined[0].id }, ann.token)).status, 200); assert.deepEqual((await who()).joined, []);
await join(guest.token); await save({ river: "clinch" }, ann.token); assert.deepEqual((await who()).joined, []); await join(guest.token); assert.equal((await who()).joined.length, 1); await save({ river: "hiwassee" }, ann.token); await dropPast(); assert.equal(psql("select count(*) from cast_joins"), "0");
await join(guest.token); await P({ op: "remove", id: shared }, ann.token); assert.equal(psql("select count(*) from cast_joins"), "0");
ok("the host or the friend can take a name off and nobody else can, and the names go when the figure moves or comes off");

const pic = (river, c = "0") => call(forum, { query: { on: "cast", op: "picture", river, c } });
for (const id of ["tellico", "mt.madison-river"]) { const x = await pic(id); assert.equal(x.status, 200); assert.equal(x.headers["content-type"], "image/png"); assert.equal(x.body.subarray(1, 4).toString(), "PNG"); assert.equal(x.body.readUInt32BE(16), 1200); assert.ok(x.body.length < 2e5); assert.match(x.headers["cache-control"], /s-maxage=604800/); }
assert.equal((await pic("nope")).status, 404); assert.equal((await pic("tellico", "99")).status, 200);
const again = (await save({ river: "clinch", color: COLORS[2] }, ann.token)).body.id; assert.ok((await link(again)).body.includes("/cast-map/picture/clinch?c=2"));
const { pictureSvg } = await import("../lib/cast-picture.js"), { figure } = await import("../lib/castmap.js");
for (const w of WATERS) { const at = /<circle cx="([\d.-]+)" cy="([\d.-]+)" r="13"/.exec(pictureSvg({ river: w, home: true, figure: figure(COLORS[0]) })); assert.ok(at[1] > 40 && at[1] < 1160 && at[2] > 170 && at[2] < 390, w.id); }
ok("a text shows a picture of its own river, wherever the river is, and an unknown one shows nothing");

psql("delete from cast_trips");
for (const [kind, first] of [["uscast", ["mt.madison-river", "tellico", "pa.penns-creek"]], ["castmap", ["tellico", "hiwassee", "clinch"]]]) {
  const sent = JSON.parse((await call(page, { query: { kind } })).body.match(/id="cm-data">(.*?)<\/script>/s)[1]).rivers;
  for (const id of first) { const r = sent.find((x) => x[0] === id); assert.ok(r && r[1] && r[2] && r[3] && r[4], `${kind} ${id}`); }
}
ok("with nobody on the map, both pages still carry the rivers the I'm fishing button offers first");

process.exit(0);
