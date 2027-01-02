// Postgres access through postgres.js. In production this is Supabase: connecting Supabase
// to the project under Vercel Storage sets POSTGRES_URL, its pooled (transaction mode)
// connection, which suits serverless functions. Any other Postgres works through
// POSTGRES_URL or DATABASE_URL. Tests swap in a local Postgres through globalThis.__nacSqlFactory.
import { createHash } from "node:crypto";
import { rootCertificates } from "node:tls";
import { HttpError } from "./http.js";
import { SUPABASE_CA } from "./db-ca.js";

let sqlPromise = null;

// Supabase's pooler goes silent when a second statement is sent down a connection before the first has been answered, which
// postgres.js does when it has more statements than connections. They then sat out the full QUERY_MS below, and so did everything
// else waiting on that connection (the home page's threads took 4 seconds every time, and photos behind them did too). So no more
// than LANES statements run at once, each on a connection of its own, and the rest wait their turn here.
export const LANES = 3;
let busy = 0;
const waiting = [];
const enter = () => (busy < LANES ? (busy++, Promise.resolve()) : new Promise((go) => waiting.push(go)));
const leave = () => { const next = waiting.shift(); if (next) next(); else busy--; };   // the place passes straight to the next in line

async function getSql() {
  const raw = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
  if (!raw && !globalThis.__nacSqlFactory) {
    throw new HttpError(503, "The database isn't connected yet. In Vercel, add Supabase under Storage, then redeploy.");
  }
  if (!sqlPromise) {
    sqlPromise = (globalThis.__nacSqlFactory ? Promise.resolve(globalThis.__nacSqlFactory()) : import("postgres").then(({ default: postgres }) => {
      // Provider URLs can carry extra query settings (sslmode, pooler hints) that postgres.js
      // would pass to the server as startup parameters; TLS is set explicitly instead.
      const url = new URL(raw);
      const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
      for (const key of [...url.searchParams.keys()]) url.searchParams.delete(key);
      return postgres(url.toString(), {
        ssl: local ? false : { ca: [SUPABASE_CA, ...rootCertificates], rejectUnauthorized: true },
        prepare: false, // required by Supabase's transaction-mode pooler
        max: LANES,
        idle_timeout: 20,
        connect_timeout: 5,
      });
    }));
    sqlPromise.catch(() => { sqlPromise = null; });
  }
  const mine = sqlPromise;
  return { sql: await mine, mine };
}

// A serverless instance can sit frozen between requests while the database (or its pooler)
// closes the idle connection; the next query then waits on a dead socket until Vercel cuts the
// whole request off with a 504. Every statement gets a short limit instead. When one stalls, the
// connection is thrown away; reads are tried once more on a fresh connection, writes are not
// (the first try may have gone through).
const QUERY_MS = () => globalThis.__nacQueryMs || 4000;

// A connection unused for longer than idle_timeout should already be closed. If it isn't, the instance was frozen before it
// could be, and the other end has probably hung up: replace it now, not after a stall.
const IDLE_MS = () => globalThis.__nacIdleMs || 20000;
let running = 0, lastUsed = 0;

// Throws the connection away. Requests share it, so when one names the connection that failed it (`mine`) and another
// request has already replaced that one, the new connection is left alone.
function dropSql(mine) {
  const old = sqlPromise;
  if (mine && mine !== old) return;
  sqlPromise = null;
  if (old) old.then((sql) => sql.end({ timeout: 0 })).catch(() => {});
}

function within(ms, run) {
  let timer;
  const stall = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("database stalled"), { stalled: true })), ms);
  });
  run.catch(() => {}); // a late failure after the limit has passed is not news
  return Promise.race([run, stall]).finally(() => clearTimeout(timer));
}

// Closes the current connection so the next statement opens a new one (tests use this between cases).
export function resetConnection() {
  dropSql();
}

// Errors that mean the connection itself is unusable (as opposed to a bad statement).
const DEAD = new Set(["CONNECT_TIMEOUT", "CONNECTION_CLOSED", "CONNECTION_ENDED", "CONNECTION_DESTROYED", "ECONNRESET", "EPIPE", "ETIMEDOUT"]);

// Rows saved before that was fixed hold their lists as strings; they are read back as the lists they were meant to be.
const JSONB = 3802;
function lists(rows) {
  for (const c of (rows && rows.columns) || []) if (c.type === JSONB) for (const r of rows) {
    if (typeof r[c.name] === "string" && /^[[{]/.test(r[c.name])) try { r[c.name] = JSON.parse(r[c.name]); } catch { /* a plain string */ }
  }
  return Array.from(rows || []);
}

// Runs one parameterized statement ($1, $2, ...) and returns its rows.
export async function q(text, params = []) {
  const read = /^\s*select\b/i.test(text);
  return inLane(async (sql) => lists(await within(QUERY_MS(), sql.unsafe(asText(text), params))), read);
}

// Runs several statements as one: all of them are saved, or none. fn gets its own q(), and every statement inside must use that
// one. The outer q() would run on another connection, outside the transaction, and could wait forever for a place.
//   await tx(async (q) => { await q("insert ...", [...]); await q("update ...", [...]); });
export async function tx(fn) {
  return inLane((sql) => within(TX_MS(), sql.begin((t) => fn(async (text, params = []) => lists(await t.unsafe(asText(text), params))))), false);
}
const TX_MS = () => globalThis.__nacTxMs || 10000;

// Lists and objects are passed as JSON text. Asked for a jsonb value, postgres.js would encode that text a second time
// and store a string where a list belongs, so it is sent as text and the database does the conversion.
const asText = (text) => text.replace(/(\$\d+)::jsonb/g, "$1::text::jsonb");

// Waits for a place, then runs `work` on the shared connection pool. A connection that has gone bad is replaced; the work is
// tried again only when it is a read.
async function inLane(work, retry) {
  if (sqlPromise && !running && Date.now() - lastUsed > IDLE_MS()) dropSql();
  running++;
  await enter();
  try {
    for (let attempt = 0; ; attempt++) {
      const { sql, mine } = await getSql();
      try {
        return await work(sql);
      } catch (e) {
        if (!(e && (e.stalled || DEAD.has(e.code)))) throw e;
        dropSql(mine);
        if (retry && attempt === 0) continue;
        throw new HttpError(503, "The database is slow to answer right now. Try again in a moment.");
      }
    }
  } finally { leave(); running--; lastUsed = Date.now(); }
}

// Timestamps are stored as epoch milliseconds in double precision columns so every
// driver hands them back as plain numbers.
// The life list's move from club memberships to people; its own list so tests/trout.test.mjs can run it on an old table.
export const SCHEMA_CATCHES = [
  `alter table catches add column if not exists user_id text references users(id) on delete cascade`,
  `alter table catches alter column member_id drop not null`,
  `alter table catches alter column club_id drop not null`,
  `alter table catches add column if not exists b64 text not null default ''`,
  `update catches c set user_id = m.user_id, member_id = null from members m where c.member_id = m.id and m.user_id is not null`,
  `create index if not exists catches_user_idx on catches (user_id)`,
  `alter table catches add column if not exists hero double precision not null default 0`,
];

export const SCHEMA = [
  `create table if not exists clubs (
    id text primary key,
    name text not null,
    city text not null,
    state text not null,
    kinds text not null default 'both',
    waters jsonb not null default '[]'::jsonb,
    tz text not null,
    lat double precision not null,
    lon double precision not null,
    region text not null,
    pw_hash text not null default '',
    owner_id text,
    at double precision not null
  )`,
  `create table if not exists members (
    id text primary key,
    club_id text not null references clubs(id) on delete cascade,
    handle text not null default '',
    role text not null default 'member',
    token_hash text not null unique,
    at double precision not null
  )`,
  `create index if not exists members_club_idx on members (club_id)`,
  `create table if not exists trips (
    id text primary key,
    club_id text not null references clubs(id) on delete cascade,
    host_id text not null,
    kind text not null,
    water text not null,
    title text not null default '',
    date text not null,
    time text not null default '',
    meet text not null default '',
    seats integer,
    cond text not null default '',
    notes text not null default '',
    canceled boolean not null default false,
    at double precision not null
  )`,
  `create index if not exists trips_club_idx on trips (club_id, date)`,
  `create table if not exists rsvps (
    trip_id text not null references trips(id) on delete cascade,
    member_id text not null references members(id) on delete cascade,
    club_id text not null,
    status text not null,
    at double precision not null,
    primary key (trip_id, member_id)
  )`,
  `create index if not exists rsvps_club_idx on rsvps (club_id)`,
  `create table if not exists comments (
    id text primary key,
    trip_id text not null references trips(id) on delete cascade,
    club_id text not null,
    member_id text not null,
    text text not null,
    at double precision not null
  )`,
  `create index if not exists comments_club_idx on comments (club_id)`,
  `create table if not exists reports (
    trip_id text not null references trips(id) on delete cascade,
    member_id text not null,
    club_id text not null,
    worked text not null default '',
    count integer,
    cond text not null default '',
    notes text not null default '',
    at double precision not null,
    primary key (trip_id, member_id)
  )`,
  `create index if not exists reports_club_idx on reports (club_id)`,
  // Supabase publishes tables in the public schema through its data API. Row-level security
  // with no policies closes that door; the site's own server connects as the table owner,
  // which isn't subject to it.
  `alter table clubs enable row level security`,
  `alter table members enable row level security`,
  `alter table trips enable row level security`,
  `alter table rsvps enable row level security`,
  `alter table comments enable row level security`,
  `alter table reports enable row level security`,
  `create table if not exists attempts (
    key text primary key,
    n integer not null,
    since double precision not null
  )`,
  `alter table attempts enable row level security`,
  // Each member's trout life list (the Trout Map tab, lib/trout.js). Private, apart from the leaderboard's count.
  `create table if not exists catches (
    id text primary key,
    member_id text not null references members(id) on delete cascade,
    club_id text not null,
    species_id text not null,
    caught_on text not null default '',
    water text not null default '',
    note text not null default '',
    at double precision not null
  )`,
  `create index if not exists catches_member_idx on catches (member_id)`,
  `alter table catches enable row level security`,
  // People: one user per device name (a guest) or per Google account, a session per device, and
  // memberships tied to the user. google_sub stays empty for guests. Older memberships have a
  // per-device token instead; they're linked to a user the first time that device opens the site.
  `create table if not exists users (
    id text primary key,
    google_sub text unique,
    email text not null default '',
    name text not null default '',
    picture text not null default '',
    at double precision not null,
    seen double precision not null default 0
  )`,
  `create table if not exists sessions (
    token_hash text primary key,
    user_id text not null references users(id) on delete cascade,
    at double precision not null,
    seen double precision not null default 0
  )`,
  `create index if not exists sessions_user_idx on sessions (user_id)`,
  `alter table members add column if not exists user_id text references users(id) on delete cascade`,
  `alter table members alter column token_hash drop not null`,
  `create unique index if not exists members_club_user_idx on members (club_id, user_id) where user_id is not null`,
  `alter table users enable row level security`,
  // Guests have no Google account. Databases made before guests existed need the column loosened.
  `alter table users alter column google_sub drop not null`,
  // The river waitlist (the Fly Picker's "Request a river"): one row per person per river, so the
  // number of rows with the same key is how many people asked for it.
  `create table if not exists river_requests (
    id text primary key,
    key text not null,
    name text not null,
    state text not null,
    stretch text not null default '',
    water text not null default '',
    gauge text not null default '',
    notes text not null default '',
    user_id text not null references users(id) on delete cascade,
    at double precision not null
  )`,
  `create unique index if not exists river_requests_key_user_idx on river_requests (key, user_id)`,
  `alter table river_requests enable row level security`,
  // Fly shops: a shop posts the past week's river report as a photo, Tennessee Valley Angler transcribes it into text, anglers
  // can message the shop. Modeled on Nina's vendors, vendor items and inquiries.
  `create table if not exists fly_shops (
    id text primary key,
    slug text not null unique,
    name text not null,
    city text not null default '',
    state text not null default '',
    lat double precision,
    lon double precision,
    website text not null default '',
    instagram text not null default '',
    about text not null default '',
    rivers jsonb not null default '[]'::jsonb,
    status text not null default 'active',
    managed boolean not null default false,
    created_by text references users(id) on delete set null,
    at double precision not null
  )`,
  `create table if not exists shop_members (
    shop_id text not null references fly_shops(id) on delete cascade,
    user_id text not null references users(id) on delete cascade,
    role text not null default 'staff',
    at double precision not null,
    primary key (shop_id, user_id)
  )`,
  `create index if not exists shop_members_user_idx on shop_members (user_id)`,
  `create table if not exists shop_invites (
    id text primary key,
    shop_id text not null references fly_shops(id) on delete cascade,
    email text not null,
    role text not null default 'owner',
    at double precision not null,
    accepted_at double precision
  )`,
  `create index if not exists shop_invites_email_idx on shop_invites (email) where accepted_at is null`,
  // Photos are re-encoded in the browser, stripped of metadata on the server and kept here as base64
  // text (small JPEGs, so no storage service or extra keys). Served at /photos/<id>.jpg (a rewrite to /api/shops?photo=<id>).
  `create table if not exists shop_photos (
    id text primary key,
    shop_id text not null references fly_shops(id) on delete cascade,
    b64 text not null,
    width int not null default 0,
    height int not null default 0,
    at double precision not null
  )`,
  // What a photo shows, in words: its alt text on the public pages (an image alone can't be read).
  `alter table shop_photos add column if not exists alt text not null default ''`,
  `create table if not exists shop_reports (
    id text primary key,
    shop_id text not null references fly_shops(id) on delete cascade,
    photo_id text references shop_photos(id) on delete set null,
    river text not null,
    reported_on text not null,
    title text not null default '',
    summary text not null default '',
    flow text not null default '',
    clarity text not null default '',
    temp_f int,
    hatches jsonb not null default '[]'::jsonb,
    flies jsonb not null default '[]'::jsonb,
    tactics text not null default '',
    transcript text not null default '',
    status text not null default 'live',
    at double precision not null,
    updated double precision not null
  )`,
  `create index if not exists shop_reports_river_idx on shop_reports (river, reported_on desc) where status = 'live'`,
  `create index if not exists shop_reports_shop_idx on shop_reports (shop_id, reported_on desc)`,
  `create table if not exists shop_drafts (
    id bigserial primary key,
    shop_id text not null references fly_shops(id) on delete cascade,
    user_id text references users(id) on delete set null,
    at double precision not null,
    model text not null default '',
    input_tokens int not null default 0,
    output_tokens int not null default 0,
    ok boolean not null default false
  )`,
  `create table if not exists shop_threads (
    id text primary key,
    shop_id text not null references fly_shops(id) on delete cascade,
    report_id text references shop_reports(id) on delete set null,
    from_user text not null references users(id) on delete cascade,
    from_name text not null default '',
    subject text not null default '',
    status text not null default 'new',
    at double precision not null,
    last_at double precision not null,
    buyer_read_at double precision not null,
    shop_read_at double precision not null default 0
  )`,
  `create index if not exists shop_threads_shop_idx on shop_threads (shop_id, last_at desc)`,
  `create index if not exists shop_threads_user_idx on shop_threads (from_user, last_at desc)`,
  `create table if not exists shop_messages (
    id bigserial primary key,
    thread_id text not null references shop_threads(id) on delete cascade,
    sender text not null references users(id) on delete cascade,
    from_shop boolean not null default false,
    body text not null,
    at double precision not null
  )`,
  `create index if not exists shop_messages_thread_idx on shop_messages (thread_id, id)`,
  // Guides add themselves (a signed-in Google account, one profile each): where they guide, Instagram, the shops
  // they work with, and messages from anglers. Their messages share shop_threads: a thread belongs to a shop
  // (shop_id) or to a guide (guide_id), never both.
  `create table if not exists guides (
    id text primary key,
    slug text not null unique,
    user_id text not null references users(id) on delete cascade,
    name text not null,
    city text not null default '',
    state text not null default '',
    lat double precision,
    lon double precision,
    website text not null default '',
    instagrams jsonb not null default '[]'::jsonb,
    about text not null default '',
    rivers jsonb not null default '[]'::jsonb,
    waters text not null default '',
    trips jsonb not null default '[]'::jsonb,
    years int,
    credentials text not null default '',
    shops jsonb not null default '[]'::jsonb,
    status text not null default 'active',
    at double precision not null,
    updated double precision not null
  )`,
  `create unique index if not exists guides_user_idx on guides (user_id)`,
  `alter table shop_threads alter column shop_id drop not null`,
  `alter table shop_threads add column if not exists guide_id text references guides(id) on delete cascade`,
  `create index if not exists shop_threads_guide_idx on shop_threads (guide_id, last_at desc)`,
  `alter table guides enable row level security`,
  `alter table fly_shops enable row level security`,
  `alter table shop_members enable row level security`,
  `alter table shop_invites enable row level security`,
  `alter table shop_photos enable row level security`,
  `alter table shop_reports enable row level security`,
  `alter table shop_drafts enable row level security`,
  `alter table shop_threads enable row level security`,
  `alter table shop_messages enable row level security`,
  // The forum: threads and replies by named users (a saved name or Google), reports, and nothing else. Hidden rows are
  // never served; hidden_by says who hid them ('mod', 'author' or 'reports').
  `create table if not exists forum_threads (
    id text primary key,
    category text not null,
    title text not null,
    body text not null,
    author_id text not null references users(id) on delete cascade,
    author_name text not null,
    at double precision not null,
    last_at double precision not null,
    replies int not null default 0,
    pinned boolean not null default false,
    locked boolean not null default false,
    hidden boolean not null default false,
    hidden_by text not null default ''
  )`,
  `create index if not exists forum_threads_cat_idx on forum_threads (category, pinned desc, last_at desc)`,
  `create index if not exists forum_threads_last_idx on forum_threads (last_at desc)`,
  `create table if not exists forum_posts (
    id text primary key,
    thread_id text not null references forum_threads(id) on delete cascade,
    body text not null,
    author_id text not null references users(id) on delete cascade,
    author_name text not null,
    at double precision not null,
    hidden boolean not null default false,
    hidden_by text not null default ''
  )`,
  `create index if not exists forum_posts_thread_idx on forum_posts (thread_id, at)`,
  `create table if not exists forum_reports (
    kind text not null,
    target_id text not null,
    reporter_id text not null references users(id) on delete cascade,
    reason text not null default '',
    at double precision not null,
    primary key (kind, target_id, reporter_id)
  )`,
  `alter table forum_threads enable row level security`,
  `alter table forum_posts enable row level security`,
  `alter table forum_reports enable row level security`,
  // Georgia's weekly trout stocking report, read once a day: one row per stocking as the state printed it, and one row
  // saying when the report was last read. Public data; nothing in it belongs to a person.
  `create table if not exists ga_stockings (
    day text not null,
    county text not null,
    water text not null,
    week_from text not null default '',
    week_to text not null default '',
    seen double precision not null,
    primary key (day, county, water)
  )`,
  `create table if not exists ga_stocking_runs (
    id int primary key,
    at double precision not null default 0,
    ok boolean not null default false,
    ok_at double precision,
    week text not null default '',
    rows int not null default 0,
    skipped int not null default 0,
    error text not null default ''
  )`,
  `alter table ga_stockings enable row level security`,
  `alter table ga_stocking_runs enable row level security`,
  // The Fly Board: catch photos with a caption. 'live' photos show; 'held' ones wait for the site admin. The picture is kept
  // here as base64, like the shops' photos. Reports go in forum_reports with kind 'pin'.
  `create table if not exists board_pins (
    id text primary key,
    author_id text not null references users(id) on delete cascade,
    author_name text not null,
    fish text not null,
    inches double precision,
    river text not null,
    river_key text not null default '',
    caught_on text not null,
    fly text not null,
    hand int not null default 0,
    b64 text not null,
    width int not null,
    height int not null,
    status text not null default 'held',
    at double precision not null
  )`,
  `create index if not exists board_pins_live_idx on board_pins (status, at desc)`,
  `create index if not exists board_pins_author_idx on board_pins (author_id)`,
  `alter table board_pins enable row level security`,
  // Flyers share the board with the photos (lib/flyers.js): kind is 'photo', 'sale' or 'event', and the columns after it are the
  // flyer's. board_inquiries holds what people write to whoever posted one; only that person ever sees them.
  `alter table board_pins add column if not exists kind text not null default 'photo'`,
  `alter table board_pins add column if not exists title text not null default ''`,
  `alter table board_pins add column if not exists body text not null default ''`,
  `alter table board_pins add column if not exists price text not null default ''`,
  `alter table board_pins add column if not exists place text not null default ''`,
  `alter table board_pins add column if not exists starts_on text not null default ''`,
  `alter table board_pins add column if not exists ends_on text not null default ''`,
  `alter table board_pins add column if not exists time_note text not null default ''`,
  // The state a photo's fish was caught in, for the three-state challenge (lib/challenge.js): 'TN', 'NC', 'GA' or blank.
  `alter table board_pins add column if not exists state text not null default ''`,
  // When a photo that was missing its state, day or fish got them, so filling one in late can't jump the line. 0: it had them all along.
  `alter table board_pins add column if not exists filled_at double precision not null default 0`,
  `create table if not exists board_inquiries (
    id text primary key,
    pin_id text not null references board_pins(id) on delete cascade,
    from_id text not null references users(id) on delete cascade,
    name text not null,
    contact text not null,
    message text not null,
    seen boolean not null default false,
    at double precision not null
  )`,
  `create index if not exists board_inquiries_pin_idx on board_inquiries (pin_id)`,
  `alter table board_inquiries enable row level security`,
  // The Tennessee Master Angler tracker: each person's trophy-length fish. Private to the user.
  `create table if not exists master_catches (
    id text primary key,
    user_id text not null references users(id) on delete cascade,
    species text not null,
    inches double precision not null,
    caught_on text not null,
    water text not null default '',
    status text not null default 'caught',
    at double precision not null
  )`,
  `alter table master_catches add column if not exists b64 text not null default ''`,
  `create index if not exists master_catches_user_idx on master_catches (user_id)`,
  `alter table master_catches enable row level security`,
  // People who took themselves off the public Master Angler leaderboard (lib/master.js).
  `alter table users add column if not exists master_hidden boolean not null default false`,
  // The trophy species someone is going after (lib/master.js), as keys with commas between them.
  `alter table users add column if not exists hit_list text not null default ''`,
  // The same for the Trout Map's leaderboard (lib/trout.js).
  `alter table users add column if not exists trout_hidden boolean not null default false`,
  // What a site admin adds to or removes from the shops, guides and news pages (lib/listings.js). hidden = removed; the
  // name also removes an entry of the same name that ships in data/outfitters.json.
  `create table if not exists listings (
    id text primary key,
    kind text not null,
    name text not null,
    data jsonb not null default '{}'::jsonb,
    hidden boolean not null default false,
    by_user text not null default '',
    at double precision not null
  )`,
  `create unique index if not exists listings_kind_name_idx on listings (kind, lower(name))`,
  `alter table listings enable row level security`,
  // "Is this your shop?" (lib/claims.js): who asked for which shop or guide. listing is the directory line's name; page is
  // set instead of a line when it's a page the admin made. On a page, listing is the directory line it replaced.
  `alter table fly_shops add column if not exists phone text not null default ''`,
  `alter table fly_shops add column if not exists address text not null default ''`,
  `alter table fly_shops add column if not exists listing text not null default ''`,
  `alter table guides add column if not exists phone text not null default ''`,
  `alter table guides add column if not exists listing text not null default ''`,
  `create unique index if not exists fly_shops_listing_idx on fly_shops (lower(listing)) where listing <> ''`,
  `create unique index if not exists guides_listing_idx on guides (lower(listing)) where listing <> ''`,
  `create table if not exists shop_claims (
    id text primary key,
    kind text not null,
    listing text not null,
    page text not null default '',
    user_id text not null references users(id) on delete cascade,
    name text not null default '',
    role text not null default '',
    phone text not null default '',
    status text not null default 'pending',
    at double precision not null,
    decided_at double precision
  )`,
  `create unique index if not exists shop_claims_open_idx on shop_claims (user_id, kind, page, lower(listing)) where status = 'pending'`,
  // A misspelled town on one guide's page, put right once.
  `update guides set city = 'Brentwood' where city = 'Brentwoord'`,
  `alter table shop_claims enable row level security`,
  // A trout life list belongs to the person, not to a club membership: it works with no club and survives leaving one. Rows
  // from before this move over to the member's user. b64 is the catch's photo; hero is when it was picked for the top of
  // the species card (0 = not picked).
  ...SCHEMA_CATCHES,
  // Photos on forum threads and replies (lib/forum-photos.js). kind is 'thread' or 'post', target_id that thread or reply;
  // 'live' ones show and 'held' ones wait for the site admin.
  `create table if not exists forum_photos (
    id text primary key,
    kind text not null,
    target_id text not null,
    author_id text not null references users(id) on delete cascade,
    ord int not null default 0,
    b64 text not null,
    width int not null,
    height int not null,
    status text not null default 'held',
    at double precision not null
  )`,
  `create index if not exists forum_photos_target_idx on forum_photos (target_id)`,
  `alter table forum_photos enable row level security`,
  // Lists saved as strings before q() sent them as text, put right once. The index after them marks it done.
  `update clubs set waters = (waters #>> '{}')::jsonb where jsonb_typeof(waters) = 'string'`,
  `update fly_shops set rivers = (rivers #>> '{}')::jsonb where jsonb_typeof(rivers) = 'string'`,
  `update shop_reports set hatches = (hatches #>> '{}')::jsonb where jsonb_typeof(hatches) = 'string'`,
  `update shop_reports set flies = (flies #>> '{}')::jsonb where jsonb_typeof(flies) = 'string'`,
  `update guides set instagrams = (instagrams #>> '{}')::jsonb where jsonb_typeof(instagrams) = 'string'`,
  `update guides set rivers = (rivers #>> '{}')::jsonb where jsonb_typeof(rivers) = 'string'`,
  `update guides set trips = (trips #>> '{}')::jsonb where jsonb_typeof(trips) = 'string'`,
  `update guides set shops = (shops #>> '{}')::jsonb where jsonb_typeof(shops) = 'string'`,
  `update listings set data = (data #>> '{}')::jsonb where jsonb_typeof(data) = 'string'`,
  `create index if not exists guides_rivers_idx on guides using gin (rivers)`,
  // The "Test Shop" listing comes off the public site once, at Edward's request; the admin can still put it back. The index after it marks it done.
  `update fly_shops set status = 'hidden' where slug = 'test-shop' and to_regclass('public.fly_shops_status_idx') is null`,
  `create index if not exists fly_shops_status_idx on fly_shops (status)`,
  // The same for the "Edward Hill Guided Trips" test listing.
  `update guides set status = 'hidden' where slug = 'edward-hill-guided-trips' and to_regclass('public.guides_status_idx') is null`,
  `create index if not exists guides_status_idx on guides (status)`,
  // What each page said when Bing was last told about it (lib/indexnow.js).
  `create table if not exists index_pings (path text primary key, hash text not null, at double precision not null)`,
  `alter table index_pings enable row level security`,
  // How many devices came by each day (lib/visits.js). A count and nothing else.
  `create table if not exists visits (day text primary key, n int not null default 0)`,
  `alter table visits enable row level security`,
  // A saved name whose things moved to the person's existing Google account, so it isn't counted as a second signup.
  `alter table users add column if not exists merged boolean not null default false`,
  // Who has the site open right now (lib/live.js): random ids, deleted minutes after they leave.
  `create table if not exists live (id text primary key, at bigint not null, since bigint not null)`,
  `alter table live enable row level security`,
  // The connection a report came over, scrambled (lib/auth.js keyed), so one person with several names counts once.
  `alter table forum_reports add column if not exists conn text not null default ''`,
  // How many times each page was opened each day (lib/visits.js). Also a count and nothing else.
  `create table if not exists page_views (day text not null, path text not null, n int not null default 0, primary key (day, path))`,
  `alter table page_views enable row level security`,
  // How many of each day's visitors came from each town, as Vercel guesses it from the connection. Counts only.
  `create table if not exists visit_places (day text not null, country text not null, region text not null default '', city text not null default '', n int not null default 0, primary key (day, country, region, city))`,
  `alter table visit_places enable row level security`,
  // How many times each tracked action (an Analytics event's name, nothing else about it) happened each day.
  `create table if not exists event_counts (day text not null, name text not null, n int not null default 0, primary key (day, name))`,
  `alter table event_counts enable row level security`,
  // The admin's home internet, left out of the counts above (lib/visits.js): one row, a keyed hash, never the address.
  `create table if not exists home_net (id int primary key, key text not null, at double precision not null)`,
  `alter table home_net enable row level security`,
  // Profiles (lib/profiles.js), one for each account that saved one. id and photo_id are random, so the page never shows an
  // account's own id. 'live' ones show, 'held' ones wait for the site admin and 'down' ones are empty; watched means the
  // admin or enough reports took one down, so the next is looked at first.
  `create table if not exists profiles (
    user_id text primary key references users(id) on delete cascade,
    id text not null unique,
    first_name text not null default '',
    about text not null default '',
    photo_id text not null default '',
    b64 text not null default '',
    width int not null default 0,
    height int not null default 0,
    status text not null default 'held',
    watched boolean not null default false,
    at double precision not null,
    updated double precision not null
  )`,
  `create index if not exists profiles_live_idx on profiles (status, at desc)`,
  `create index if not exists profiles_photo_idx on profiles (photo_id)`,
  `alter table profiles enable row level security`,
  // The live chat (lib/chat.js). A message with no to_id is in the room everyone sees.
  `create table if not exists chat_msgs (id text primary key, from_id text not null references users(id) on delete cascade, to_id text references users(id) on delete cascade, body text not null, at double precision not null, seen boolean not null default false, hidden boolean not null default false, gone boolean not null default false, conn text not null default '')`,
  `create index if not exists chat_msgs_at_idx on chat_msgs (at)`,
  `create index if not exists chat_msgs_to_idx on chat_msgs (to_id, at)`,
  `alter table chat_msgs enable row level security`,
  `create table if not exists chat_here (user_id text primary key references users(id) on delete cascade, at double precision not null)`,
  `alter table chat_here enable row level security`,
  `create table if not exists chat_blocks (user_id text not null references users(id) on delete cascade, blocked_id text not null references users(id) on delete cascade, primary key (user_id, blocked_id))`,
  `alter table chat_blocks enable row level security`,
  `create table if not exists chat_reports (msg_id text not null references chat_msgs(id) on delete cascade, reporter_id text not null references users(id) on delete cascade, at double precision not null, conn text not null default '', primary key (msg_id, reporter_id))`,
  `alter table chat_reports enable row level security`,
  `create table if not exists chat_bans (user_id text primary key references users(id) on delete cascade, at double precision not null, conn text not null default '')`,
  `alter table chat_bans enable row level security`,
  `alter table sessions enable row level security`,
  // The admin page's last look at Google Search Console (lib/search-console.js): one row, totals only.
  `create table if not exists search_reading (id int primary key, data text not null, at double precision not null)`,
  `alter table search_reading enable row level security`,
  // Requests to the MCP server each day, by kind of caller and tool (lib/mcp-count.js); tool is empty for anything but a tool's use.
  `create table if not exists mcp_calls (day text not null, who text not null, tool text not null default '', n int not null default 0, primary key (day, who, tool))`,
  `alter table mcp_calls enable row level security`,
  // What visitors would like built (lib/feedback.js); user_id is empty for someone who isn't signed in.
  `create table if not exists feedback (id text primary key, user_id text references users(id) on delete cascade, body text not null, page text not null default '', at double precision not null, done boolean not null default false)`,
  `alter table feedback enable row level security`,
  // The Cast Map (lib/castmap.js): who is going to which river on which day. One a day for each person, deleted once the day is over.
  `create table if not exists cast_trips (
    id text primary key,
    user_id text not null references users(id) on delete cascade,
    river text not null,
    day text not null,
    named boolean not null default true,
    company boolean not null default true,
    at double precision not null,
    unique (user_id, day)
  )`,
  `create index if not exists cast_trips_day_idx on cast_trips (day)`,
  `alter table cast_trips enable row level security`,
  `alter table users add column if not exists cast_color text not null default ''`,
  // Pinned on the US Fly Board (lib/board.js). With no state given, that is what keeps it off the home board.
  `alter table board_pins add column if not exists us boolean not null default false`,
  // Points on the Cast Map: one row for each spot someone has claimed. `spot` is a code that can't be read back to a river.
  `create table if not exists cast_spots (
    user_id text not null references users(id) on delete cascade,
    spot text not null,
    day text not null,
    named boolean not null default true,
    primary key (user_id, spot)
  )`,
  `alter table cast_spots enable row level security`,
  // Friends who tapped "I'm in" on someone's Cast Map link. It goes with the river the trip was on then: when the figure moves, or comes off, so does the list.
  `create table if not exists cast_joins (
    id text primary key,
    trip_id text not null,
    river text not null,
    user_id text not null references users(id) on delete cascade,
    name text not null,
    at double precision not null,
    unique (trip_id, user_id)
  )`,
  `alter table cast_joins enable row level security`,
  // What broke for a visitor (lib/errors.js), and what the admin has ticked off: until is when a mark was made, or far ahead for "stop showing".
  `create table if not exists page_errors (id bigint generated always as identity primary key, at double precision not null, kind text not null, path text not null, what text not null default '', came text not null default '', device text not null default '')`,
  `create index if not exists page_errors_at on page_errors (at)`,
  `alter table page_errors enable row level security`,
  `create table if not exists page_errors_done (kind text not null, path text not null, what text not null default '', until double precision not null, primary key (kind, path, what))`,
  `alter table page_errors_done enable row level security`,
  // Upvotes on the News page (lib/news-votes.js). The headline is kept with each one, since most stories come from feeds and are kept nowhere else.
  `create table if not exists news_votes (
    user_id text not null references users(id) on delete cascade,
    url text not null,
    title text not null,
    source text not null default '',
    at double precision not null,
    primary key (user_id, url)
  )`,
  `create index if not exists news_votes_url on news_votes (url)`,
  `alter table news_votes enable row level security`,
];

// Every statement above can be run again without harm, so changing the database means adding statements to the end of SCHEMA
// (in the same commit as the code that needs them) and nothing else. Which lists have run is kept in the database, by
// fingerprint: a new list runs once, on the first request after a deploy, and every later start asks one short question.
// Each fingerprint gets its own row, so a preview deployment with a longer list doesn't make the live site run its own again.
// Only add. A column or table the live code still uses can't be dropped or renamed here, since old and new code run side by
// side during a deploy.
export const SCHEMA_ID = createHash("sha256").update(SCHEMA.join("\n")).digest("hex").slice(0, 32);
const LOCK = 7315001;   // any number, as long as nothing else in this database takes the same advisory lock
const SCHEMA_MS = 25000;

async function schemaDone() {
  try {
    return (await q("select 1 as x from schema_applied where id = $1", [SCHEMA_ID])).length > 0;
  } catch (e) {
    if (e && e.code === "42P01") return false;   // no such table: a new database, or one from before this was kept
    throw e;
  }
}

// The whole list in one trip and one transaction: another request never sees it half done, and a failure leaves nothing
// behind. Two instances starting together take turns on the lock. lock_timeout keeps a busy table from holding visitors up;
// the next request tries again.
async function applySchema() {
  const all = [
    `select set_config('lock_timeout', '5s', true), pg_advisory_xact_lock(${LOCK})`,
    ...SCHEMA,
    `create table if not exists schema_applied (id text primary key, at timestamptz not null default now())`,
    `alter table schema_applied enable row level security`,
    `insert into schema_applied (id) values ('${SCHEMA_ID}') on conflict do nothing`,
  ].join(";\n");
  await inLane((sql) => within(SCHEMA_MS, sql.unsafe(all)), false);
}

let ready = null;

// Brings the database up to date on first use, once per server instance.
export function ensureSchema() {
  if (!ready) {
    ready = (async () => { if (!(await schemaDone())) await applySchema(); })().catch((e) => {
      ready = null;
      // Another request was using a table for the whole wait (55P03), or the two waited on each other (40P01).
      throw e && ["55P03", "40P01"].includes(e.code) ? new HttpError(503, "The site is updating. Try again in a moment.") : e;
    });
  }
  return ready;
}
