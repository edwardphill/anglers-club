// What broke for a visitor: the browser reports it, robots and the admin are left out, and the admin page lists it until it's ticked off.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
import { errorPath, deviceOf } from "../lib/errors.js";
import { errorPage } from "../lib/pages.js";
let n = 0; const ok = (s) => console.log("ok", ++n, s);

assert.deepEqual(["/a?key=1", "/cast-map/ab12", "/a<b>@c.com", "nope", 7].map(errorPath), ["/a", "/cast-map/trip", "/a_b__c.com", "", ""]);
assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU) Version/18 Safari/604.1"), "iPhone, Safari"); assert.equal(deviceOf("Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537 Edg/140"), "Windows, Edge");
assert.match(errorPage({ base: "https://x.test" }), /data-oops="missing"/); assert.match(errorPage({ base: "https://x.test", missing: false }), /data-oops="server"[\s\S]*Try again/); ok("addresses lose their query and anything odd, and both error pages say what they are");

// The script itself, in a stand-in browser.
const src = readFileSync(new URL("../public/errors.js", import.meta.url), "utf8");
function browse({ oops, referrer = "", mine = null, reply = { status: 200 } } = {}) {
  const sent = [], on = {}, w = { navigator: {}, location: { pathname: "/x", href: "https://tv.test/x?secret=1", origin: "https://tv.test" }, URL, localStorage: { getItem: (k) => (k === "tv-mine" ? mine : null) },
    document: { referrer, images: [], querySelector: () => (oops ? { getAttribute: () => oops } : null) }, addEventListener: (k, f) => (on[k] = f),
    fetch: (u, o) => { if (u === "/api/errors") sent.push(JSON.parse(o.body)); return Promise.resolve(reply); } };
  w.window = w; vm.runInNewContext(src, w); return { w, on, sent };
}
assert.deepEqual(browse({ oops: "missing", referrer: "https://tv.test/forum?x=1" }).sent, [{ kind: "missing", path: "/x", what: "", came: "/forum" }]);
assert.equal(browse({ oops: "missing", referrer: "https://old.example/page?q=1" }).sent[0].came, "old.example"); assert.equal(browse().sent.length, 0); assert.equal(browse({ oops: "missing", mine: "1" }).sent.length, 0);
{ const b = browse({ reply: { status: 503 } }); await b.w.fetch("/api/forum?op=latest"); await b.w.fetch("/api/forum"); await b.w.fetch("https://other.test/api/x"); await new Promise((r) => setTimeout(r)); assert.deepEqual(b.sent.map((s) => s.what), ["/api/forum 503"]);
  const c = browse({ reply: { status: 400 } }); await c.w.fetch("/api/forum"); await new Promise((r) => setTimeout(r)); assert.equal(c.sent.length, 0); }
{ const b = browse(); b.on.error({ error: new TypeError("SECRET words"), filename: "https://tv.test/forum.js?v=1", lineno: 7 }); b.on.error({ error: new Error("x"), filename: "chrome-extension://abc/x.js", lineno: 1 });
  b.on.error({ target: { tagName: "IMG", src: "https://tv.test/fly-board/photo/a.jpg?w=640" } }); b.on.error({ target: { tagName: "IMG", src: "https://elsewhere.test/a.jpg" } }); for (let i = 0; i < 9; i++) b.on.error({ target: { tagName: "IMG", src: `/p${i}.jpg` } });
  assert.deepEqual(b.sent.slice(0, 2).map((s) => [s.kind, s.what]), [["script", "TypeError /forum.js:7"], ["file", "/fly-board/photo/a.jpg"]]); assert.equal(b.sent.length, 5); assert.ok(!/SECRET/.test(JSON.stringify(b.sent))); }
ok("the browser reports dead links, failed requests, scripts and photos of ours, once each, and never a message");

const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(0); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "boss@example.com";
const [api, auth, page] = (await Promise.all(["forum", "auth", "page"].map((f) => import(`../api/${f}.js`)))).map((m) => m.default);
const sql = (s) => { const r = spawnSync("psql", [...conn, "-Atq", "-v", "ON_ERROR_STOP=1", "-c", s]); assert.equal(r.status, 0, String(r.stderr)); return String(r.stdout).trim(); };
const call = (h, { method = "GET", query = {}, body, token, ua = "Mozilla/5.0 (iPhone) Safari/604.1", ip = "10.1.1.1", accept = "text/html" } = {}) => new Promise((resolve) => {
  const head = {}, res = { statusCode: 200, setHeader(k, v) { head[k] = v; }, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b, head }); } };
  h({ method, query, body, headers: { authorization: token ? `Bearer ${token}` : "", "user-agent": ua, "x-forwarded-for": ip, host: "test.example", accept } }, res);
});
const sign = async (sub) => (await call(auth, { method: "POST", body: { type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) } })).body.token;
const boss = await sign("boss"), ann = await sign("ann"), tell = (body, o = {}) => call(api, { method: "POST", query: { on: "errors" }, body, ...o });
const look = async () => (await call(api, { query: { on: "admin", op: "errors" }, token: boss })).body.errors, mark = (o, action, token = boss) => call(api, { method: "POST", query: { on: "admin" }, token, body: { op: "error", ...o, action } });
const lines = [], say = console.log; console.log = (s) => (/^VISITOR_ERROR/.test(s) ? lines.push(s) : say(s));
assert.deepEqual([(await look()).since, (await look()).open], [null, []]); assert.equal((await call(api, { query: { on: "admin", op: "errors" }, token: ann })).status, 403);

const dead = { kind: "missing", path: "/old-post", came: "old.example" };
await tell(dead); await tell(dead, { token: ann }); await tell({ kind: "server", path: "/forum", what: "/api/forum 503" });
await tell(dead, { token: boss }); await tell(dead, { ua: "Googlebot" }); await tell({ ...dead, kind: "junk" }); await tell({ ...dead, path: "/admin" }); process.env.VERCEL_ENV = "preview"; await tell(dead); delete process.env.VERCEL_ENV;
let e = await look(); assert.equal(lines.length, 3); assert.deepEqual(e.open.map((r) => [r.kind, r.path, r.n, r.came, r.device]), [["server", "/forum", 1, "", "iPhone, Safari"], ["missing", "/old-post", 2, "old.example", "iPhone, Safari"]]);
assert.deepEqual([e.days[29].missing, e.days[29].server, e.days[29].broke, e.days[28].missing], [2, 1, 0, null]); ok("an error shows with how often and from where, without the admin, robots or test copies");

assert.equal((await mark(dead, "fixed", ann)).status, 403); assert.equal((await mark(dead, "x")).status, 400);
await mark(dead, "fixed"); assert.equal((await look()).open.length, 1); await tell(dead); e = await look(); assert.deepEqual([e.open.length, e.open[0].n], [2, 1]);
await mark(dead, "ignore"); await tell(dead); assert.equal((await look()).open.length, 1); assert.equal((await look()).days[29].missing, 4); ok("fixed comes back when it happens again, and stop showing doesn't");

for (let i = 0; i < 35; i++) await tell({ kind: "missing", path: "/flood" + i }, { ip: "10.9.9.9" });
assert.equal(sql("select count(*) from page_errors where path like '/flood%'"), "30"); assert.ok(!/10\.9\.9/.test(sql("select * from page_errors") + sql("select * from attempts")));
sql("insert into page_errors (at, kind, path) values (1, 'missing', '/ancient')"); await tell({ kind: "file", path: "/", what: "/a.jpg" }); assert.equal(sql("select count(*) from page_errors where path = '/ancient'"), "0"); ok("one connection can only add so much, its address isn't kept, and old ones are deleted");

// The pages themselves.
let r = await call(page, { query: { kind: "river", key: "no-such" } }); assert.equal(r.status, 404); assert.match(r.body, /That river isn't here/); assert.match(r.body, /class="cta" href="\/rivers"/); assert.match(r.body, /src="\/errors\.js/);
sql("alter table forum_threads rename to gone"); const quiet = console.error; console.error = () => {};
r = await call(page, { query: { kind: "forum" } }); assert.equal(r.status, 500); assert.match(r.body, /data-oops="server"/); assert.match(r.head["Cache-Control"], /no-store/);
r = await call(page, { query: { kind: "forum" }, accept: "*/*" }); assert.match(r.head["Content-Type"], /plain/); console.error = quiet; sql("alter table gone rename to forum_threads"); ok("a missing page points to its list, and a broken one says to try again");
