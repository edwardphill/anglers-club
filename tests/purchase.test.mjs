// The Trout Map purchase (lib/purchase.js), against a real Postgres: off unless asked for, never on in production, kept
// apart from the live tables, three free fish, then a payment that only Stripe (or its stand-in) can confirm.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/purchase.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
let n = 0; const ok = (s) => console.log("ok", ++n, s);
// Read once when the module loads, so each setting is tried in its own process.
const on = (env) => spawnSync(process.execPath, ["-e", `import("./lib/db.js").then((m) => console.log(m.PURCHASE_TEST))`], { encoding: "utf8", cwd: new URL("..", import.meta.url), env: { PATH: process.env.PATH, ...env } }).stdout.trim();
assert.deepEqual([on({}), on({ TROUT_PURCHASE: "live" }), on({ TROUT_PURCHASE: "test", VERCEL_ENV: "production" }), on({ TROUT_PURCHASE: "test", VERCEL_ENV: "preview" })], ["false", "false", "false", "true"]);
ok("off unless asked for, and off in production even then");
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(0); }
usePsql(conn);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c", s], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
sql("drop schema if exists purchase_test cascade; drop schema public cascade; create schema public; create table users (id text primary key); insert into users values ('real'); create table catches (id text primary key, user_id text); insert into catches values ('k1', 'real');");
process.env.TROUT_PURCHASE = "test"; delete process.env.VERCEL_ENV; delete process.env.STRIPE_SECRET_KEY; delete process.env.TROUT_PRICE_CENTS;
const [api, auth] = (await Promise.all(["forum", "auth"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": "10.1.1.1", host: "preview.example" } }, res);
});
const GET = (token, query = {}) => call(api, { query: { on: "trout", ...query }, token }), POST = (body, token) => call(api, { method: "POST", query: { on: "trout" }, body, token });
const name = async (x) => (await call(auth, { method: "POST", body: { type: "guest", name: x } })).body.token;
const add = (t) => POST({ op: "add", species: "brown-trout" }, t), three = async (t) => { for (let i = 0; i < 3; i++) assert.equal((await add(t)).status, 200); };
const ann = await name("Ann"), bo = await name("Bo");
assert.deepEqual([(await call(auth)).body.plan.price, (await call(auth)).body.googleClientId], ["$9.99", ""]);
await three(ann); let r = await add(ann); assert.equal(r.status, 402); assert.match(r.body.error, /\$9\.99/);
r = await GET(ann); assert.deepEqual([r.body.catches.length, r.body.plan.used, r.body.plan.paid], [3, 3, false]); ok("three fish are free and the fourth asks for payment");
const k = r.body.catches[0].id; assert.equal((await POST({ op: "edit", id: k, water: "Tellico" }, ann)).status, 200); ok("a full list can still be edited");
r = await POST({ op: "buy", species: "brown-trout" }, ann); const id = r.body.url.split("=")[1]; assert.match(r.body.url, /^\/api\/trout\?checkout=p[0-9a-f]{32}$/);
assert.match(String((await GET(null, { checkout: id })).body), /no money moves/); assert.equal((await GET(null, { checkout: "p0" })).status, 404);
assert.equal((await add(ann)).status, 402); assert.equal((await POST({ op: "pretend-pay", id }, bo)).status, 404); ok("starting a payment unlocks nothing, and nobody else can finish it");
assert.equal((await POST({ op: "pretend-pay", id }, ann)).body.plan.paid, true); assert.equal((await add(ann)).status, 200); assert.equal((await POST({ op: "buy" }, ann)).status, 409); assert.equal((await add(bo)).status, 200); ok("paying unlocks the list, once");
await POST({ op: "start-over" }, ann); r = await GET(ann); assert.deepEqual([r.body.catches.length, r.body.plan.paid], [0, false]); assert.equal((await GET(bo)).body.catches.length, 1); ok("starting over clears only your own list");

// Stripe, played by a stub.
const real = globalThis.fetch, sent = []; let session = {};
globalThis.fetch = async (url, o = {}) => { sent.push([String(url), o]); if (o.method === "POST") { const f = new URLSearchParams(o.body); session = { id: "cs_test_1", url: "https://checkout.stripe.com/c/pay/cs_test_1", livemode: false, payment_status: "unpaid", client_reference_id: f.get("client_reference_id") }; } return new Response(JSON.stringify(session)); };
await three(ann);
process.env.STRIPE_SECRET_KEY = "sk_live_x"; assert.equal((await POST({ op: "buy" }, ann)).status, 503); assert.equal(sent.length, 0); ok("a live key is refused before anything is sent");
process.env.STRIPE_SECRET_KEY = "sk_test_x"; r = await POST({ op: "buy", species: "brown-trout" }, ann); assert.equal(r.body.url, session.url);
const f = new URLSearchParams(sent[0][1].body); assert.deepEqual([f.get("mode"), f.get("line_items[0][price_data][unit_amount]"), f.get("success_url")], ["payment", "999", `https://preview.example/trout?paid=${session.client_reference_id}&fish=brown-trout`]);
assert.equal((await POST({ op: "pretend-pay", id: session.client_reference_id }, ann)).status, 400); assert.equal((await GET(ann)).body.plan.paid, false); assert.equal((await add(ann)).status, 402); ok("Stripe's page is used, and coming back without paying unlocks nothing");
session.payment_status = "paid"; session.client_reference_id += "x"; assert.equal((await GET(ann)).body.plan.paid, false); session.client_reference_id = session.client_reference_id.slice(0, -1);
assert.equal((await GET(ann)).body.plan.paid, true); assert.equal((await add(ann)).status, 200); ok("Stripe saying it was paid unlocks the list");
globalThis.fetch = async () => { throw new Error("down"); }; await three(await name("Cy")); const di = await name("Di"); await three(di); assert.equal((await POST({ op: "buy" }, di)).status, 503); assert.equal((await GET(di)).status, 200); ok("the list still loads when Stripe is down");
globalThis.fetch = real;
assert.deepEqual([sql("select string_agg(tablename, ',' order by tablename) from pg_tables where schemaname = 'public'"), sql("select string_agg(id, ',') from public.users"), sql("select string_agg(id, ',') from public.catches")], ["catches,users", "real", "k1"]); ok("the live tables were never written to, and no table was added beside them");
sql("drop schema purchase_test cascade");
console.log("purchase: ok"); process.exit(0);
