// The Fly Board end to end against a real Postgres: pinning, the rules, the photo check, waiting photos, reports, the admin, the pages.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/board.test.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks;
process.env.ADMIN_EMAILS = "admin@example.com"; process.env.ANTHROPIC_API_KEY = "test";
const psql = (sql) => spawnSync("psql", [...conn, "-qtAc", sql], { encoding: "utf8" }).stdout.trim();
let says = "OK", asked = 0;
globalThis.fetch = async () => { asked++; if (says === "down") throw new Error("down"); return { ok: true, json: async () => ({ content: [{ type: "text", text: says }] }) }; };
const [board, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const call = (h, { method = "GET", query = {}, body, token, ip = "10.0.0.1" } = {}) => new Promise((resolve) => {
  const headers = {}, res = { statusCode: 200, setHeader(k, v) { headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b, headers }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": ip, host: "test.example" } }, res);
});
const on = { on: "board" };
const B = (body, token, ip) => call(board, { method: "POST", query: on, body, token, ip }), ME = (token) => call(board, { query: { ...on, op: "me" }, token });
const PIC = (id, token) => call(board, { query: { ...on, photo: id + ".jpg" }, token }), PAGE = (kind, x = {}) => call(page, { query: { kind, ...x } });
const guest = async (name) => (await call(auth, { method: "POST", ip: "10.9." + name.length + "." + name.charCodeAt(0), body: { type: "guest", name } })).body;
spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"]);
// A tiny JPEG with a location block in it, to prove the block is dropped.
const plain = readFileSync(new URL("../public/board/cork.jpg", import.meta.url));
const exif = Buffer.concat([Buffer.from([0xff, 0xe1, 0, 18]), Buffer.from("Exif\0\0GPSSECRET!")]);
const photo = Buffer.concat([plain.subarray(0, 2), exif, plain.subarray(2)]).toString("base64");
const good = { op: "pin", photo, fish: "Brown trout", inches: "21.5", river: "caney fork river", date: "2026-11-14", fly: "Zebra midge, #18", hand: 2 };
let n = 0; const ok = (s) => console.log("ok", ++n, s);

let r = await PAGE("board"); assert.equal(r.status, 200); assert.match(r.body, /<h1>The Fly Board<\/h1>/); assert.match(r.body, /Be the first/); ok("an empty board invites the first photo");
r = await B(good); assert.equal(r.status, 401); assert.equal(asked, 0); ok("pinning needs a name");
const ann = await guest("Ann"), bo = await guest("Bobby"), cy = await guest("Cyrus1"), di = await guest("Dianne12");
for (const bad of [{ name: "www.spam.com" }, { date: "nope" }, { date: "2026-02-31" }, { date: "2999-01-01" }, { inches: "900" }, { inches: "big" }, { fly: "see www.spam.com" }, { river: "spam.com" }, { photo: "" }, { photo: "bm90IGEganBlZw==" }, { photo: "<x>" }]) {
  r = await B({ ...good, ...bad }, ann.token); assert.ok(r.status >= 400 && r.status < 500, JSON.stringify(bad) + r.status);
}
assert.equal(asked, 0); ok("bad dates and lengths, links and files that aren't photos are refused before the check runs");
r = await B({ ...good, website: "x" }, ann.token); assert.equal(r.status, 200); assert.equal(psql("select count(*) from board_pins"), "0"); ok("a bot that fills the hidden field gets a quiet success");

r = await B(good, ann.token); assert.equal(r.body.status, "live"); const id = r.body.url.split("/").pop();
r = await PIC(id); assert.equal(r.status, 200); assert.equal(r.headers["content-type"], "image/jpeg"); assert.ok(!r.body.includes("GPSSECRET")); ok("a photo that passes goes up, with its location data gone");
r = await PAGE("board"); for (const s of ["Ann", "21.5&quot; Brown trout", "11/14/26", "Zebra midge, #18", "ink h2", `/fly-board/photo/${id}.jpg`]) assert.ok(r.body.includes(s), s);
r = await PAGE("boardpin", { id }); assert.equal(r.status, 200); assert.ok(r.body.includes(`og:image" content="https://test.example/fly-board/photo/${id}.jpg`) && r.body.includes('href="/rivers/caney-fork"')); ok("the print has the name, fish, river, date and fly, and its own page to share");
assert.ok((await PAGE("sitemap")).body.includes("/fly-board/" + id) && (await PAGE("llms")).body.includes("/fly-board)")); ok("the sitemap and llms.txt list it");

r = await B({ op: "pin", photo, name: "" }, cy.token); assert.equal(r.body.status, "live"); const bare = r.body.url.split("/").pop();
r = await PAGE("board"); assert.ok(r.body.includes("/fly-board/" + bare) && !/undefined|null|NaN|Invalid/.test(r.body.split('class="wall"')[1])); assert.ok(r.body.includes('<span class="ink h0"></span>'));
r = await PAGE("boardpin", { id: bare }); assert.equal(r.status, 200); assert.ok(r.body.includes("A catch") && !/undefined|NaN|Invalid Date|creditText/.test(r.body)); assert.equal((await PAGE("sitemap")).status, 200);
r = await B({ op: "pin", photo, name: "Cy", river: "Elk River" }, cy.token); r = await PAGE("boardpin", { id: r.body.url.split("/").pop() }); assert.ok(r.body.includes("<b>Cy</b><span>Elk River, TN</span></span>")); ok("a photo is enough on its own, and any line can be left off");
says = "HOLD"; r = await B({ ...good, fly: "<script>alert(1)</script>" }, bo.token); assert.equal(r.body.status, "held"); const held = r.body.url.split("/").pop();
assert.equal((await PIC(held)).status, 404); assert.equal((await PIC(held, ann.token)).status, 404); r = await PIC(held, bo.token); assert.equal(r.status, 200); assert.match(r.headers["cache-control"], /no-store/);
assert.equal((await PAGE("boardpin", { id: held })).status, 404); assert.ok(!(await PAGE("board")).body.includes(held)); ok("a photo the check doubts waits, and only its owner can see it");
for (const s of ["down", "OK but HOLD", ""]) { says = s; r = await B(good, cy.token); assert.equal(r.body.status, "held", s); }
const key = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY; r = await B(good, cy.token); assert.equal(r.body.status, "held"); process.env.ANTHROPIC_API_KEY = key; ok("if the check is down, unclear or not set up, the photo waits");
const admin = (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub: "a", email: "admin@example.com", name: "Ed" }) } })).body, fake = await guest("Boss");
assert.equal((await B({ op: "approve", id: held }, fake.token)).status, 403); assert.equal((await ME(fake.token)).body.held.length, 0); assert.equal((await ME(admin.token)).body.held.length, 5);
assert.equal((await PIC(held, admin.token)).status, 200); assert.equal((await B({ op: "approve", id: held }, admin.token)).status, 200);
r = await PAGE("board"); assert.ok(r.body.includes("&lt;script&gt;alert(1)") && !r.body.includes("<script>alert(1)")); ok("only the admin can put a waiting photo up, and its words are escaped");

for (const [u, ip] of [[bo, "10.77.0.1"], [bo, "10.77.0.1"], [cy, "10.77.0.2"], [admin, "10.77.0.2"]]) await B({ op: "report", id }, u.token, ip); assert.ok((await PAGE("board")).body.includes(id)); assert.equal((await B({ op: "report", id }, ann.token)).status, 400);
r = await B({ op: "report", id }, di.token, "10.77.1.1"); assert.equal(r.body.hidden, true); assert.ok(!(await PAGE("board")).body.includes(id)); assert.equal((await PIC(id)).status, 404); ok("three different people reporting a photo takes it off the board");
await B({ op: "approve", id }, admin.token); assert.equal((await B({ op: "remove", id }, bo.token)).status, 403); assert.equal((await B({ op: "remove", id }, ann.token)).status, 200); assert.equal(psql(`select count(*) from board_pins where id='${id}'`), "0"); ok("people can take down their own photos and nobody else's, and it is deleted");
says = "OK"; for (let i = 0; i < 7; i++) assert.equal((await B({ ...good, inches: String(10 + i) }, ann.token)).status, 200, String(i)); assert.equal((await B(good, ann.token)).status, 429); ok("eight photos a day for each name");
r = await PAGE("board", { sort: "big" }); assert.ok(r.body.indexOf('16&quot;') < r.body.indexOf('10&quot;') && /noindex/.test(r.body)); ok("Biggest sorts by length");
assert.equal(psql("select relrowsecurity from pg_class where relname='board_pins'"), "t"); ok("the table has row-level security");

// Flyers: things for sale and events among the photos, and the messages about them.
const { scatter, today } = await import("../lib/flyers.js");
const day = (n) => new Date(Date.parse(today()) + n * 86400e3).toISOString().slice(0, 10), google = async (sub) => (await call(auth, { method: "POST", ip: "10.8.0." + sub.length, body: { type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) } })).body;
const sale = { op: "flyer", kind: "sale", title: "Drift boat, 16 ft", price: "$4,500 OBO", place: "Chattanooga", body: "Oars and trailer.\nNo leaks." }, event = { op: "flyer", kind: "event", title: "Fly tying night", starts: day(3), time: "6 pm" };
const seller = await google("seller"), buyer = await guest("Buyer77"), idOf = (r) => r.body.url.split("/").pop();
assert.equal((await B(sale)).status, 401); assert.equal((await B(sale, ann.token)).status, 403); ok("a flyer needs a Google account");
for (const bad of [{ kind: "x" }, { title: "" }, { body: "see www.spam.com" }, { body: "me@example.com" }, { photo: "bm90IGEganBlZw==" }]) assert.equal(Math.floor((await B({ ...sale, ...bad }, seller.token)).status / 100), 4, JSON.stringify(bad));
for (const bad of [{ starts: "2026-02-31" }, { starts: day(-3) }, { ends: day(1) }, { starts: "", ends: day(1) }]) assert.equal((await B({ ...event, ...bad }, seller.token)).status, 400, JSON.stringify(bad));
says = "OK"; r = await B(sale, seller.token); assert.equal(r.body.status, "live"); const boat = idOf(r); r = await B({ ...event, photo, title: "<b>Tying</b> night" }, seller.token); const night = idOf(r);
r = await PAGE("board"); for (const s of ["Drift boat, 16 ft", "$4,500 OBO", "&lt;b&gt;Tying", "/fly-board/" + boat]) assert.ok(r.body.includes(s), s); assert.ok(!r.body.includes("photo/" + boat));
r = await PAGE("board", { sort: "sale" }); assert.ok(r.body.includes(boat) && !r.body.includes(night) && !/class="ink/.test(r.body)); r = await PAGE("board", { sort: "big" }); assert.ok(!r.body.includes(boat));
r = await PAGE("boardpin", { id: boat }); assert.ok(r.body.includes("Inquire about buying") && r.body.includes("Oars and trailer.\nNo leaks.") && !r.body.includes("seller@example.com")); r = await PAGE("boardpin", { id: night }); assert.ok(r.body.includes("Ask about this event") && r.body.includes('"startDate":"' + day(3))); assert.equal((await PIC(boat)).status, 404); assert.equal((await PIC(night)).status, 200); assert.ok((await PAGE("sitemap")).body.includes(boat)); ok("flyers hang with the photos, have their own page, and never show the poster's email");
says = "HOLD"; r = await B(sale, seller.token); assert.equal(r.body.status, "held"); assert.ok(!(await PAGE("board")).body.includes(idOf(r))); const n0 = asked; r = await B(sale, admin.token, "10.0.0.2"); assert.equal(r.body.status, "live"); assert.equal(asked, n0); says = "OK"; ok("a flyer the check doubts waits, and the admin's own goes straight up");
const q1 = { op: "ask", id: boat, name: "Buyer", contact: "423-555-0100", message: "Still have it?" };
for (const bad of [{ name: "" }, { contact: "call me" }, { contact: "555" }, { message: "" }]) assert.equal((await B({ ...q1, ...bad }, buyer.token)).status, 400, JSON.stringify(bad));
assert.equal((await B({ ...q1, name: "Edward Hill" }, buyer.token)).status, 400); assert.equal((await B({ ...good, name: "TVAngler" }, buyer.token, "10.55.0.1")).status, 400); assert.equal((await B(q1, seller.token)).status, 400); assert.equal((await B({ ...q1, id: bare }, buyer.token)).status, 404); assert.equal((await B(q1, buyer.token)).status, 200);
r = await ME(seller.token); assert.equal(r.body.asks.length, 1); assert.equal(r.body.asks[0].contact, "423-555-0100"); for (const t of [buyer.token, admin.token, undefined]) assert.equal((await ME(t)).body.asks.length, 0); assert.ok(!(await PAGE("boardpin", { id: boat })).body.includes("555-0100"));
const askId = r.body.asks[0].id, count = async (t) => (await call(auth, { token: t })).body.asks; assert.equal(await count(seller.token), 1); await B({ op: "seen", ids: [askId] }, buyer.token); assert.equal(await count(seller.token), 1); await B({ op: "seen", ids: [askId] }, seller.token); assert.equal(await count(seller.token), 0);
assert.equal((await B({ op: "ask-remove", id: askId }, buyer.token)).status, 404); await B({ op: "remove", id: boat }, seller.token); assert.equal(psql("select count(*) from board_inquiries"), "0"); ok("an inquiry reaches only whoever posted the flyer, and goes when the flyer does");
psql(`update board_pins set starts_on = '${day(-4)}' where id = '${night}'`); assert.ok(!(await PAGE("board")).body.includes(night)); r = await PAGE("boardpin", { id: night }); assert.ok(r.body.includes("This event is over") && !r.body.includes("<form novalidate>")); assert.equal((await B({ ...q1, id: night }, buyer.token)).status, 404); ok("an event comes off the board after its last day");
for (const [ph, fl] of [[40, 8], [23, 5], [9, 3], [3, 3], [0, 4], [5, 0], [1, 1]]) for (let d = 0; d < 20; d++) {
  const P = Array.from({ length: ph }, (_, i) => "p" + i), F = Array.from({ length: fl }, (_, i) => "f" + i), o = scatter(P, F, "d" + d);
  assert.equal(new Set(o).size, ph + fl); assert.ok(!o.includes(undefined)); assert.deepEqual(o.filter((x) => x[0] === "p"), P); assert.deepEqual(o, scatter(P, F, "d" + d));
  if (ph >= fl * 2) o.forEach((x, i) => assert.ok(!(x[0] === "f" && o[i + 1]?.[0] === "f"), o.join()));
}
ok("flyers are scattered evenly, never side by side while there are photos enough");
assert.equal(psql("select relrowsecurity from pg_class where relname='board_inquiries'"), "t");

// The US Fly Board: one table, the home board, a second one below it for other states, and a page with everything.
{
  psql("delete from board_pins"); says = "OK";
  const split = async () => { const h = (await PAGE("board")).body, i = h.indexOf('id="us"'); return [h.slice(0, i), h.slice(i)]; }, put = async (x) => { const z = await B({ op: "pin", photo, name: "Bo", ...x }, bo.token, "10.60.0.1"); assert.equal(z.body.status, "live", JSON.stringify(z.body)); return idOf(z); };
  assert.ok((await split())[1].includes("Be the first") && /noindex/.test((await PAGE("usboard")).body) && !(await PAGE("sitemap")).body.includes("/us-fly-board"));
  const mt = await put({ us: true, state: "MT", river: "Madison River", fish: "Brown trout" }), tn = await put({ us: true, state: "TN", river: "Tellico River" }), wv = await put({ us: true, state: "WV", river: "Elk River" }), none = await put({ us: true, river: "Elk River" }), here = await put({}), odd = await put({ state: "MT" }), fake = await put({ us: true, state: "constructor" });
  const [top, low] = await split(), all = (await PAGE("usboard")).body;
  for (const x of [tn, here, odd]) assert.ok(top.includes(x) && !low.includes(x) && all.includes(x), x);
  for (const x of [mt, wv, none, fake]) assert.ok(!top.includes(x) && low.includes(x) && all.includes(x), x);
  assert.ok(low.includes("Madison River, MT") && !/noindex/.test(all) && (await PAGE("sitemap")).body.includes("/us-fly-board")); ok("the home board keeps to the home states, and every other state's pins hang below it and on the US board");
  r = await PAGE("boardpin", { id: wv }); assert.ok(r.body.includes('href="/us-fly-board">US Fly Board') && !r.body.includes("/rivers/elk") && r.body.includes("Elk River, WV")); assert.equal(psql(`select state || river_key from board_pins where id = '${none}'`), ""); ok("a river that shares a name with one of ours isn't taken for it");
  const usl = await google("ussell"), raft = idOf(await B({ ...sale, us: true, state: "ID", title: "Raft", place: "Boise" }, usl.token, "10.61.0.1")), both = idOf(await B({ ...sale, us: true, state: "GA", title: "Canoe", place: "Helen, Georgia" }, usl.token, "10.61.0.1"));
  const [t2, l2] = await split(); assert.ok(!t2.includes(raft) && l2.includes(raft) && l2.includes("Boise, ID") && t2.includes(both) && !t2.includes("Georgia, GA")); ok("flyers follow the same rule and say their state once");
  r = await call(board, { query: { op: "latest" } }); assert.ok(!r.body.pins.some((x) => x.url.includes(raft) || [mt, wv, none, fake].some((i) => x.url.includes(i)))); assert.equal(r.body.us.length, 3); assert.ok(r.body.us.every((u) => [mt, wv, none, fake].some((i) => u.includes(i)))); ok("the front page's own photo is a home one, and the US card shows other states first");
}
console.log("all board checks passed");
