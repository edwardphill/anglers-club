// The MCP server, the open data files, the feed and the discovery files, over HTTP from the dev server (vercel.json's
// rewrites), against a real Postgres. Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/mcp.test.mjs
import { spawnSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";

const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
delete process.env.SITE_URL; delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
const F = await import("../lib/facts.js"), { areaNamed, AREAS } = await import("../lib/areas.js"), { callTool, TOOL_LIST } = await import("../lib/mcp.js");
let n = 0; const ok = (m) => { n++; console.log("ok " + m); };

/* ---------- places ---------- */
assert.equal(F.findTown("Crossville, TN").state, "TN");
assert.equal(F.findTown("bryson city north carolina").name, "Bryson City, NC");
assert.equal(F.findTown("Nowhereville"), null);
for (const [say, slug] of [["the Smokies", "smoky-mountains"], ["Cumberland Plateau", "cumberland-plateau"], ["WNC", "western-north-carolina"], ["Southern Appalachians", ""]]) assert.equal(areaNamed(say).slug, slug, say);
assert.equal(areaNamed("Ohio"), null);
for (const [say, key] of [["soho", "south_holston"], ["the Hiwassee", "hiwassee"], ["Holston River", "holston"], ["Caney Fork, TN", "caney_fork"]]) assert.equal(F.findRiver(say).key, key, say);
for (const r of F.HOME_RIVERS) assert.ok(F.riverStocking(r.key, "2026-12-30").length >= 1, r.key + " has no stocked water");
for (const a of AREAS) { assert.ok(F.stockings({ area: a, today: "2026-12-30" }).total > 3, a.slug); for (const [t, s, u] of a.rules) assert.ok(t && s && /^https:/.test(u)); }
ok("towns, areas and rivers are understood the way people say them");

/* ---------- stocking ---------- */
const jan = F.stockings({ near: F.findTown("Crossville, TN"), within: 15, from: "2027-01-01", to: "2027-01-31", today: "2026-12-30" });
assert.deepEqual(jan.waters.map((w) => w.water), ["Cumberland Mountain State Park"]);
assert.equal(jan.waters[0].scheduled[0].date, "2027-01-07");
// A "week of" date counts through its Friday, and a passed one is never called scheduled.
const w1 = F.stockings({ water: "Big Soddy", today: "2027-01-08", from: "2027-01-08", to: "2027-01-09" });
assert.equal(w1.waters[0].scheduled[0].date, "2027-01-03");
assert.ok(!F.stockings({ water: "Big Soddy", today: "2027-01-09" }).waters[0].scheduled.some((d) => d.date === "2027-01-03"));
const ev = [{ day: "2026-12-21", county: "Rabun", water: "Chattooga DH", w: null }];
assert.equal(F.stockings({ state: "GA", county: "Rabun", events: ev }).georgia_reported.length, 1);
assert.equal(F.stockings({ state: "GA", from: "2027-01-01", to: "2027-02-01", events: ev }).total, 0);
ok("stocking dates: near a town, by county, with week-of dates and Georgia's reports");

/* ---------- every tool ---------- */
const base = "https://tvangler.com", now = Date.parse("2026-12-30T15:00:00Z"), T = (name, a = {}) => callTool(name, a, { base, now });
spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"], { encoding: "utf8" });
const cal = await T("find_trout_stocking", { county: "Monroe", state: "TN" }); assert.equal(cal.calendar, base + "/stocking/calendar?for=Monroe%20County&utm_source=mcp&utm_medium=assistant"); assert.equal(cal.box_for_websites, base + "/stocking/box?utm_source=mcp&utm_medium=assistant");
const setup = await import("../lib/db.js"); await setup.ensureSchema();
await setup.q("insert into users (id, name, at) values ('u1', 'Secret Name', $1), ('u2', 'Other Name', $1)", [now]);
await setup.q("insert into forum_threads (id, category, title, body, author_id, author_name, at, last_at, replies) values ('t1abc', 'flies', 'Midges on the Clinch', 'What size zebra midge?', 'u1', 'Secret Name', $1, $1, 1)", [now]);
await setup.q("insert into forum_posts (id, thread_id, body, author_id, author_name, at) values ('p1', 't1abc', 'Size 22, always 100% of the time', 'u2', 'Other Name', $1)", [now]);
await setup.q("insert into forum_threads (id, category, title, body, author_id, author_name, at, last_at, replies, hidden) values ('t2abc', 'flies', 'Hidden midges', 'x', 'u1', 'Secret Name', $1, $1, 0, true)", [now]);
const calls = [["plan_a_trip", { where: "Crossville, TN", date: "2027-01-09" }], ["find_trout_stocking", { near: "Smoky Mountains" }], ["pick_flies", { river: "South Holston", date: "2027-04-10" }], ["river_guide", { river: "Hiwassee" }], ["area_guide", { area: "Cumberland Plateau" }], ["find_shops_and_guides", { near: "Asheville, NC" }],
  ["search_forum", { query: "zebra midge" }], ["read_forum_thread", { thread: "https://tvangler.com/forum/t/midges-on-the-clinch-t1abc" }], ["fly_board", {}], ["trout_species", { query: "brook" }], ["master_angler", { species: "brown trout", inches: 25.5 }], ["hunting_seasons", { bird: "sandhill crane", date: "2027-01-05" }], ["dove_fields", { near: "Dunlap, TN" }], ["fishing_events", { state: "TN", kind: "festivals" }], ["three_state_challenge", {}], ["find_river", { name: "madison river", state: "MT" }]];
const got = {};
const tagged = (v) => (Array.isArray(v) ? v.every(tagged) : v && typeof v === "object" ? Object.entries(v).every(([k, x]) => (k === "page" ? /^https?:\/\/[^?#]+\?utm_source=mcp&utm_medium=assistant(#[^?]+)?$/.test(x) : tagged(x))) : true);
for (const [name, a] of calls) { got[name] = await T(name, a); assert.ok(got[name].page.startsWith(base + "/"), name); assert.ok(tagged(got[name]), name + ": visits from its links can be counted"); assert.ok(!JSON.stringify(got[name]).includes("Name\""), name); }
assert.deepEqual(TOOL_LIST.map((t) => t.name).filter((x) => !got[x]), ["fishing_news"]);   // that one reads other sites' feeds
{ const real = globalThis.fetch; globalThis.fetch = async () => { throw new Error("offline"); };   // the lists are ours, so they come back even when every feed is down
  try { const r = await T("fishing_news", { query: "coggins" }); assert.deepEqual(r.to_follow.map((x) => [x.name, x.kind]), [["The Contender", "blog or magazine"]]); assert.ok((await T("fishing_news")).to_follow.length > 5); } finally { globalThis.fetch = real; } }
assert.ok(Array.isArray(got.plan_a_trip.special_seasons_on_that_date) && got.river_guide.special_seasons_now.every((x) => x.rule && x.url));
assert.ok(got.plan_a_trip.rivers[0].flies.picks.length >= 2 && got.plan_a_trip.fly_shops && /wade/.test(got.plan_a_trip.check_first));
assert.equal(got.search_forum.threads.length, 1);
assert.equal((await T("search_forum", { query: "midges" })).threads.length, 1, "a hidden thread stays hidden");
assert.equal((await T("search_forum", { query: "100%" })).threads.length, 1);
assert.equal((await T("search_forum", { query: "10_%" })).threads.length, 0, "wildcards are plain characters");
assert.ok(!JSON.stringify(got.read_forum_thread).includes("Secret"), "no names of people");
assert.deepEqual(got.fishing_events.events.map((e) => [e.starts, e.town, e.state]), [["2027-01-15", "Lebanon", "TN"]]); assert.equal((await T("fishing_events", { from: "2027-03-14", to: "2027-03-17" })).matches, 2); {
  const near = await T("fishing_events", { near: "Chattanooga, TN", kind: "festivals", from: "2027-01-01" }), mi = near.events.map((e) => e.miles);
  assert.ok(near.events[0].town === "Blue Ridge" && near.events[0].size === "town festival" && mi.every((m, i) => !i || mi[i - 1] <= m)); assert.ok((await T("fishing_events", { near: "Chattanooga, TN", within_miles: 60 })).events.every((e) => e.miles <= 60));
  assert.ok((await T("fishing_events", { kind: "big_shows" })).events.every((e) => e.size === "big show"));
}
assert.equal(got.master_angler.species[0].your_fish_counts, false);
assert.match(got.hunting_seasons.status, /^Open today, through January 31, 2027/); assert.match(got.hunting_seasons.applications, /closed September 30, 2026/);
assert.equal((await T("hunting_seasons")).birds.length, 4); assert.equal((await T("hunting_seasons", { bird: "teal" })).bird, "Duck"); assert.match((await T("hunting_seasons", { bird: "mourning doves", date: "2026-11-15" })).status, /Opens December 8, 2026/);
assert.deepEqual([got.three_state_challenge.now, got.three_state_challenge.finished, got.three_state_challenge.first_place_open], ["not started", 0, true]);
assert.ok(got.find_river.rivers[0].name === "Madison River" && got.find_river.rivers[0].well_known && got.find_river.page.startsWith(base + "/us-cast-map?"));
const near = await T("find_river", { lat: 35.36, lon: -84.3, limit: 3 }), tn = await T("find_river", { state: "TN", limit: 5 }), away = await T("fly_board", { state: "MT" });
assert.ok(near.rivers.length === 3 && near.rivers.every((r, i) => !i || r.miles >= near.rivers[i - 1].miles) && near.rivers[0].miles < 15);
assert.ok(tn.rivers.every((r) => r.state === "TN" && r.well_known) && tn.rivers.some((r) => r.page) && tn.page.startsWith(base + "/cast-map?") && away.page.startsWith(base + "/us-fly-board?"));
await setup.q("insert into cast_trips (id, user_id, river, day, at) values ('c1', 'u1', 'mt.madison-river', '2027-02-01', $1)", [now]);
assert.deepEqual(await T("find_river", { name: "madison river", state: "MT" }), got.find_river, "who is on the map never shows");
assert.equal(globalThis.window, undefined);
for (const [name, a, re] of [["plan_a_trip", { where: "Mars", date: "2027-01-01" }, /isn't a town/], ["plan_a_trip", { where: "Crossville" }, /needs date/], ["find_trout_stocking", {}, /at least one/], ["find_trout_stocking", { state: "VA" }, /TN, NC or GA/], ["find_trout_stocking", { from: "2027-02-30" }, /date like/], ["pick_flies", { river: "Madison" }, /pages for these rivers/], ["dove_fields", { nope: 1 }, /doesn't take nope/], ["find_river", {}, /at least one/], ["find_river", { lat: 40 }, /go together/], ["find_river", { state: "ZZ" }, /two letters/], ["hunting_seasons", { bird: "turkey" }, /another bird or state/]]) await assert.rejects(T(name, a), re, name);
ok("every tool answers with a page link, and a bad question gets a plain correction");

/* ---------- over HTTP ---------- */
const PORT = 4871, site = `http://localhost:${PORT}`;
const srv = spawn(process.execPath, ["tests/dev-server.mjs"], { env: { ...process.env, PORT }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => srv.stdout.on("data", (d) => /ready/.test(d) && r()));
try {
  const V = "2026-07-28", M = "io.modelcontextprotocol/", meta = { [M + "protocolVersion"]: V, [M + "clientInfo"]: { name: "test", version: "1" }, [M + "clientCapabilities"]: {} };
  const post = async (body, headers = {}) => { const r = await fetch(site + "/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }); const t = await r.text(); return { status: r.status, type: r.headers.get("content-type"), h: r.headers, body: t ? JSON.parse(t) : null }; };
  const modern = (method, params = {}, h = {}) => post({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: meta } }, { "mcp-protocol-version": V, "mcp-method": method, ...(params.name ? { "mcp-name": params.name } : {}), ...h });

  let r = await modern("server/discover");
  assert.equal(r.status, 200); assert.ok(r.body.result.supportedVersions.includes(V)); assert.equal(r.body.result.resultType, "complete"); assert.equal(r.body.result.cacheScope, "public"); assert.ok(r.body.result._meta[M + "serverInfo"].name);
  r = await modern("tools/list");
  assert.equal(r.body.result.tools.length, 17); assert.ok(r.body.result.ttlMs > 0);
  for (const t of r.body.result.tools) { assert.equal(t.inputSchema.type, "object"); assert.ok(t.annotations.readOnlyHint && t.description.length > 60); }
  r = await modern("tools/call", { name: "pick_flies", arguments: { river: "Clinch", date: "2027-04-10" } });
  assert.equal(r.body.result.isError, false); assert.equal(r.body.result.structuredContent.river, "Clinch River"); assert.deepEqual(JSON.parse(r.body.result.content[0].text), r.body.result.structuredContent);
  r = await modern("tools/call", { name: "pick_flies", arguments: { river: "Madison" } }); assert.equal(r.status, 200); assert.equal(r.body.result.isError, true);
  assert.equal((await modern("tools/call", { name: "pick_flies" }, { "mcp-name": "=?base64?cGlja19mbGllcw==?=" })).status, 200);
  for (const [method, params, h, status, code] of [["tools/list", {}, { "mcp-method": "tools/call" }, 400, -32020], ["tools/call", { name: "pick_flies" }, { "mcp-name": "other" }, 400, -32020], ["tools/list", {}, { "mcp-protocol-version": "2025-11-25" }, 400, -32020], ["nope", {}, {}, 404, -32601], ["tools/call", { name: "nope" }, {}, 400, -32602]]) {
    r = await modern(method, params, h); assert.equal(r.status, status, method); assert.equal(r.body.error.code, code);
  }
  r = await post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: { ...meta, [M + "protocolVersion"]: "2099-01-01" } } }, { "mcp-protocol-version": "2099-01-01", "mcp-method": "tools/list" });
  assert.equal(r.status, 400); assert.equal(r.body.error.code, -32022); assert.ok(r.body.error.data.supported.includes(V));
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "server/discover" }, { "mcp-protocol-version": V })).body.error.code, -32602);
  ok("MCP 2026-07-28: discover, list, call, and each refusal the spec asks for");

  r = await post({ jsonrpc: "2.0", id: "a", method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
  assert.equal(r.body.result.protocolVersion, "2025-06-18"); assert.ok(r.body.result.serverInfo.name && !r.body.result.resultType);
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } })).body.result.protocolVersion, "2025-11-25");
  r = await post({ jsonrpc: "2.0", method: "notifications/initialized" }, { "mcp-protocol-version": "2025-06-18" }); assert.equal(r.status, 202); assert.equal(r.body, null);
  assert.deepEqual((await post({ jsonrpc: "2.0", id: 2, method: "ping" })).body.result, {});
  assert.equal((await post({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "area_guide", arguments: { area: "North Georgia" } } }, { "mcp-protocol-version": "2025-06-18" })).body.result.structuredContent.area, "North Georgia");
  ok("the older handshake works too");

  assert.equal((await post("{nope")).body.error.code, -32700);
  assert.equal((await post([{ jsonrpc: "2.0", id: 1, method: "ping" }])).status, 400);
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "not a url" })).status, 403);
  r = await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "https://claude.ai" }); assert.equal(r.h.get("access-control-allow-origin"), "*");
  const opt = await fetch(site + "/mcp", { method: "OPTIONS" }); assert.equal(opt.status, 204); assert.match(opt.headers.get("access-control-allow-headers"), /Mcp-Name/);
  const get = await fetch(site + "/mcp", { headers: { accept: "text/event-stream" } }); assert.equal(get.status, 405); assert.match(get.headers.get("allow"), /POST/);
  const human = await fetch(site + "/mcp", { headers: { accept: "text/html" } }), htm = await human.text(); assert.equal(human.status, 200); assert.ok(htm.includes("<h1>Use our tools in your AI assistant</h1>") && htm.includes("plan_a_trip"));
  for (const accept of ["*/*", "text/plain"]) assert.equal((await fetch(site + "/mcp", { headers: { accept } })).status, 200, "a crawler gets the page");
  assert.equal((await fetch(site + "/mcp", { method: "DELETE" })).status, 405);
  let last; for (let i = 0; i < 310; i++) last = await post({ jsonrpc: "2.0", id: i, method: "tools/call", params: { name: "master_angler", arguments: {} } }, { "x-forwarded-for": "9.9.9.9" });
  assert.equal(last.body.result.isError, true); assert.match(last.body.result.content[0].text, /more than 300/);
  ok("bad bodies, odd origins, browsers and runaway loops are handled");

  /* ---------- files ---------- */
  const J = async (p) => { const x = await fetch(site + p); assert.equal(x.status, 200, p); assert.equal(x.headers.get("access-control-allow-origin"), "*", p); return x; };
  const data = await (await J("/data/trout-stocking.json")).json(); assert.equal(data.waters.length, 141 + 33 + 86); assert.equal(data.sources.length, 3);
  const csv = (await (await J("/data/trout-stocking.csv")).text()).trim().split("\r\n"); assert.equal(csv[0], "date,date_kind,state,county,water,program,status,lat,lon"); assert.ok(csv.length > 500);
  assert.equal((await (await J("/data/river-hatches.json")).json()).rivers.length, F.HOME_RIVERS.length);
  const fe = await (await J("/data/fishing-events.json")).json(); assert.ok(Array.isArray(fe.events) && fe.checked_on);
  assert.match(await (await fetch(site + "/llms.txt")).text(), /## Festivals and film nights/); assert.match(await (await fetch(site + "/feed.xml")).text(), /Festival: FLOW Fest Expo, Asheville, NC/);
  assert.equal((await fetch(site + "/data/users.json")).status, 404);
  const atom = await (await J("/feed.xml")).text(); assert.ok(atom.startsWith("<?xml") && atom.includes("Forum: Midges on the Clinch") && !atom.includes("Hidden midges") && !atom.includes("Secret Name"));
  const card = await (await J("/.well-known/mcp/server-card.json")).json(); assert.equal(card.tools.length, 17); assert.equal(card.transport.endpoint, "/mcp");
  assert.equal((await (await J("/.well-known/mcp")).json()).endpoints[0].url, site + "/mcp");
  assert.ok((await (await J("/.well-known/api-catalog")).json()).linkset.length);
  for (const s of ["tennessee", "north-carolina", "georgia"]) { const h = await (await fetch(`${site}/stocking/${s}`)).text(), ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(h)[1])["@graph"].find((g) => g["@type"] === "Dataset"); assert.ok(ld.description.length > 50 && ld.distribution.length === 2 && ld.temporalCoverage, s); }
  const llms = await (await fetch(site + "/llms.txt")).text(); assert.ok(llms.includes("/mcp") && llms.includes("/feed.xml"));
  ok("open data, feed, discovery files and dataset markup");

  /* ---------- area pages ---------- */
  const hub = await (await fetch(site + "/fishing")).text(), map = await (await fetch(site + "/sitemap.xml")).text();
  for (const a of AREAS) {
    const x = await fetch(`${site}/fishing/${a.slug}`), h = await x.text(); assert.equal(x.status, 200, a.slug);
    assert.ok(h.includes(`<h1>${a.title}</h1>`) && h.includes(`<link rel="canonical" href="${site}/fishing/${a.slug}">`) && h.includes("What to fish in") && h.includes("<h2>Every stocked water</h2>") && h.includes("<h2>Fly shops</h2>") && h.includes("<h2>Guides</h2>"), a.slug);
    for (const [t] of a.rules) assert.ok(h.includes(t.replace(/'/g, "&#39;")), t);
    assert.ok(!/undefined|NaN|\[object/.test(h.replace(/<script[\s\S]*?<\/script>/g, "")), a.slug);
    assert.ok(hub.includes(`/fishing/${a.slug}"`) && map.includes(`/fishing/${a.slug}</loc>`), a.slug);
    JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(h)[1]);
  }
  assert.equal((await fetch(site + "/fishing/ohio")).status, 404);
  const home = await (await fetch(site + "/")).text(); assert.ok(!home.includes(`href="/fishing"`), "the home page stays as it was"); assert.ok(hub.includes(`<a href="/fishing">Fishing by Area</a>`), "the footer has it");
  ok("a page for each area, in the hub and the sitemap");
} finally { srv.kill(); }
console.log(`${n} groups passed`);
process.exit(0);
