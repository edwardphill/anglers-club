// Sessions (a saved name or Google), club membership and rate limits.
import crypto from "node:crypto";
import { q, tx } from "./db.js";
import { HttpError, str } from "./http.js";

export const newToken = () => crypto.randomBytes(32).toString("base64url");
export const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
export const newId = (prefix, bytes = 8) => prefix + crypto.randomBytes(bytes).toString("hex");

const bearer = (req) => String(req.headers?.authorization || "").replace(/^Bearer\s+/i, "").trim();
export const firstName = (name) => String(name || "").trim().split(/\s+/)[0].slice(0, 30);
export const userOut = (u) => ({ id: u.id, email: u.email || "", name: u.name || "", picture: u.picture || "", google: !!u.g });
// A profile as the browser gets it (lib/profiles.js), and the caller's own for the name in the header: null until it's up.
export const profileOut = (r) => ({ id: r.id, first: r.first_name, about: r.about, photo: r.photo_id ? `/members/photo/${r.photo_id}.jpg?w=400` : "" });
export async function myCard(u) {
  const [r] = u && u.g ? await q("select id, first_name, about, photo_id from profiles where user_id = $1 and status = 'live'", [u.id]) : [];
  return r ? profileOut(r) : null;
}
// A name someone types: one line, no control characters, 30 characters at most.
export const cleanName = (v) => String(typeof v === "string" ? v : "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 30);

// Names kept for the site itself, however they're spaced, capitalized or dressed up. Only the admin can use them.
const LOOKS = { "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "@": "a", "$": "s", "!": "i", "|": "l", "а": "a", "е": "e", "і": "i", "о": "o", "р": "p", "с": "c", "у": "y", "ѕ": "s", "һ": "h", "ԁ": "d", "ӏ": "l" };
export function reservedName(name) {
  const plain = String(name || "").normalize("NFKD").replace(/[\u0300-\u036f\u00ad\u200b-\u200f\u2060\ufeff]/g, "").toLowerCase();
  // Read both ways: digits as the letters they pass for, and digits dropped ("Admin 1").
  return [plain.replace(/./gu, (c) => LOOKS[c] || c), plain.replace(/\d+/g, " ").replace(/./gu, (c) => LOOKS[c] || c)].some((s) => {
    const words = s.replace(/[^a-z]+/g, " ").trim(), run = words.replace(/ /g, "").replace(/i/g, "l");
    return /\b(admin|administrator|moderator|webmaster)\b/.test(words) || /\bedward (p )?hill\b/.test(words) || /^edwardp?hlll$/.test(run)
      || /^(site|the)?(admln|admlnlstrator|moderator|webmaster)$/.test(run) || /tennesseevalleyangler|tvangler/.test(run);
  });
}
export function ownName(user, name) {
  if (name && reservedName(name) && !isAdmin(user)) throw new HttpError(400, "That name is kept for the people who run this site. Please use another.");
  return name;
}

// A Google sign-in nobody has used for this long ends, so a phone that was sold or lost doesn't stay signed in for good. A saved
// name doesn't: it lives only on that device, so ending it would lose the person's list with no way back.
export const IDLE_DAYS = 180;

// The signed-in user behind the request's bearer token, or null.
export async function currentUser(req) {
  const token = bearer(req);
  if (!token) return null;
  const rows = await q(
    `select u.id, u.email, u.name, u.picture, (u.google_sub is not null) as g, s.seen
     from sessions s join users u on u.id = s.user_id where s.token_hash = $1`,
    [sha(token)],
  );
  if (!rows.length) return null;
  const now = Date.now();
  if (rows[0].g && !(rows[0].seen > now - IDLE_DAYS * 24 * 3600e3)) {
    await q("delete from sessions where token_hash = $1", [sha(token)]);
    return null;
  }
  if (!(rows[0].seen > now - 6 * 3600e3)) await q("update sessions set seen = $2 where token_hash = $1", [sha(token), now]);
  return rows[0];
}

export async function requireUser(req) {
  const u = await currentUser(req);
  if (!u) throw new HttpError(401, "Add your name to continue.");
  return u;
}

// Unread messages about this person's Fly Board flyers (lib/flyers.js), for the count in the menu. Here and not there so
// api/auth.js doesn't load the board and its data files.
export async function newAsks(user) {
  const [r] = await q("select count(*)::int as n from board_inquiries i join board_pins p on p.id = i.pin_id where p.author_id = $1 and not i.seen", [user.id]);
  return r.n;
}

// Site admins list shops on a dealer's behalf and invite the people who run them. Set ADMIN_EMAILS in
// Vercel (comma separated); only a Google sign-in with a verified address counts.
export const adminEmails = () => String(process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
export function isAdmin(user) {
  if (!user || !user.g || !user.email) return false;
  return adminEmails().includes(String(user.email).toLowerCase());
}

// Shop and guide claims waiting for the site admin (lib/claims.js), for the count in the admin's menu.
export async function waitingClaims() {
  const [r] = await q("select count(*)::int as n from shop_claims where status = 'pending'");
  return r.n;
}

// Visitors' suggestions the admin hasn't ticked off (lib/feedback.js), for the count in the admin's menu.
export async function waitingFeedback() {
  const [r] = await q("select count(*)::int as n from feedback where not done");
  return r.n;
}

// The caller's membership in this club, or null when they haven't taken part yet (or aren't named).
export async function findMember(req, clubId) {
  const user = await currentUser(req);
  if (!user) return null;
  const rows = await q(
    "select id, club_id, handle, role from members where club_id = $1 and user_id = $2",
    [str(clubId, 80), user.id],
  );
  return rows.length ? { ...rows[0], user } : null;
}

// The caller as a member of this club, for anything that writes. Clubs are open: a named person
// who posts, RSVPs or comments is added to the club on the spot. 401 when they haven't given a
// name yet; 403 when the organizer removed them.
export async function requireMember(req, clubId) {
  const user = await requireUser(req);
  const club = str(clubId, 80);
  const [c] = await q("select id from clubs where id = $1", [club]);
  if (!c) throw new HttpError(404, "That club isn't here anymore.");
  const [had] = await q("select id, club_id, handle, role from members where club_id = $1 and user_id = $2", [club, user.id]);
  if (had && had.role === "removed") throw new HttpError(403, "The organizer removed you from this club.");
  if (had) return { ...had, user };
  await limit(`join:${user.id}`, 30, 60 * 60e3, "That's a lot of clubs in an hour. Try again later.");
  const id = newId("m");
  await q(
    `insert into members (id, club_id, handle, role, user_id, at) values ($1, $2, $3, 'member', $4, $5)
     on conflict (club_id, user_id) where user_id is not null do nothing`,
    [id, club, cleanName(user.name) || "Angler", user.id, Date.now()],
  );
  const [m] = await q("select id, club_id, handle, role from members where club_id = $1 and user_id = $2", [club, user.id]);
  if (m.role === "removed") throw new HttpError(403, "The organizer removed you from this club.");
  return { ...m, user };
}

// Attaches memberships this device held in the password days (a per-club token) to a user,
// unless the user is already in that club. Returns the clubs that moved over.
export async function linkLegacy(userId, links) {
  const linked = [];
  for (const l of (Array.isArray(links) ? links : []).slice(0, 20)) {
    const club = str(l && l.club, 80), t = str(l && l.token, 200);
    if (!club || !t) continue;
    const rows = await q(
      `update members set user_id = $3 where club_id = $1 and token_hash = $2 and user_id is null
         and not exists (select 1 from members m2 where m2.club_id = $1 and m2.user_id = $3)
       returning club_id`,
      [club, sha(t), userId],
    );
    if (!rows.length) continue;
    linked.push(club);
    // The life list kept under that membership becomes the person's own.
    await q("update catches c set user_id = m.user_id, member_id = null from members m where c.member_id = m.id and m.user_id = $1", [userId]);
  }
  return linked;
}

// Everything a person can own, by table and column. A new table that belongs to a user goes here, or what they did under a saved
// name is left behind when they sign in to the Google account they already had (tests/merge.test.mjs checks the list).
export const OWNED = [["catches", "user_id"], ["master_catches", "user_id"], ["board_pins", "author_id"], ["forum_threads", "author_id"], ["forum_posts", "author_id"],
  ["forum_photos", "author_id"], ["shop_threads", "from_user"], ["shop_messages", "sender"], ["chat_msgs", "from_id"], ["chat_msgs", "to_id"], ["board_inquiries", "from_id"], ["feedback", "user_id"]];

// Folds a saved name on one device into the Google account the same person already has. All of it happens or none of it, so
// nobody ends up with half their things on each.
export const mergeGuest = (guest, user) => tx(async (q) => {
  await q(
    `update members set user_id = $2 where user_id = $1
       and not exists (select 1 from members m2 where m2.club_id = members.club_id and m2.user_id = $2)`,
    [guest, user],
  );
  for (const [table, col] of OWNED) await q(`update ${table} set ${col} = $2 where ${col} = $1`, [guest, user]);
  // A river they asked for under both names counts once.
  await q("update river_requests r set user_id = $2 where user_id = $1 and not exists (select 1 from river_requests o where o.key = r.key and o.user_id = $2)", [guest, user]);
  await q("delete from river_requests where user_id = $1", [guest]);
  // So does saying "I'm in" to the same friend.
  await q("update cast_joins j set user_id = $2 where user_id = $1 and not exists (select 1 from cast_joins o where o.trip_id = j.trip_id and o.user_id = $2)", [guest, user]);
  await q("delete from cast_joins where user_id = $1", [guest]);
  // Blocks and a chat ban follow the person.
  await q("insert into chat_blocks (user_id, blocked_id) select $2, blocked_id from chat_blocks where user_id = $1 and blocked_id <> $2 on conflict do nothing", [guest, user]);
  await q("insert into chat_blocks (user_id, blocked_id) select user_id, $2 from chat_blocks where blocked_id = $1 and user_id <> $2 on conflict do nothing", [guest, user]);
  await q("insert into chat_bans (user_id, at, conn) select $2, at, conn from chat_bans where user_id = $1 on conflict do nothing", [guest, user]);
  // Someone who took themselves off a leaderboard (Master Angler, Trout Map) stays off it. The hit list picked on this device
  // comes along when the account has none.
  await q("update users set hit_list = g.hit_list from users g where users.id = $1 and g.id = $2 and users.hit_list = ''", [user, guest]);
  for (const col of ["master_hidden", "trout_hidden"]) await q(`update users set ${col} = true where id = $1 and exists (select 1 from users g where g.id = $2 and g.${col})`, [user, guest]);
  await q("delete from sessions where user_id = $1", [guest]);
  await q("update users set merged = true where id = $1", [guest]);
});

// A one-way stand-in for something the database shouldn't hold as it is (a connection's address), keyed with a secret that
// isn't in the database, so it can be compared but not turned back.
const SECRET = () => process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || "local";
export const keyed = (s) => crypto.createHmac("sha256", SECRET()).update(String(s)).digest("hex").slice(0, 32);

// The part of a key before its first ":" stays readable; an address or a person's id after it doesn't.
const attemptKey = (key) => { const i = key.indexOf(":"); return i < 0 ? key : key.slice(0, i + 1) + keyed(key); };
const KEEP_MS = 48 * 3600e3;   // longer than any window below

// Counts attempts per key inside a rolling window and refuses past `max`.
export async function limit(key, max, windowMs, message) {
  const now = Date.now();
  if (Math.random() < 0.02) await q("delete from attempts where since < $1", [now - KEEP_MS]);
  const rows = await q(
    `insert into attempts (key, n, since) values ($1, 1, $2)
     on conflict (key) do update set
       n = case when attempts.since < $3 then 1 else attempts.n + 1 end,
       since = case when attempts.since < $3 then $2 else attempts.since end
     returning n`,
    [attemptKey(key), now, now - windowMs],
  );
  if (rows[0] && rows[0].n > max) {
    throw new HttpError(429, message || "Too many tries. Wait a few minutes and try again.");
  }
}
