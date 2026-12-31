// Live chat between people on the site: one room for everyone, open while two or more people are on (lib/live.js), and
// one-to-one messages from there. There is no open connection to push through, so an open chat asks every few seconds (public/chat.js).
//   GET  /api/chat?op=peek             unread messages, when the room last had one, three people who have it open, and reports for the admin; asked while the chat is shut
//   GET  /api/chat?with=<user id>      the room, or with someone's id the messages between the two; who has the chat open; the caller's conversations
//   GET  /api/chat?op=reported         admin: messages someone reported
//   POST /api/chat { op: "clear", user }   deletes the conversation with someone, for both
//   POST /api/chat { op: "say", body, to }     { op: "report", id }     { op: "block" | "unblock", user }
//   POST /api/chat { op: "delete" | "keep", id } | { op: "ban" | "unban", user }     admin only
// served by api/forum.js, see lib/board-api.js for why.
import { route, readBody, str, clientIp, HttpError } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, requireUser, isAdmin, limit, newId, firstName, keyed } from "./auth.js";
import { LIVE_MS } from "./live.js";
import { profilesFor } from "./profiles.js";

export const CHAT = {
  max: 500,                     // characters
  dayMs: 24 * 3600e3,           // how long the room's messages last, and one-to-one messages for someone with only a typed name; a Google sign-in keeps them
  hereMs: 25e3,                 // someone whose chat hasn't asked for this long has shut it
  hideAt: 2,                    // reports from this many different connections take a message out of the room; typed names are free, so names aren't counted
};
// The connection a message came from, scrambled. It is only used to keep out someone who was banned and typed a new name.
// It is keyed with a secret the database doesn't hold, and cleared from messages after a day.
const conn = (req) => keyed("chat:" + clientIp(req));
const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|co|ru|xyz|info|biz|me|ly|shop|site|online|top|app|link|gg)\b/i;
// Slurs only. Ordinary swearing is left to people's reports.
const SLUR = /\b(?:n+[i1!]+gg+(?:[e3]+r+|[a@]+)s?|f+[a@]+gg*[o0]+t+s?|k+[i1!]+k+[e3]+s?|sp[i1!]+c+s?|ch[i1!]+n+ks?|tr[a@]nn(?:y|ies)|r[e3]t[a@]rd(?:s|ed)?|w[e3]tb[a@]cks?)\b/i;

const mayTalk = async (req, user) => {
  const [b] = await q("select user_id from chat_bans where user_id = $1 or conn = $2 order by (user_id = $1) desc limit 1", [user.id, conn(req)]);
  if (b && b.user_id === user.id) throw new HttpError(403, "You can't post in the chat.");
  // Phones share connections, so a stranger on a banned one gets in with a Google sign-in.
  if (b && !user.g) throw new HttpError(403, "Sign in with Google to chat from this connection.");
};
const admin = (user) => { if (!isAdmin(user)) throw new HttpError(403, "Only the site admin can do that."); };
// Either one blocking the other keeps them apart both ways. `other` is a column.
const apart = (other) => `exists (select 1 from chat_blocks b where (b.user_id = $1 and b.blocked_id = ${other}) or (b.user_id = ${other} and b.blocked_id = $1))`;

async function people(me) {
  const rows = await q(`select u.id, u.name from chat_here h join users u on u.id = h.user_id where h.at > $2 and u.id <> $1 and not ${apart("u.id")}
    and not exists (select 1 from chat_bans x where x.user_id = u.id) order by u.name limit 50`, [me, Date.now() - CHAT.hereMs]);
  return rows.map((r) => ({ id: r.id, uid: r.id, name: firstName(r.name) || "Angler" }));
}
// How far back the caller's own conversations go.
const since = (user) => (user && user.g ? 0 : Date.now() - CHAT.dayMs);
// Everyone the caller has messages with, the newest first.
async function talks(user) {
  const me = user.id;
  const rows = await q(`select u.id, u.name, max(m.at) as at, (count(*) filter (where m.to_id = $1 and not m.seen))::int as unread
    from chat_msgs m join users u on u.id = case when m.from_id = $1 then m.to_id else m.from_id end
    where (m.to_id = $1 or (m.from_id = $1 and m.to_id is not null)) and not m.gone and m.at > $2 and not ${apart("u.id")} group by u.id, u.name order by 3 desc limit 30`, [me, since(user)]);
  return rows.map((r) => ({ id: r.id, uid: r.id, name: firstName(r.name) || "Angler", unread: r.unread }));
}
// Adds each person's member profile (photo, first name, a line about them), for those who have one up.
async function faces(lists) {
  const all = lists.flat(), p = await profilesFor(all.map((x) => x.uid));
  for (const x of all) { const f = p[x.uid]; if (f) { x.name = f.first; x.face = f; } delete x.uid; }
}
const out = (me) => (r) => ({ id: r.id, uid: r.from_id, name: firstName(r.name) || "Angler", body: r.body, at: Number(r.at), ...(me ? { from: r.from_id, mine: r.from_id === me } : {}) });

async function read(req) {
  // An open chat asks 15 times a minute; this leaves room for a busy household or shop.
  await limit(`chat-read:${conn(req)}`, 3000, 10 * 60e3, "That's a lot of requests from this connection. Wait a few minutes.");
  const user = await currentUser(req), me = user ? user.id : "", op = str(req.query && req.query.op, 20), now = Date.now();
  if (op === "reported") {
    admin(user);
    const rows = await q(`select m.id, m.from_id, m.to_id, m.body, m.at, u.name, u.email, (select count(*)::int from chat_reports r where r.msg_id = m.id) as n, exists (select 1 from chat_bans b where b.user_id = m.from_id) as banned
      from chat_msgs m join users u on u.id = m.from_id where exists (select 1 from chat_reports r where r.msg_id = m.id) order by m.at desc limit 100`);
    return { reported: rows.map((r) => ({ id: r.id, from: r.from_id, name: r.name, email: r.email, body: r.body, at: Number(r.at), private: !!r.to_id, reports: r.n, banned: r.banned })) };
  }
  if (op === "peek") {
    const [r] = await q(`select (select coalesce(max(m.at), 0) from chat_msgs m where m.to_id is null and not m.hidden and m.at > $2 and m.from_id <> $1 and not ${apart("m.from_id")}) as last,
      (select count(*)::int from chat_msgs m where m.to_id = $1 and not m.seen and not m.gone and m.at > $3 and not ${apart("m.from_id")}) as unread`, [me, now - CHAT.dayMs, since(user)]);
    const [w] = isAdmin(user) ? await q("select count(distinct msg_id)::int as n from chat_reports") : [{ n: 0 }];
    const here = (await people(me)).slice(0, 3); await faces([here]);   // whose photos the closed chat shows
    return { last: Number(r.last), unread: r.unread, reports: w.n, here: here.map(({ id, ...p }) => p) };
  }
  const other = str(req.query && req.query.with, 60);
  if (user) await q("insert into chat_here (user_id, at) values ($1, $2) on conflict (user_id) do update set at = excluded.at", [me, now]);
  let rows;
  if (other) {
    if (!user) throw new HttpError(401, "Sign in to see your messages.");
    rows = await q(`select m.id, m.from_id, m.body, m.at, u.name from chat_msgs m join users u on u.id = m.from_id
      where ((m.from_id = $1 and m.to_id = $2) or (m.from_id = $2 and m.to_id = $1)) and not m.gone and m.at > $3 and not ${apart("$2")}
        and not exists (select 1 from chat_reports r where r.msg_id = m.id and r.reporter_id = $1) order by m.at desc limit 100`, [me, other, since(user)]);
    await q("update chat_msgs set seen = true where to_id = $1 and from_id = $2 and not seen", [me, other]);
  } else {
    rows = await q(`select m.id, m.from_id, m.body, m.at, u.name from chat_msgs m join users u on u.id = m.from_id
      where m.to_id is null and not m.hidden and m.at > $2 and not ${apart("m.from_id")}
        and not exists (select 1 from chat_reports r where r.msg_id = m.id and r.reporter_id = $1) order by m.at desc limit 100`, [me, now - CHAT.dayMs]);
  }
  const [live] = await q("select count(*)::int as n from live where at >= $1", [now - LIVE_MS]);
  const here = await people(me), msgs = rows.reverse().map(out(me)), chats = user ? await talks(user) : [];
  await faces([here, msgs, chats]);
  return { n: live.n, msgs, here: user ? here : here.map(({ id, ...p }) => p), talks: chats, canTalk: !!user, saves: !!(user && user.g), google: !!process.env.GOOGLE_CLIENT_ID, admin: isAdmin(user) };
}

async function say(req, user, b) {
  await mayTalk(req, user);
  const body = (typeof b.body === "string" ? b.body : "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]+/g, " ").replace(/\s+/g, " ").trim(), to = str(b.to, 60), now = Date.now();
  if (!body) throw new HttpError(400, "Write a message first.");
  if (body.length > CHAT.max) throw new HttpError(400, `Keep it under ${CHAT.max} characters.`);
  if (LINK.test(body)) throw new HttpError(400, "Links can't be sent in the chat.");
  if (SLUR.test(body)) throw new HttpError(400, "That can't be sent here.");
  await limit(`chat:${user.id}`, 12, 60e3, "Slow down a little. Try again in a minute.");
  await limit(`chat-day:${user.id}`, 400, 24 * 3600e3, "That's a lot of messages for one day. Try again tomorrow.");
  // New names are free, so the connection is limited too.
  await limit(`chat-ip-min:${conn(req)}`, 30, 60e3, "Slow down a little. Try again in a minute.");
  await limit(`chat-ip:${conn(req)}`, 1000, 24 * 3600e3, "That's a lot of messages from this connection today. Try again tomorrow.");
  if (to) {
    const [u] = await q(`select u.id, ${apart("u.id")} as apart, exists (select 1 from chat_msgs m where (m.from_id = $1 and m.to_id = u.id) or (m.from_id = u.id and m.to_id = $1)) as known,
      (exists (select 1 from chat_here h where h.user_id = u.id) or exists (select 1 from chat_msgs m where m.from_id = u.id)) as chats from users u where u.id = $2`, [user.id, to]);
    // Only people who have used the chat can be written to.
    if (!u || u.id === user.id || u.apart || !(u.known || u.chats)) throw new HttpError(403, "That message can't be sent.");
    if (!u.known) for (const [k, n] of [[user.id, 10], [conn(req), 30]]) await limit(`chat-new:${k}`, n, 24 * 3600e3, "That's a lot of new people in one day. Try again tomorrow.");
  } else {
    const [live] = await q("select count(*)::int as n from live where at >= $1", [now - LIVE_MS]);
    if (live.n < 2) throw new HttpError(409, "You're the only one on the site right now.");
  }
  // Old messages go, except the conversations of someone signed in with Google and reported ones the admin hasn't looked at.
  await q(`delete from chat_msgs m where m.at < $1 and not exists (select 1 from chat_reports r where r.msg_id = m.id)
    and not (m.to_id is not null and exists (select 1 from users g where g.id in (m.from_id, m.to_id) and g.google_sub is not null))`, [now - CHAT.dayMs]);
  await q("update chat_msgs set conn = '' where at < $1 and conn <> ''", [now - CHAT.dayMs]);
  await q("delete from chat_here where at < $1", [now - CHAT.dayMs]);
  const id = newId("cm", 8);
  await q("insert into chat_msgs (id, from_id, to_id, body, at, conn) values ($1, $2, $3, $4, $5, $6)", [id, user.id, to || null, body, now, conn(req)]);
  return { ok: true, id };
}

async function report(req, user, id) {
  await mayTalk(req, user);
  for (const [k, n] of [[user.id, 20], [conn(req), 40]]) await limit(`chat-report:${k}`, n, 24 * 3600e3, "That's the day's limit of reports.");
  const [m] = await q("select from_id, to_id from chat_msgs where id = $1", [id]);
  if (!m || (m.to_id && m.to_id !== user.id)) throw new HttpError(404, "That message isn't here anymore.");
  if (m.from_id === user.id) throw new HttpError(400, "That's your own message.");
  await q("insert into chat_reports (msg_id, reporter_id, at, conn) values ($1, $2, $3, $4) on conflict do nothing", [id, user.id, Date.now(), conn(req)]);
  await q("update chat_msgs set hidden = true where id = $1 and (select count(distinct conn) from chat_reports where msg_id = $1) >= $2", [id, CHAT.hideAt]);
  return { ok: true };
}

export const chatApi = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  if (req.method === "GET") return await read(req);
  const b = readBody(req), op = str(b.op, 20), id = str(b.id, 40), who = str(b.user, 60), user = await requireUser(req);
  if (op === "say") return await say(req, user, b);
  if (op === "report") return await report(req, user, id);
  if (op === "block") {
    if (!who || who === user.id || !(await q("select 1 from users where id = $1", [who])).length) throw new HttpError(404, "That person isn't here anymore.");
    await limit(`chat-block:${user.id}`, 100, 24 * 3600e3);
    await q("insert into chat_blocks (user_id, blocked_id) values ($1, $2) on conflict do nothing", [user.id, who]);
    return { ok: true };
  }
  if (op === "unblock") { await q("delete from chat_blocks where user_id = $1 and blocked_id = $2", [user.id, who]); return { ok: true }; }
  // The whole conversation, for both people. A reported message stays for the admin.
  if (op === "clear") {
    await q("update chat_msgs set gone = true where (from_id = $1 and to_id = $2) or (from_id = $2 and to_id = $1)", [user.id, who]);
    await q("delete from chat_msgs m where m.gone and not exists (select 1 from chat_reports r where r.msg_id = m.id)");
    return { ok: true };
  }
  if (op === "delete") { admin(user); await q("delete from chat_msgs where id = $1", [id]); return { ok: true }; }
  if (op === "keep") { admin(user); await q("delete from chat_reports where msg_id = $1", [id]); await q("update chat_msgs set hidden = false where id = $1", [id]); return { ok: true }; }
  if (op === "ban") {
    admin(user);
    if (!who || who === user.id) throw new HttpError(400, "Pick someone else.");
    await q("insert into chat_bans (user_id, at, conn) select id, $2, coalesce((select conn from chat_msgs where from_id = $1 order by at desc limit 1), '') from users where id = $1 on conflict do nothing", [who, Date.now()]);
    await q("delete from chat_msgs m where m.from_id = $1 and m.to_id is null and not exists (select 1 from chat_reports r where r.msg_id = m.id)", [who]);
    await q("update chat_msgs set hidden = true where from_id = $1 and to_id is null", [who]);
    return { ok: true };
  }
  if (op === "unban") { admin(user); await q("delete from chat_bans where user_id = $1", [who]); return { ok: true }; }
  throw new HttpError(400, "That isn't something the chat does.");
});
