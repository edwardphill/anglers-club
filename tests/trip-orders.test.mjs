// Trip orders (lib/trip-orders.js) against a real Postgres: nobody but the admin can order until selling is on, only Stripe can say
// an order was paid, each side can do only its own steps in order, a site isn't sent without its checks and code, there is one round of changes, and orders stay private.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/trip-orders.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
import { PLAN } from "../lib/trip-plan.js";
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "boss@example.com";
for (const k of ["STRIPE_SECRET_KEY", "TRIP_SALES", "VERCEL_ENV"]) delete process.env[k];
const [api, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", s], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
sql("drop schema public cascade; create schema public;");
const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": "10.1.1.1", host: "shop.example" } }, res);
});
const GET = (token, query = {}) => call(api, { query: { on: "trips", ...query }, token }), POST = (body, token) => call(api, { method: "POST", query: { on: "trips" }, body, token });
const google = async (sub) => (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) } })).body.token;
const boss = await google("boss"), ann = await google("ann"), bob = await google("bob"), guest = (await call(auth, { method: "POST", body: { type: "guest", name: "Gus" } })).body.token;
const good = async (body, token, status) => { const r = await POST(body, token); assert.equal(r.status, 200, JSON.stringify(r.body)); if (status) assert.equal(r.body.orders.find((o) => o.id === body.id).status, status); return r.body; };
const bad = async (code, body, token) => { const r = await POST(body, token); assert.equal(r.status, code, JSON.stringify([body, r.body])); return r.body.error; };
const ahead = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10), START = { op: "start", region: "Upper Delaware", starts: ahead(30), ends: ahead(33) };

let r = await GET(); assert.deepEqual([r.body.open, r.body.price, r.body.orders], [false, "", []]);
for (const t of [undefined, guest, ann]) assert.ok([401, 403].includes((await POST(START, t)).status));
assert.equal((await GET(ann)).body.open, false); r = await GET(boss); assert.deepEqual([r.body.open, r.body.trial, r.body.price], [true, true, "$" + PLAN.cents / 100]);
assert.equal(sql("select count(*) from trip_orders"), "0"); ok("until selling is on only the admin can order, and nobody else is shown the price");
{ // every one of the four switches is needed
  const set = (sale, env, key, prices) => { process.env.TRIP_SALES = sale; process.env.VERCEL_ENV = env; process.env.STRIPE_SECRET_KEY = key; PLAN.priceSet = prices; };
  for (const x of [["off", "production", "sk_live_x", true], ["live", "preview", "sk_live_x", true], ["live", "production", "sk_test_x", true], ["live", "production", "", true], ["live", "production", "sk_live_x", false]]) { set(...x); assert.equal((await GET(ann)).body.open, false, String(x)); assert.equal((await POST(START, ann)).status, 403, String(x)); }
  for (const k of ["STRIPE_SECRET_KEY", "TRIP_SALES", "VERCEL_ENV"]) delete process.env[k]; PLAN.priceSet = false; ok("real orders need the switch, the live site, a live key and a settled price, all four");
}
const html = [(await call(page, { query: { kind: "triporder" } })).body, (await call(page, { query: { kind: "tripdesk" } })).body];
for (const h of html) assert.match(h, /noindex/);

// The trial run, all the way through. The admin is both sides of it.
await bad(400, { ...START, region: " " }, boss); for (const x of [{ starts: "" }, { starts: "2026-02-31" }, { starts: ahead(-3) }, { ends: ahead(29) }, { ends: ahead(200) }, { starts: ahead(900), ends: "" }]) await bad(400, { ...START, ...x }, boss);
const id = (await good(START, boss)).url.split("pay=")[1]; assert.match(id, /^r[0-9a-f]{32}$/);
assert.equal((await GET(boss)).body.orders.length, 0); await bad(404, { op: "pretend-pay", id }, ann); await bad(409, { ...START, op: "details", id, rivers: "a", look: "pick" }, boss);
await good({ op: "pretend-pay", id }, boss, "paid"); await bad(409, { op: "pretend-pay", id }, boss); ok("starting an order isn't paying for it, and paying works once");
const D = { ...START, op: "details", id, rivers: "West Branch\nEast Branch, Beaverkill\n\nWest Branch", name: "Hancock Trout", look: "lakes", notes: "June 5" };
await bad(400, { ...D, rivers: " \n" }, boss); await bad(400, { ...D, look: "toString" }, boss);
r = await good(D, boss, "queued"); assert.deepEqual(r.orders[0].details.rivers, ["West Branch", "East Branch", "Beaverkill"]); assert.equal(r.orders[0].turn, "us");
await good({ ...D, name: "Hancock" }, boss, "queued"); await good({ op: "begin", id }, boss, "building"); await bad(409, D, boss); ok("answers can change until building starts");
const SEND = { op: "send", id, url: "https://hancock.example/", code: "loon-22", rules: true, dates: true, phone: true };
for (const k of ["rules", "dates", "phone"]) await bad(400, { ...SEND, [k]: "yes" }, boss);
for (const url of ["http://x.com", "javascript:alert(1)", "copy", "https://a:b@x.com/"]) await bad(400, { ...SEND, url }, boss);
for (const code of ["", "abc", "two words", "<b>loon"]) await bad(400, { ...SEND, code }, boss);
await bad(409, { op: "approve", id }, boss); assert.equal((await GET(boss)).body.orders[0].code, ""); r = await good(SEND, boss, "review"); assert.deepEqual([r.orders[0].site, r.orders[0].code], [SEND.url, "loon-22"]); ok("a buyer never gets a site that wasn't checked or has no code");
await bad(400, { op: "changes", id, text: " " }, boss); await good({ op: "changes", id, text: "Bigger loon" }, boss, "changes"); await bad(409, { op: "approve", id }, boss); await good(SEND, boss, "review");
assert.match(await bad(409, { op: "changes", id, text: "One more" }, boss), /already used/); r = await good({ op: "approve", id }, boss, "live"); assert.equal(r.orders[0].turn, ""); assert.equal(r.orders[0].until.slice(0, 4), String(Number(START.ends.slice(0, 4)) + PLAN.months / 12)); await bad(409, { op: "approve", id }, boss);
ok("one round of changes, then it's up, for the time they paid for"); await good({ op: "cancel", id }, boss, "canceled"); r = (await GET(boss)).body.orders[0]; assert.deepEqual([r.site, r.code], ["", ""]); ok("a site that's taken down stops showing its address");

// Stripe, played by a stub, with selling on.
const real = globalThis.fetch, sent = []; let s = {}, down = false;
globalThis.fetch = async (url, o = {}) => { if (down) throw new Error("down"); sent.push([String(url), o]); if (o.method === "POST") { const f = new URLSearchParams(o.body); s = { id: "cs_1", url: "https://checkout.stripe.com/c/pay/cs_1", livemode: true, payment_status: "unpaid", payment_intent: "pi_1", amount_total: Number(f.get("line_items[0][price_data][unit_amount]")), client_reference_id: f.get("client_reference_id") }; } return new Response(JSON.stringify(s)); };
Object.assign(process.env, { TRIP_SALES: "live", VERCEL_ENV: "production", STRIPE_SECRET_KEY: "sk_live_x" }); PLAN.priceSet = true;
r = await GET(); assert.deepEqual([r.body.open, r.body.trial, r.body.price], [true, false, "$" + PLAN.cents / 100]); assert.equal((await POST(START, guest)).status, 401);
r = await good({ ...START, price: 1, cents: 1 }, ann); assert.equal(r.url, s.url); const f = new URLSearchParams(sent[0][1].body), a = s.client_reference_id;
assert.deepEqual([f.get("mode"), f.get("line_items[0][price_data][unit_amount]"), f.get("customer_email"), f.get("success_url")], ["payment", String(PLAN.cents), "ann@example.com", "https://shop.example/trip-site/order?paid=" + a]);
await bad(400, { op: "pretend-pay", id: a }, ann); assert.equal((await GET(ann)).body.orders.length, 0); ok("a real order goes to Stripe at our price, and coming back without paying opens nothing");
s.payment_status = "paid"; for (const [k, v] of [["client_reference_id", "x"], ["livemode", false], ["amount_total", 1]]) { const was = s[k]; s[k] = v; assert.equal((await GET(ann)).body.orders.length, 0, k); s[k] = was; }
down = true; assert.equal((await GET(ann)).status, 200); assert.equal((await POST(START, ann)).status, 503); down = false;
r = (await GET(boss, { desk: "1" })).body.orders.find((o) => o.id === a); assert.deepEqual([r.status, r.email, r.payment, r.trial], ["paid", "ann@example.com", "pi_1", false]); ok("only Stripe's word for this order and this amount counts, and the desk finds a payment whose buyer never came back");
assert.equal((await GET(ann)).body.orders[0].id, a); assert.ok(!("email" in (await GET(ann)).body.orders[0])); assert.equal((await GET(bob)).body.orders.length, 0);
for (const op of ["details", "approve", "changes"]) await bad(404, { op, id: a }, bob);
for (const op of ["begin", "send", "cancel"]) await bad(403, { op, id: a }, ann);
await bad(400, { op: "constructor", id: a }, ann); assert.equal((await GET(ann, { desk: "1" })).status, 403); assert.equal((await GET(undefined, { desk: "1" })).status, 401); ok("orders are private, and buyers can't do the admin's steps");
sql(`update trip_orders set starts = '2026-01-02', ends = '2026-01-04' where id = '${a}'`); await good({ ...D, id: a, starts: ahead(-3), ends: ahead(1) }, ann, "queued"); assert.equal((await call(auth, { token: boss })).body.orders, 1); assert.ok(!("orders" in (await call(auth, { token: ann })).body)); await good({ op: "cancel", id: a }, boss); assert.equal((await call(auth, { token: boss })).body.orders, 0); await bad(409, { ...D, id: a }, ann); ok("the admin's menu counts what's waiting on them, and a stopped order stays stopped");
sql("delete from users where email = 'ann@example.com'"); assert.equal(sql(`select email from trip_orders where id = '${a}'`), "ann@example.com"); ok("a deleted account leaves the record of the sale");
globalThis.fetch = real; console.log("trip-orders: ok"); process.exit(0);
