// The database groundwork: the table list runs once and can run again, several servers starting at once don't collide, a
// failed transaction leaves nothing, a saved name's things all follow it into a Google account, and unused sign-ins end.
// Usage: npm test -- database
import assert from "node:assert/strict";
import { usePsql } from "./pg-adapter.mjs";
import { HttpError } from "../lib/http.js";

const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length) { console.log("Set PGTEST to psql connection flags to run these tests."); process.exit(0); }
usePsql(conn);
const fresh = (n) => import(`../lib/db.js?server=${n}`);   // a copy of the module, as another server instance would have
const { q, tx, SCHEMA, SCHEMA_ID } = await import("../lib/db.js");
const { OWNED, mergeGuest, currentUser, sha, IDLE_DAYS } = await import("../lib/auth.js");
let n = 0; const ok = (label) => { n++; console.log("ok", n, label); };

// ---- the table list ----
await q("drop schema public cascade"); await q("create schema public");
await Promise.all([1, 2, 3, 4, 5].map(async (i) => (await fresh(i)).ensureSchema()));
assert.deepEqual((await q("select id from schema_applied")).map((r) => r.id), [SCHEMA_ID]);
ok("five servers starting at once on an empty database build it once");

const open = await q("select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
assert.deepEqual(open, [], "every table needs `alter table ... enable row level security`, or Supabase's public API can read it");
ok("every table is closed to Supabase's public API");

await q("delete from schema_applied");
await (await fresh("again")).ensureSchema();
ok("running the whole list again on a full database changes nothing and doesn't fail");

await q("insert into schema_applied (id) values ('a-preview-with-more-tables')");
await (await fresh("live")).ensureSchema();
assert.equal((await q("select 1 from schema_applied")).length, 2);
ok("another version's list doesn't make this one run again");

assert.ok(SCHEMA.every((s) => !/^\s*(drop table|alter table \w+ (drop|rename))\b(?! constraint)/i.test(s)), "the list only adds: old and new code run side by side during a deploy");
ok("nothing in the list drops or renames");

// ---- transactions ----
const now = Date.now();
const person = (id, google = null) => q("insert into users (id, google_sub, name, at) values ($1, $2, $1, $3)", [id, google, now]);
await assert.rejects(tx(async (t) => { await t("insert into users (id, name, at) values ('half', 'half', 1)"); throw new HttpError(409, "no"); }), (e) => e.status === 409);
assert.equal((await q("select 1 from users where id = 'half'")).length, 0);
await Promise.all(Array.from({ length: 9 }, (_, i) => tx(async (t) => { await t("insert into users (id, name, at) values ($1, 'x', 1)", ["many" + i]); await t("update users set name = 'y' where id = $1", ["many" + i]); })));
assert.equal((await q("select 1 from users where name = 'y'")).length, 9);
ok("a transaction saves everything or nothing, keeps its error, and many can run at once");

// ---- a saved name joining the Google account it belongs to ----
// Every column that points at a person is either moved by mergeGuest or listed here with the reason it stays.
const STAYS = {
  "sessions.user_id": "ended", "river_requests.user_id": "moved, one per river", "cast_joins.user_id": "moved, one per trip", "members.user_id": "moved, one per club",
  "chat_blocks.user_id": "copied", "chat_blocks.blocked_id": "copied", "chat_bans.user_id": "copied", "chat_here.user_id": "gone in seconds",
  "forum_reports.reporter_id": "a report stays with whoever made it", "chat_reports.reporter_id": "the same",
  "fly_shops.created_by": "needs Google", "shop_members.user_id": "needs Google", "shop_drafts.user_id": "needs Google", "guides.user_id": "needs Google", "shop_claims.user_id": "needs Google", "profiles.user_id": "needs Google", "cast_trips.user_id": "needs Google", "cast_spots.user_id": "needs Google", "news_votes.user_id": "needs Google",
};
const moved = new Set(OWNED.map((x) => x.join(".")));
const links = await q(`select c.conrelid::regclass::text as t, a.attname as c from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey) where c.contype = 'f' and c.confrelid = 'users'::regclass`);
assert.deepEqual(links.map((l) => `${l.t}.${l.c}`).filter((k) => !moved.has(k) && !STAYS[k]), [], "new column that belongs to a person: add it to OWNED in lib/auth.js, or to STAYS here with a reason");
ok("every column that belongs to a person is accounted for");

await person("guest"); await person("google", "sub-1"); await person("other");
await q("insert into forum_threads (id, category, title, body, author_id, author_name, at, last_at) values ('t', 'gear', 't', 'b', 'guest', 'G', 1, 1)");
for (const [id, user, key] of [["r1", "guest", "elk"], ["r2", "google", "elk"], ["r3", "guest", "doe"]]) await q("insert into river_requests (id, key, name, state, user_id, at) values ($1, $2, $2, 'TN', $3, 1)", [id, key, user]);
await q("insert into sessions (token_hash, user_id, at, seen) values ('gs', 'guest', $1, $1)", [now]);
await q("update users set trout_hidden = true where id = 'guest'");
await mergeGuest("guest", "google");
assert.equal((await q("select author_id from forum_threads"))[0].author_id, "google");
assert.deepEqual((await q("select key from river_requests where user_id = 'google' order by key")).map((r) => r.key), ["doe", "elk"]);
assert.equal((await q("select 1 from river_requests where user_id = 'guest'")).length, 0);
assert.deepEqual(await q("select id, trout_hidden, merged from users where id in ('guest', 'google') order by id"), [{ id: "google", trout_hidden: true, merged: false }, { id: "guest", trout_hidden: true, merged: true }]);
assert.equal((await q("select 1 from sessions where user_id = 'guest'")).length, 0);
ok("their posts, rivers and choices follow them, and the old name's session ends");

// ---- sign-ins nobody uses ----
const signedIn = (token) => currentUser({ headers: { authorization: "Bearer " + token } });
const session = (token, user, days) => q("insert into sessions (token_hash, user_id, at, seen) values ($1, $2, $3, $3)", [sha(token), user, now - days * 864e5]);
await session("g-old", "google", IDLE_DAYS + 1); await session("g-new", "google", IDLE_DAYS - 1); await session("name-old", "other", IDLE_DAYS * 3);
assert.equal(await signedIn("g-old"), null);
assert.equal((await q("select 1 from sessions where token_hash = $1", [sha("g-old")])).length, 0);
assert.equal((await signedIn("g-new")).id, "google");
assert.equal((await signedIn("name-old")).id, "other");
ok(`a Google sign-in unused for ${IDLE_DAYS} days ends; a name saved on a device doesn't`);
process.exit(0);
