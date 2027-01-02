// The admin page against a real Postgres: only the admin gets the numbers, each kind of signup counts once, and visits add up.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/admin.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
import { dayOf } from "../lib/visits.js";
let n = 0; const ok = (s) => console.log("ok", ++n, s);
assert.equal(dayOf(Date.parse("2026-12-30T05:59:00Z")), "2026-12-29"); assert.equal(dayOf(Date.parse("2026-12-30T06:00:00Z")), "2026-12-30"); ok("a day starts at midnight Central");
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "boss@example.com";
const [api, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-v", "ON_ERROR_STOP=1", "-c", s]); assert.equal(r.status, 0, String(r.stderr)); };
const UA = "Mozilla/5.0 (iPhone) Safari/604.1";
const call = (h, { method = "GET", query = {}, body, token, ua = UA, geo = {}, ip = "10.1.1.1" } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "user-agent": ua, "x-forwarded-for": ip, host: "test.example", ...geo } }, res);
});
const admin = (token) => call(api, { query: { on: "admin" }, token }), visit = (o = {}) => call(api, { method: "POST", query: { on: "visit" }, ...o });
const sign = async (body, token) => (await call(auth, { method: "POST", body, token })).body, google = (sub, token) => sign({ type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) }, token);
sql("drop schema public cascade; create schema public;");

const boss = await google("boss"), ann = await google("ann"), bob = await sign({ type: "guest", name: "Bob" });
assert.deepEqual([boss.created, bob.created, (await google("ann")).created], [true, true, false]);
assert.equal((await admin()).status, 401);
for (const t of [ann.token, bob.token]) { const r = await admin(t); assert.equal(r.status, 403); assert.deepEqual(Object.keys(r.body), ["error"]); }
let r = await call(page, { query: { kind: "admin" } }); assert.equal(r.status, 200); assert.match(r.body, /noindex/); assert.ok(!/ann@|Bob/.test(r.body)); ok("only the admin gets the numbers, and the page itself holds none");

r = await admin(boss.token); assert.equal(r.status, 200); assert.equal(r.body.since, null); assert.equal(r.body.days.length, 30); assert.equal(r.body.days[29].visitors, null);
await visit(); await visit({ token: ann.token }); assert.equal((await visit({ token: boss.token })).status, 200); await visit({ ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" }); await visit({ ua: "" });
process.env.VERCEL_ENV = "preview"; await visit(); delete process.env.VERCEL_ENV;
assert.equal((await call(api, { query: { on: "visit" } })).status, 405);
r = (await admin(boss.token)).body; assert.equal(r.days[29].visitors, 2); assert.equal(r.days[29].day, r.today); assert.equal(r.since, r.today); assert.equal(r.days[28].visitors, null); ok("visits add up, without the admin, bots or test copies of the site, and earlier days are blank instead of zero");

assert.deepEqual(r.totals, { all: 2, google: 1, name: 1 }); assert.deepEqual([r.days[29].google, r.days[29].name], [1, 1]);
const phone = await sign({ type: "guest", name: "Ann phone" }); assert.equal((await admin(boss.token)).body.totals.all, 3);
await google("ann", phone.token); r = (await admin(boss.token)).body; assert.equal(r.totals.all, 2); assert.ok(!r.users.some((u) => u.name === "Ann phone"));
assert.equal((await google("bob", bob.token)).created, false); r = (await admin(boss.token)).body; assert.deepEqual(r.totals, { all: 2, google: 2, name: 0 }); assert.equal(r.users.find((u) => u.name === "Bob").email, "bob@example.com"); ok("someone who starts with a name and adds Google later is one signup");

// The site's own names: only the admin's Google account can use them.
{
  const before = (await admin(boss.token)).body.totals.all, POST = (body, token) => call(auth, { method: "POST", body, token });
  for (const name of ["Edward Hill", "adm1n", "TVAngler"]) { assert.equal((await POST({ type: "guest", name })).status, 400, name); assert.equal((await POST({ type: "rename", name }, ann.token)).status, 400, name); }
  assert.equal((await admin(boss.token)).body.totals.all, before);
  assert.equal((await POST({ type: "rename", name: "Edward Hill" }, boss.token)).body.user.name, "Edward Hill"); await POST({ type: "rename", name: "boss" }, boss.token);
  const other = await sign({ type: "google", credential: G.mint({ sub: "other", email: "other@example.com", name: "Edward Hill" }) }); assert.equal(other.user.name, "Edward");
  sql("delete from users where email = 'other@example.com'"); ok("nobody else can take the site's own names, and a Google account with one starts under its first name");
}

// Top pages: counted apart from visitors, by address alone.
const open = (path, o = {}) => visit({ body: { path, again: true }, ...o });
for (const p of ["/picker", "/picker?x=SECRET", "/picker/", "/", "/club/calendar", "/forum/t/clinch-ft1"]) await open(p);
for (const p of ["/admin", "/api/x", "picker", "//evil", "/a b", "/<b>", "/a/b/c/d", "/" + "x".repeat(200), 7, null]) await open(p);
await open("/news", { token: boss.token }); await open("/news", { ua: "Googlebot" });
r = (await admin(boss.token)).body; assert.deepEqual(r.pages.map((p) => [p.name, p.today, p.week, p.month]), [["Fly Picker", 3, 3, 3], ["Home", 1, 1, 1], ["A club's calendar tab", 1, 1, 1], ["/forum/t/clinch-ft1", 1, 1, 1]]);
assert.equal(r.days[29].visitors, 2); assert.equal(r.pagesSince, r.today); await visit({ body: { path: "/picker", again: false } }); r = (await admin(boss.token)).body; assert.equal(r.days[29].visitors, 3); assert.equal(r.pages[0].today, 4);
sql("update page_views set day = to_char(day::date - 10, 'YYYY-MM-DD') where path = '/'; insert into page_views values (to_char(now() - interval '60 days', 'YYYY-MM-DD'), '/old', 99)"); r = (await admin(boss.token)).body; const home = r.pages.find((p) => p.name === "Home"); assert.deepEqual([home.today, home.week, home.month], [0, 0, 1]); assert.ok(!r.pages.some((p) => p.path === "/old")); ok("page opens add up by day, without the admin, bots, queries or addresses that aren't pages");

// Tracked actions, by name alone.
const did = (events, o = {}) => visit({ body: { events }, ...o });
await did({ forum_post: 2, festival_click: 1, "Bad Name": 1, x: 1, sign_up: 500, ["a".repeat(50)]: 1, catch_logged: "SECRET", brand_new_thing: 0.5 }); await did({ forum_post: 1, brand_new_thing: 1 }); await did({ forum_post: 9 }, { token: boss.token }); await did({ forum_post: 9 }, { ua: "Googlebot" }); await did("forum_post"); await did(["forum_post"]);
r = (await admin(boss.token)).body; assert.deepEqual(r.actions.map((a) => [a.name, a.event, a.today, a.month]), [["Signed up", "sign_up", 20, 20], ["Posted in the forum", "forum_post", 3, 3], ["Brand new thing", "brand_new_thing", 1, 1], ["Opened a festival link", "festival_click", 1, 1]]); assert.equal(r.actionsSince, r.today); assert.equal(r.days[29].visitors, 3); ok("tracked actions are counted by name, new ones too, without the admin, bots or anything but the name");

// A visit that search or an assistant sent is counted, but apart from what people did.
{ const total = () => r.actionDays[29].n, was = total(); await did({ from_chatgpt: 2, from_google: 1 }); r = (await admin(boss.token)).body;
  assert.equal(total(), was); assert.deepEqual(r.actions.filter((a) => a.arrival).map((a) => [a.name, a.today]), [["Came from ChatGPT", 2], ["Came from Google", 1]]); ok("arrivals from search and AI are listed apart from actions"); }
sql("delete from event_counts where name like 'from%'");

// One connection can't run the numbers up: what's over the limit is ignored, and everyone else is still counted.
{ const one = (s) => String(spawnSync("psql", [...conn, "-At", "-c", s]).stdout).trim(), from = (ip, body) => visit({ body, ip }), n = async () => Number(one("select coalesce(sum(n), 0) from visits")), opens = async () => Number(one("select coalesce(sum(n), 0) from page_views where path = '/flood'")), before = await n();
  for (let i = 0; i < 65; i++) assert.equal((await from("10.9.9.9", { path: "/flood" })).status, 200);
  assert.equal(await n(), before + 60); assert.equal(await opens(), 65);
  sql("update attempts set n = 600 where key like 'visit:%' and n = 65");
  await from("10.9.9.9", { path: "/flood", again: true }); await from("10.9.9.9", { events: { flood_thing: 5 } }); assert.equal(await opens(), 65); assert.equal(one("select count(*) from event_counts where name = 'flood_thing'"), "0");
  await from("10.9.9.8", { path: "/flood" }); assert.equal(await n(), before + 61); assert.equal(await opens(), 66);
  assert.equal(one("select count(*) from attempts where key like '%10.9.9%'"), "0");
  sql("delete from page_views where path = '/flood'; update visits set n = n - 61; delete from attempts where key like 'visit%'"); ok("one connection can only add so much, and its address isn't kept"); }

// A browser the admin page was opened in stays out of the counts after signing out, by a cookie only the server can set.
{ const one = (s) => String(spawnSync("psql", [...conn, "-At", "-c", s]).stdout).trim(), seen = () => one("select coalesce(sum(n), 0) from visits") + "/" + one("select coalesce(sum(n), 0) from page_views") + "/" + one("select coalesce(sum(n), 0) from event_counts");
  const set = (token) => new Promise((done) => { const h = {}; api({ method: "GET", query: { on: "admin" }, headers: { authorization: `Bearer ${token}`, "user-agent": UA, "x-forwarded-for": "10.1.1.1", host: "test.example" } }, { statusCode: 200, setHeader(k, v) { h[k] = v; }, status(c) { this.statusCode = c; return this; }, json() { done(h["Set-Cookie"] || ""); } }); });
  const cookie = await set(boss.token); assert.match(cookie, /^tv_mine=1; Max-Age=34560000; Path=\/; HttpOnly; Secure; SameSite=Lax$/); assert.equal(await set(ann.token), "");
  const before = seen();
  await visit({ body: { path: "/picker" }, geo: { cookie: "a=b; tv_mine=1" }, ip: "10.7.7.7" }); await visit({ body: { events: { forum_post: 1 } }, geo: { cookie: "tv_mine=1" }, ip: "10.7.7.7" }); assert.equal(seen(), before);
  await visit({ body: { path: "/picker", again: true }, geo: { cookie: "tv_mine=10; xtv_mine=1" }, ip: "10.7.7.7" }); assert.notEqual(seen(), before);
  sql("update page_views set n = n - 1 where path = '/picker' and day = (select max(day) from page_views)"); ok("a browser the admin page was opened in is left out after signing out, and only the admin gets that mark"); }

// The admin's home internet: saved from the page, and nobody on it is counted.
const setHome = (op, o) => call(api, { method: "POST", query: { on: "admin" }, body: { op }, token: boss.token, ...o }), HOME = "73.9.8.7", V6 = "2601:abcd:12:3400:";
const counted = async (o) => { const n = async () => { const b = (await admin(boss.token)).body; return b.days[29].visitors * 1000 + b.pages.reduce((t, p) => t + p.today, 0); }, was = await n(); await visit({ body: { path: "/", again: false }, ...o }); return (await n()) - was; };
assert.equal((await setHome("home", { token: ann.token })).status, 403); assert.equal((await setHome("home", { token: undefined })).status, 401); assert.equal((await setHome("x")).status, 400); assert.equal(await counted({ ip: HOME }), 1001);
assert.equal((await setHome("home", { ip: HOME })).body.home.here, true); assert.equal(await counted({ ip: HOME }), 0); assert.equal(await counted({ ip: HOME, token: ann.token }), 0); assert.equal(await counted({ ip: "73.9.8.8" }), 1001); assert.equal((await admin(boss.token)).body.home.here, false);
const kept = spawnSync("psql", [...conn, "-Atc", "select * from home_net"]).stdout.toString(); assert.ok(!kept.includes(HOME)); assert.equal(kept.trim().split("\n").length, 1);
await setHome("home", { ip: V6 + ":1" }); assert.equal(await counted({ ip: V6 + "9:8:7:6" }), 0); assert.equal(await counted({ ip: "2601:abcd:12:3401::1" }), 1001); assert.equal(await counted({ ip: HOME }), 1001);
assert.equal((await setHome("home-off")).body.home, null); assert.equal(await counted({ ip: V6 + ":1" }), 1001);
sql("delete from visits; delete from page_views; delete from visit_places; insert into visits select to_char(now() at time zone 'America/Chicago', 'YYYY-MM-DD'), 3"); ok("nobody on the saved home internet is counted, and its address isn't kept");

// Where visitors are: one count a visitor, not one a page.
const from = (country, region, city, o = {}) => visit({ body: { path: "/", again: false }, geo: { "x-vercel-ip-country": country, "x-vercel-ip-country-region": region, "x-vercel-ip-city": city }, ...o });
await from("US", "TN", "Chattanooga"); await from("US", "TN", "Chattanooga"); await from("US", "TN", "Signal%20Mountain"); await from("US", "TN", ""); await from("CA", "QC", "Montr%C3%A9al"); await from("US", "", "%E0%A4%A"); await from("junk", "TN", "X"); await from("US", "TN", "Chattanooga", { token: boss.token }); await from("US", "TN", "Chattanooga", { body: { path: "/", again: true } });
r = (await admin(boss.token)).body; assert.deepEqual(r.states.map((p) => [p.name, p.today, p.month]), [["Tennessee", 4, 4], ["Canada", 1, 1], ["Elsewhere in the US", 1, 1]]);
assert.deepEqual(r.towns.map((p) => [p.name, p.week]), [["Chattanooga, TN", 2], ["Montréal, Canada", 1], ["Signal Mountain, TN", 1]]); assert.equal(r.placesSince, r.today); assert.equal(r.pageDays.length, 30); assert.equal(r.pageDays[0].n, null); assert.equal(r.pageDays[29].n, r.pages.reduce((t, p) => t + p.today, 0)); const { pageName } = await import("../lib/admin.js"); assert.equal(pageName("/rivers/caney-fork"), "Rivers: Caney Fork"); assert.equal(pageName("/forum/t-8Fq2"), "/forum/t-8Fq2"); assert.equal(pageName("/rivers"), "Rivers"); assert.equal(r.casting, 0); ok("visitors are counted once by state and town, and an unknown place is left out");
assert.deepEqual(r.states.map((p) => p.code), ["TN", "", ""]); assert.ok(r.towns.find((p) => p.name === "Chattanooga, TN").at.every(Number.isFinite)); assert.equal(r.towns.find((p) => p.name === "Montréal, Canada").at, null);
const { spot } = await import("../lib/visitor-map.js"), us = (region, city) => spot({ country: "US", region, city });
assert.ok(us("AL", "Huntsville") && us("SC", "Greenville") && us("TN", "Mt. Juliet")); for (const [s, c] of [["CA", "San Jose"], ["AL", "constructor"], ["constructor", "name"], ["TN", ""], ["", "Nashville"], ["TN", "No Such Town"]]) assert.equal(us(s, c), null);
ok("the map gets a state's code and a town's spot, and nothing for a place outside it or unknown");

// What people posted: what is up, by day and by person.
const counts = (p) => { const { days, ...n } = p; assert.equal(days.length, 30); assert.equal(days.reduce((t, d) => t + d.n, 0), n.month); return n; };   // the days in the chart add up to the month
assert.deepEqual(counts(r.posted.forum), { today: 0, week: 0, month: 0, all: 0 });
sql(`insert into forum_threads (id, category, title, body, author_id, author_name, at, last_at, hidden) select 't' || i, 'rivers', 't', 'b', (select id from users where email = 'ann@example.com'), 'Ann', d, d, i = 3 from (values (1, extract(epoch from now()) * 1000), (2, extract(epoch from now()) * 1000 - 86400000.0 * 20), (3, extract(epoch from now()) * 1000)) v(i, d);
insert into forum_posts (id, thread_id, body, author_id, author_name, at) select 'p1', 't1', 'b', id, 'Bob', extract(epoch from now()) * 1000 from users where email = 'bob@example.com';
insert into board_pins (id, author_id, author_name, fish, river, caught_on, fly, b64, width, height, status, at) select 'b' || s, id, 'Bob', '', '', '', '', '', 1, 1, s, extract(epoch from now()) * 1000 from users, (values ('live'), ('held')) v(s) where email = 'bob@example.com';`);
sql(`insert into catches (id, user_id, species_id, at) select 'f' || i, id, 'brook', extract(epoch from now()) * 1000 from users, generate_series(1, 2) i where email = 'ann@example.com'`);
sql(`insert into catches (id, user_id, species_id, at) select 'mine', id, 'brook', extract(epoch from now()) * 1000 from users where email = 'boss@example.com'`);   // the admin's own, never counted
sql(`insert into clubs (id, name, city, state, tz, lat, lon, region, owner_id, at) values ('c1', 'SECRETCLUB', 'X', 'TN', 'America/Chicago', 0, 0, '', 'm1', extract(epoch from now()) * 1000 - 86400000.0 * 3);
insert into members (id, club_id, role, user_id, at) select 'm1', 'c1', 'owner', id, 0 from users where email = 'ann@example.com'; insert into members (id, club_id, user_id, at) select 'm2', 'c1', id, 0 from users where email = 'bob@example.com';
insert into trips (id, club_id, host_id, kind, water, date, canceled, at) select 'd' || i, 'c1', case when i < 3 then 'm2' else 'gone' end, 'fish', 'SECRETWATER', '2027-01-01', i = 2, extract(epoch from now()) * 1000 from generate_series(1, 3) i`);
r = (await admin(boss.token)).body; assert.ok(!/SECRET/.test(JSON.stringify(r))); assert.deepEqual(Object.fromEntries(Object.entries(r.posted).map(([k, p]) => [k, counts(p)])), { forum: { today: 2, week: 2, month: 3, all: 3 }, board: { today: 1, week: 1, month: 1, all: 1 }, trout: { today: 2, week: 2, month: 2, all: 2 }, clubs: { today: 0, week: 1, month: 1, all: 1 }, dates: { today: 2, week: 2, month: 2, all: 2 } });
const who = (e) => { const u = r.users.find((x) => x.email === e); return [u.forum, u.board, u.trout, u.clubs, u.dates]; };
assert.deepEqual(who("ann@example.com"), [2, 0, 2, 1, 0]); assert.deepEqual(who("bob@example.com"), [1, 1, 0, 0, 1]); assert.ok(!r.users.some((u) => u.email === "boss@example.com")); assert.ok(!r.users.some((u) => "id" in u)); ok("forum posts, Fly Board posts, trout logged, clubs and calendar dates are counted in all and for each person, without what was taken down or is waiting");

sql("update users set at = at - 86400000.0 * 40 where email = 'ann@example.com'");
r = (await admin(boss.token)).body; assert.equal(r.days.reduce((t, d) => t + d.google + d.name, 0), 1); assert.equal(r.totals.all, 2); assert.equal(r.users[1].email, "ann@example.com"); assert.ok(r.users[1].seen > r.users[1].at); ok("older signups stay in the total and the list, newest first");

// Google Search Console: the admin's pass is used once and not kept, and what Google sends is checked before it is saved.
{
  const real = globalThis.fetch, asked = [], PASS = "ya29.a-made-up-pass-for-tests", look = (token, pass = PASS) => call(api, { method: "POST", query: { on: "admin" }, body: { op: "search", pass }, token });
  let reply = null;
  const row = (key, impressions, clicks, position) => ({ keys: [key], impressions, clicks, position });
  const D = [2, 1].map((back) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(Date.now() - back * 864e5)));
  const ROWS = { date: [row(D[0], 30, 2, 10), row(D[1], 10, 1, 2)], query: [row("tellico river stocking", 12, 2, 3.04), row("<b>trout</b>", 5, 0, 20)],
    page: [row("https://tvangler.com/stocking", 6, 1, 2), row("https://www.tvangler.com/stocking", 2, 1, 6), row("https://tvangler.com//evil.example/x", 1, 0, 9), row("junk", 1, 0, 1)], country: [row("usa", 38, 3, 8), row("zzz", 1, 0, 8)] };
  globalThis.fetch = async (url, o) => { const b = JSON.parse(o.body); asked.push({ url, b, auth: o.headers.Authorization }); return reply || new Response(JSON.stringify({ rows: ROWS[b.dimensions[0]] })); };
  try {
    assert.equal((await admin(boss.token)).body.search.last, null);
    for (const t of [undefined, ann.token, bob.token]) assert.ok([401, 403].includes((await look(t)).status)); assert.equal((await look(boss.token, "no")).status, 400); assert.equal(asked.length, 0);
    const s = (await look(boss.token)).body.search.last;
    assert.ok(asked.every((a) => a.url === "https://searchconsole.googleapis.com/webmasters/v3/sites/sc-domain%3Atvangler.com/searchAnalytics/query" && a.auth === "Bearer " + PASS)); assert.equal(asked.length, 4);
    assert.deepEqual([s.shown, s.clicks, s.spot, s.last], [40, 3, 8, D[1]]);
    assert.equal(s.days.length, 28); assert.deepEqual(s.days.slice(24), [{ day: s.days[24].day, shown: 0, clicks: 0 }, { day: D[0], shown: 30, clicks: 2 }, { day: D[1], shown: 10, clicks: 1 }, { day: s.days[27].day, shown: null, clicks: null }]);
    assert.deepEqual(s.searches[0], { name: "tellico river stocking", shown: 12, clicks: 2, spot: 3 });
    assert.deepEqual(s.pages.map((p) => [p.path, p.shown, p.spot]), [["/stocking", 8, 3], ["/evil.example/x", 1, 9]]); assert.ok(s.pages[0].name !== "/stocking");
    assert.deepEqual(s.countries.map((c) => c.name), ["United States", "Unknown"]);
    assert.deepEqual((await admin(boss.token)).body.search.last, s); assert.ok(!spawnSync("psql", [...conn, "-Atc", "select * from search_reading"]).stdout.toString().includes(PASS));
    ok("the admin can read Google searches, and the pass isn't kept");
    const says = async (status, o) => { reply = { ok: false, status, json: async () => o }; return look(boss.token); };
    r = await says(403, { error: { details: [{ reason: "SERVICE_DISABLED" }] } }); assert.match(r.body.link, /^https:\/\/console\.cloud\.google\.com\//);
    r = await says(403, { error: { message: "User does not have sufficient permission" } }); assert.equal(r.status, 400); assert.match(r.body.error, /account/);
    assert.equal((await says(401, {})).status, 400); assert.equal((await says(500, {})).status, 502);
    assert.deepEqual((await admin(boss.token)).body.search.last, s); ok("a refusal from Google says what to do and leaves the last reading alone");
  } finally { globalThis.fetch = real; }
}

// The MCP server: who calls, by the name they give, and which tools they use.
{
  const { whoCalls } = await import("../lib/mcp-count.js");
  for (const [ua, client, who] of [["Claude-User", "", "Claude"], ["python-httpx/0.28.1", "claude-ai", "Claude"], ["claude-code/2.1 (cli)", "claude-code", "Claude Code"], ["openai-mcp/1.0.0", "", "ChatGPT"], ["node", "cursor-vscode", "Cursor"], ["node", "Visual Studio Code", "VS Code or Copilot"],
    ["Glama/1.0 (+https://glama.ai/bot)", "claude-ai", "Directories and checkers"], ["Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", "", "Directories and checkers"], ["AgentRegistryProbe/1.0", "", "Directories and checkers"], ["node", "", "Didn't say"], [undefined, { a: 1 }, "Didn't say"]]) assert.equal(whoCalls(ua, client), who, String(ua) + " " + client);
  const mcp = (method, params, ua, extra = {}) => call(page, { method: "POST", query: { kind: "mcp" }, body: { jsonrpc: "2.0", id: 1, method, params, ...extra }, ua });
  assert.equal((await admin(boss.token)).body.mcp.since, null);
  await mcp("initialize", { clientInfo: { name: "claude-ai" } }, "node"); await mcp("tools/call", { name: "area_guide", arguments: { area: "SECRETAREA" } }, "Claude-User"); await mcp("tools/list", {}, "x-probe/1 (+https://x.example)"); await mcp("tools/call", { name: "made_up" }, "node"); await mcp("notifications/initialized", {}, "Claude-User", { id: undefined });
  process.env.VERCEL_ENV = "preview"; await mcp("ping", {}, "Claude-User"); delete process.env.VERCEL_ENV;
  const m = (await admin(boss.token)).body.mcp; assert.ok(!/SECRET|made_up/.test(JSON.stringify(m)));
  assert.deepEqual([m.days[29].assistants, m.days[29].others, m.days[28].others], [2, 2, null]); assert.deepEqual(m.used, { today: 1, week: 1, month: 1 }); assert.deepEqual(m.byAssistants, m.used); assert.equal(m.tools.length, 1); assert.ok(m.tools[0].name !== "area_guide");
  assert.deepEqual(m.callers.map((c) => [c.name, c.today, c.tools.today]).sort(), [["Claude", 2, 1], ["Didn't say", 1, 0], ["Directories and checkers", 1, 0]]); ok("requests to the MCP server are counted by kind of caller and tool, and not what was asked");
}

// The week's totals for the weekly note: whole days only, no one's name or words, and nothing in the answer.
{
  const { weekly } = await import("../lib/weekly.js"), day = (n) => dayOf(Date.now() - n * 864e5);
  sql(`delete from visits; delete from page_views; insert into visits values ('${day(0)}', 100), ('${day(1)}', 5), ('${day(7)}', 2), ('${day(8)}', 4), ('${day(15)}', 50); insert into page_views values ('${day(1)}', '/picker', 3), ('${day(9)}', '/picker', 1), ('${day(0)}', '/news', 9);
    insert into feedback (id, user_id, body, page, at) select 'w' || i, case when i = 1 then (select id from users where email = 'boss@example.com') end, 'SECRETWORDS', '/', extract(epoch from now()) * 1000 - 86400000.0 * 2 from generate_series(1, 2) i;
    update board_pins set at = at - 86400000.0 * 2; update catches set at = at - 86400000.0 * 9; update users set at = extract(epoch from now()) * 1000 - 86400000.0 * 2`);
  const w = await weekly();
  assert.deepEqual(w.visitors.map((d) => d[1]), [4, 2, 5]); assert.deepEqual([w.about.week, w.about.before], [[day(7), day(1)], [day(14), day(8)]]); assert.equal(w.about.since.visitors, day(15));
  assert.deepEqual(w.pages, [["Fly Picker (/picker)", 3, 1]]); assert.deepEqual([w.added.board, w.added.trout, w.added.suggestions, w.added.signups], [[1, 0], [0, 2], [1, 0], [2, 0]]);
  const lines = [], log = console.log; console.log = (...a) => lines.push(a.join(" "));
  let out; try { out = await call(api, { query: { on: "weekly" }, ip: "10.7.7.7" }); } finally { console.log = log; }
  assert.deepEqual([out.status, out.body], [200, { ok: true }]); assert.equal(lines.filter((l) => /^WEEKLY [a-z]+ /.test(l)).length, Object.keys(w).length); assert.ok(!/SECRET|@example|Bob/.test(lines.join()));
  sql("update attempts set n = 10 where key like 'weekly:%'"); assert.equal((await call(api, { query: { on: "weekly" }, ip: "10.7.7.7" })).status, 429);
  ok("the week's totals go to the log, by whole days, without names, words or the admin's own, and the answer holds none of them");
}

// A database made before this page gets the new table and column.
sql("delete from schema_applied; drop table search_reading; drop table mcp_calls; drop table event_counts; drop table home_net; drop table visit_places; drop table page_views; drop table visits; alter table users drop column merged;");
const { ensureSchema } = await import("../lib/db.js?again"); await ensureSchema(); assert.equal((await visit()).status, 200); assert.equal((await admin(boss.token)).body.days[29].visitors, 1); ok("an existing database is updated in place");
console.log("all admin checks passed");
