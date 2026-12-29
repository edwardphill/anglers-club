// "Is this your shop?" end to end against a real Postgres: asking, who can see it, approving, declining, and that nothing shows twice.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/claims.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";

const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "admin@example.com";
spawnSync("psql", [...conn, "-q", "-c", "drop schema public cascade; create schema public;"]);
const { q, SCHEMA } = await import("../lib/db.js");
const { OUTFITTERS, town } = await import("../lib/listings.js");
const api = (await import("../api/shops.js")).default, auth = (await import("../api/auth.js")).default, page = (await import("../api/page.js")).default;
const call = (h, { method = "GET", query = {}, body, token, ip = "10.0.0.1" } = {}) => new Promise((done) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { done({ status: this.statusCode, body: o }); }, end(b) { done({ status: this.statusCode, body: String(b) }); } };
  h({ method, query, body, headers: { authorization: token ? "Bearer " + token : "", "x-forwarded-for": ip, host: "t.example" } }, res);
});
const who = async (sub) => (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) } })).body.token;
const P = (op, b, token, ip) => call(api, { method: "POST", body: { op, ...b }, token, ip });
const mine = async (token) => (await call(api, { query: { op: "mine" }, token })).body;
const html = async (query) => (await call(page, { query })).body;
const pins = (h, tab) => JSON.parse(/id="of-data">(.*?)<\/script>/s.exec(h)[1])[tab];
const count = (h, s) => h.split(s).length - 1;
let n = 0; const ok = (l) => console.log("ok", ++n, l);

const admin = await who("admin"), sam = await who("sam"), pat = await who("pat"), gail = await who("gail");
const guest = (await call(auth, { method: "POST", body: { type: "guest", name: "Guest" } })).body.token;
const ask = { kind: "shop", listing: "fly south", name: "Sam Owner", role: "Owner", phone: "(615) 555-0142" };

// ---- asking ----
assert.equal((await P("claim", ask)).status, 401); assert.equal((await P("claim", ask, guest)).status, 403);
for (const bad of [{ name: "" }, { role: "" }, { phone: "" }, { phone: "123" }, { kind: "news" }, { kind: "constructor" }]) assert.equal((await P("claim", { ...ask, ...bad }, sam)).status, 400, JSON.stringify(bad));
assert.equal((await P("claim", { ...ask, listing: "No Such Shop" }, sam)).status, 404);
assert.deepEqual((await P("claim", ask, sam)).body, { ok: true, name: "Fly South" });
assert.equal((await P("claim", ask, sam)).status, 409); assert.equal((await P("claim", { ...ask, name: "Pat Other" }, pat)).status, 200);
ok("asking needs Google, a real listing, a name, a role and a phone number, and works once each");
let h = await html({ kind: "shops" });
assert.ok(h.includes('data-claim="Fly South" data-kind="shop"') && !/555-0142|Sam Owner/.test(h));
let m = await mine(sam);
assert.deepEqual([m.shops, m.claims, m.waiting], [[], [{ kind: "shop", listing: "Fly South", status: "pending" }], undefined]);
assert.ok(!JSON.stringify(await mine(pat)).includes("Sam Owner"));
m = await mine(admin); assert.deepEqual(m.waiting.map((c) => [c.listing, c.name, c.role, c.phone, c.email]), [["Fly South", "Sam Owner", "Owner", "615-555-0142", "sam@example.com"], ["Fly South", "Pat Other", "Owner", "615-555-0142", "pat@example.com"]]);
assert.equal((await call(auth, { token: admin })).body.claims, 2); assert.equal((await call(auth, { token: sam })).body.claims, undefined); assert.equal((await call(auth, {})).body.claims, undefined);
ok("nothing changes hands by asking, and only the admin sees who asked");

// ---- answering ----
const [c1, c2] = m.waiting;
for (const t of [sam, pat, guest]) for (const op of ["claim_approve", "claim_decline"]) assert.equal((await P(op, { id: c1.id }, t)).status, 403);
const two = await Promise.all([P("claim_approve", { id: c1.id }, admin), P("claim_approve", { id: c1.id }, admin)]);
assert.deepEqual(two.map((r) => r.status).sort(), [200, 404], "a double tap approves once");
m = await mine(sam); const s = m.shops[0];
assert.equal(m.shops.length, 1); assert.deepEqual([s.name, s.role, s.managed, s.phone, s.address, s.website, m.claims.length], ["Fly South", "owner", false, "615-341-0420", "1004 8th Ave S, 37203", "https://www.flysouth.net/", 0]);
h = await html({ kind: "shops" });
assert.equal(count(h, 'data-listing="Fly South"'), 1); assert.equal(count(h, 'data-claim="Fly South"'), 0); assert.ok(h.includes('href="/shops/fly-south"') && h.includes("tel:+16153410420"));
const p = pins(h, "shops").filter((x) => x.n === "Fly South"); assert.equal(p.length, 1); assert.deepEqual([p[0].p, p[0].pg, p[0].cl, p[0].a], ["615-341-0420", "fly-south", undefined, 36.1449]);
h = await html({ kind: "shop", slug: "fly-south" }); assert.ok(h.includes("615-341-0420") && h.includes("1004 8th Ave S") && !h.includes("data-claim"));
ok("an approved shop gets its page with the phone and address it had, and shows once, on the list and the map");
assert.equal((await P("claim_approve", { id: c2.id }, admin)).status, 404, "it has an owner now"); assert.equal((await mine(admin)).waiting.length, 1, "and the second claim is still there to answer");
assert.equal((await P("claim_decline", { id: c2.id }, admin)).status, 200);
assert.deepEqual((await q("select name, role, phone, status from shop_claims where id = $1", [c2.id]))[0], { name: "", role: "", phone: "", status: "declined" });
assert.deepEqual((await mine(pat)).claims, [{ kind: "shop", listing: "Fly South", status: "declined" }]); assert.equal((await mine(pat)).shops.length, 0);
assert.equal((await P("claim", ask, pat)).status, 404); assert.equal((await P("listing_add", { kind: "shop", name: "FLY SOUTH", city: "Nashville", state: "TN", phone: "615-555-0100" }, pat)).status, 409);
assert.equal((await P("shop_update", { shop: s.id, phone: "615 555 0177", about: "Open daily." }, sam)).body.shop.phone, "615-555-0177"); assert.equal((await P("shop_update", { shop: s.id, about: "x" }, pat)).status, 403);
for (const t of [sam, pat, guest]) { assert.equal((await P("shop_status", { shop: s.id, status: "hidden" }, t)).status, 403); assert.equal((await P("listing_remove", { kind: "shop", name: "Fly South" }, t)).status, 403); }
ok("a declined claim gets nothing and its details are deleted; the owner can edit the page and others can't");

// ---- a page the admin made ----
assert.equal((await P("shop_create", { name: "The Hatch Outfitters", city: "Nashville", state: "TN" }, admin)).status, 200);
h = await html({ kind: "shops" }); assert.equal(count(h, 'data-listing="The Hatch Outfitters"'), 1, "listing a shop that is in the directory doesn't show it twice");
const slug = "the-hatch-outfitters"; assert.ok((await html({ kind: "shop", slug })).includes(`data-page="${slug}"`));
assert.equal((await P("claim", { ...ask, listing: "The Hatch Outfitters", page: slug }, pat)).status, 200);
assert.equal((await P("claim_approve", { id: (await mine(admin)).waiting[0].id }, admin)).status, 200);
assert.equal((await mine(pat)).shops[0].role, "owner"); assert.ok(!(await html({ kind: "shop", slug })).includes("data-claim"));
assert.equal((await P("claim", { ...ask, listing: "x", page: slug }, sam)).status, 409);
ok("a page the admin made can be asked for until somebody runs it");

// ---- guides ----
for (const g of OUTFITTERS.guides) assert.ok(town(g.city, g.state), g.name + " would keep its pin");
const http = OUTFITTERS.guides.find((g) => /^http:/.test(g.website));
const claimGuide = async (listing, t) => { assert.equal((await P("claim", { ...ask, kind: "guide", listing }, t)).status, 200); return P("claim_approve", { id: (await mine(admin)).waiting[0].id }, admin); };
assert.equal((await claimGuide(http.name, gail)).status, 200);
let g = (await call(api, { query: { op: "myguide" }, token: gail })).body.guide; assert.deepEqual([g.name, g.website, g.phone], [http.name, http.website, http.phone]);
h = await html({ kind: "guides" }); assert.equal(count(h, `data-listing="${http.name}"`), 1); assert.equal(pins(h, "guides").filter((x) => x.n === http.name).length, 1);
assert.equal((await html({ kind: "guide", slug: g.slug })).includes(http.phone), true);
assert.equal((await P("guide_save", { ...g, about: "Floats and wades for trout all year." }, gail)).status, 200, "a site that is still http can be saved");
g = (await call(api, { query: { op: "myguide" }, token: gail })).body.guide; assert.equal(g.phone, http.phone);
assert.equal((await claimGuide("Music City Anglers", gail)).status, 409, "one guide page for each account"); await P("claim_decline", { id: (await mine(admin)).waiting[0].id }, admin);
assert.equal((await P("guide_save", { name: "Sam Guides", city: "Nashville", state: "TN", about: "Wade trips near Nashville.", waters: "Harpeth" }, sam)).status, 200);
assert.equal((await claimGuide("Music City Anglers", sam)).status, 200);
h = await html({ kind: "guides" }); assert.ok(!h.includes('data-listing="Music City Anglers"') && count(h, 'data-listing="Sam Guides"') === 1 && h.includes("615-829-6249"));
await P("guide_delete", {}, sam); assert.ok((await html({ kind: "guides" })).includes('data-claim="Music City Anglers"'), "the line comes back when the page goes");
ok("a guide's line turns into a page, or gives way to the one they already made, and never shows twice");

// ---- limits and the schema ----
let r; for (let i = 0; i < 6; i++) r = await P("claim", { ...ask, listing: OUTFITTERS.shops[i + 5].name }, await who("rita"), "10.5.5.5"); assert.equal(r.status, 429);
await q("update guides set city = 'Brentwoord' where user_id = (select id from users where email = 'gail@example.com')");
for (const x of SCHEMA) await q(x);
assert.equal((await q("select city from guides where slug = $1", [g.slug]))[0].city, "Brentwood");
assert.equal((await q("select relrowsecurity as on from pg_class where relname = 'shop_claims'"))[0].on, true);
ok("asking is limited, the misspelled town is put right, and the claims table is closed to the public API");
console.log(`claims: all ${n} checks passed`);
process.exit(0);
