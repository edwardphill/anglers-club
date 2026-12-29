// Photos on forum posts against a real Postgres: what's allowed, screening, who can open one, and cleaning up.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/forum-photos.test.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import http from "node:http";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn); const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks;
let says = "OK", asked = 0;
const model = http.createServer((req, res) => { req.resume(); req.on("end", () => { asked++; res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ content: [{ type: "text", text: says }] })); }); }); await new Promise((r) => model.listen(0, r));
Object.assign(process.env, { ADMIN_EMAILS: "admin@example.com", ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: `http://localhost:${model.address().port}` });
const psql = (s) => spawnSync("psql", [...conn, "-qtAc", s], { encoding: "utf8" }).stdout.trim(); psql("drop schema public cascade; create schema public;");
const [forum, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const call = (h, { method = "GET", query = {}, body, token } = {}) => new Promise((resolve) => {
  const headers = {}, res = { statusCode: 200, setHeader(k, v) { headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o, headers }); }, end(b) { resolve({ status: this.statusCode, body: b, headers }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "x-forwarded-for": "10.0.0.9", host: "test.example" } }, res);
});
const F = async (body, token) => { psql("delete from attempts where key like 'forum-%gap%'"); return call(forum, { method: "POST", body, token }); };
const pic = (id, token) => call(forum, { query: { on: "forumphoto", photo: id + ".jpg" }, token }), view = async (url) => (await call(page, { query: { kind: "forumthread", key: url.split("/forum/t/")[1].split(/[?#]/)[0] } })).body;
const ids = (h) => [...new Set([...h.matchAll(/\/forum\/photo\/(fi[a-z0-9]+)\.jpg/g)].map((m) => m[1]))];
let n = 0; const ok = (s) => console.log("ok", ++n, s);
const ann = (await call(auth, { method: "POST", body: { type: "guest", name: "Ann" } })).body, admin = (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub: "a", email: "admin@example.com", name: "Ed" }) } })).body;
const jpg = readFileSync(new URL("fixtures/tiny.jpg", import.meta.url)).toString("base64"), T = { op: "thread", category: "salt", title: "First redfish on the fly", body: "" };
assert.equal((await F({ ...T, photos: [jpg] })).status, 401);
for (const photos of [[], ["bm90IGEganBlZw=="], Array(5).fill(jpg), "x"]) assert.ok((await F({ ...T, photos }, ann.token)).status >= 400); assert.equal(asked, 0); assert.equal(psql("select count(*) from forum_threads"), "0");
ok("photos need a name, must be JPEGs, and stop at four; a refused post saves nothing");
let r = await F({ ...T, photos: [jpg, jpg] }, ann.token); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.held, 0); assert.equal(asked, 2);
const url = r.body.url, tid = url.split("-").pop(); let h = await view(url), live = ids(h); assert.equal(live.length, 2); assert.ok(h.includes(`og:image" content="https://test.example/forum/photo/${live[0]}.jpg`) && /alt="Photo 1 posted by Ann"/.test(h));
r = await pic(live[0]); assert.equal(r.status, 200); assert.equal(r.headers["content-type"], "image/jpeg"); assert.match(r.headers["cache-control"], /public/); ok("a thread can be just a title and photos, and they show for everyone");
says = "HOLD"; r = await F({ op: "reply", thread: tid, body: "Mine", photos: [jpg] }, ann.token); assert.equal(r.body.held, 1); h = await view(url); assert.equal(ids(h).length, 2); assert.ok(h.includes("Mine"));
const held = (await call(forum, { query: { op: "reported" }, token: admin.token })).body.photos; assert.deepEqual(held.map((p) => p.author), ["Ann"]); assert.equal((await pic(held[0].id)).status, 404); assert.equal((await pic(held[0].id, ann.token)).status, 404); assert.equal((await pic(held[0].id, admin.token)).status, 200);
assert.equal((await F({ op: "mod", kind: "photo", id: held[0].id, action: "approve" }, ann.token)).status, 403); assert.equal((await F({ op: "mod", kind: "photo", id: held[0].id, action: "approve" }, admin.token)).status, 200); assert.equal(ids(await view(url)).length, 3);
ok("a photo that doesn't pass waits for the admin while the words go up, and only the admin can see or approve it");
r = await F({ op: "remove", kind: "thread", id: tid }, ann.token); assert.equal(r.status, 200); for (const id of [live[0], held[0].id]) assert.equal((await pic(id)).status, 404);
await F({ op: "mod", kind: "thread", id: tid, action: "delete" }, admin.token); assert.equal(psql("select count(*) from forum_photos"), "0"); ok("photos go when their post is removed, and are erased when it's deleted");
console.log("forum photos: ok"); process.exit(0);
