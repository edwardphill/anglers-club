// The signup note (lib/mail.js) against a real Postgres: it goes only with a key, to the owner, never about the owner, says
// who signed up and nothing else, stops at the day's cap, and can't hold up or break a sign-in.
// Usage: PGTEST="-h /path/to/socket -p 54329 -U user -d dbname" node tests/mail.test.mjs
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { fakeGoogle } from "./google-test.mjs";
import { signupNote } from "../lib/mail.js";
let n = 0; const ok = (s) => console.log("ok", ++n, s);
{ const m = signupNote({ name: "Ann\r\nBcc: x@y.z", email: "ann@example.com", how: "google" }, "https://s.test");
  assert.equal(m.subject, "New signup on TVAngler: Ann Bcc: x@y.z"); assert.ok(m.text.includes("Email: ann@example.com") && m.text.includes("https://s.test/admin#ad-people"));
  assert.ok(signupNote({ name: "Bob", how: "name" }, "").text.includes("No email")); ok("the note names the person and their email, on one line each"); }
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run the rest."); process.exit(1); }
usePsql(conn);
const G = fakeGoogle(); process.env.GOOGLE_CLIENT_ID = G.clientId; globalThis.__nacJwks = G.jwks; process.env.ADMIN_EMAILS = "boss@example.com, second@example.com";
const auth = (await import("../api/auth.js")).default;
const sql = (s) => { const r = spawnSync("psql", [...conn, "-q", "-v", "ON_ERROR_STOP=1", "-c", s]); assert.equal(r.status, 0, String(r.stderr)); };
const call = (body, token) => new Promise((resolve) => {
  const res = { statusCode: 200, setHeader() {}, status(c) { this.statusCode = c; return this; }, json(o) { resolve({ status: this.statusCode, body: o }); }, end(b) { resolve({ status: this.statusCode, body: b }); } };
  auth({ method: "POST", query: {}, body, headers: { authorization: token ? `Bearer ${token}` : "", "user-agent": "Mozilla/5.0", "x-forwarded-for": "10.2.2.2", host: "test.example" } }, res);
});
const google = (sub, token) => call({ type: "google", credential: G.mint({ sub, email: sub + "@example.com", name: sub }) }, token);
sql("drop schema public cascade; create schema public;");

// Every outside request lands here instead of the internet.
let sent = [], answer = () => ({ ok: true, status: 200 });
const real = globalThis.fetch; globalThis.fetch = async (url, o) => { sent.push({ url: String(url), ...o, body: JSON.parse(o.body) }); return answer(); };
const last = () => sent[sent.length - 1];

let r = await google("ann"); assert.equal(r.status, 200); assert.equal(sent.length, 0); ok("without a key nothing is sent");

process.env.RESEND_API_KEY = "re_test";
r = await google("bea"); assert.equal(r.body.created, true); assert.equal(sent.length, 1);
assert.equal(last().url, "https://api.resend.com/emails"); assert.equal(last().headers.Authorization, "Bearer re_test");
assert.deepEqual(last().body.to, ["boss@example.com"]); assert.equal(last().body.from, "TVAngler <onboarding@resend.dev>");
assert.equal(last().body.subject, "New signup on TVAngler: bea"); assert.ok(last().body.text.includes("Email: bea@example.com")); assert.ok(!JSON.stringify(last().body).includes(r.body.token));
ok("a new Google signup sends the owner one note with the name and email");

await google("bea"); assert.equal(sent.length, 1); ok("signing in again sends nothing");

r = await call({ type: "guest", name: "Cal" }); assert.equal(sent.length, 2); assert.equal(last().body.subject, "New signup on TVAngler: Cal"); assert.ok(last().body.text.includes("name only") && last().body.text.includes("No email"));
await google("cal", r.body.token); assert.equal(sent.length, 3); assert.equal(last().body.subject, "Cal added Google sign-in on TVAngler"); assert.ok(last().body.text.includes("Email: cal@example.com"));
ok("a name-only signup sends a note, and another when that person adds Google");

await google("boss"); await google("second"); assert.equal(sent.length, 3); ok("the owner's own sign-in sends nothing");

process.env.SIGNUP_EMAIL_TO = "notes@example.com"; process.env.MAIL_FROM = "TVAngler <hello@example.org>";
await google("dee"); assert.deepEqual(last().body.to, ["notes@example.com"]); assert.equal(last().body.from, "TVAngler <hello@example.org>"); ok("the address it goes to and comes from can be set");

answer = () => ({ ok: false, status: 403 }); r = await google("eve"); assert.equal(r.status, 200); assert.equal(r.body.created, true);
answer = () => { throw new Error("down"); }; r = await google("fay"); assert.equal(r.status, 200); assert.ok(r.body.token);
answer = () => ({ ok: true, status: 200 }); ok("a refused or failed send doesn't break the sign-in");

process.env.VERCEL_ENV = "preview"; let before = sent.length; await google("gus"); assert.equal(sent.length, before); delete process.env.VERCEL_ENV; ok("a test copy of the site sends nothing");

sql("update attempts set n = 40 where key like 'mail:%'"); before = sent.length; r = await google("hal"); assert.equal(r.status, 200); assert.equal(sent.length, before); ok("past the day's cap it stops sending and people still get in");
globalThis.fetch = real;
console.log("all mail checks passed");
process.exit(0);
