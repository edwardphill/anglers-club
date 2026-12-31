// What visitors would like to see built. A small card asks once (public/feedback.js), and what they write is shown only on
// the admin page (lib/admin.js), newest first, until it is ticked off there. No sign-in is needed; someone who is signed in
// has their name go with it, and the card says so.
//   POST /api/feedback { body, page, website }   served by api/forum.js, see lib/board-api.js for why
// "website" is a field people never see: anything written in it is a bot, and it is dropped without an error.
import { route, readBody, str, clientIp, HttpError } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, limit, newId } from "./auth.js";
import { ZONE, pagePath } from "./visits.js";

export const MAX = 1000;     // characters
const DAY = 24 * 3600e3, SHOWN = 300;
// Line breaks stay; other control characters and the ones that hide or turn text around go.
const clean = (v) => (typeof v === "string" ? v : "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

export const feedbackApi = route(["POST"], async (req) => {
  const b = readBody(req), body = clean(b.body);
  if (str(b.website, 200)) return { ok: true };
  if (!body) throw new HttpError(400, "Write something first.");
  if (body.length > MAX) throw new HttpError(400, `Keep it under ${MAX} characters.`);
  await ensureSchema();
  await limit(`feedback-ip:${clientIp(req)}`, 10, DAY, "That's a lot from this connection today. Try again tomorrow.");
  await limit("feedback-all", 500, DAY, "That's all the site can take today. Try again tomorrow.");
  const user = await currentUser(req);
  await q("insert into feedback (id, user_id, body, page, at) values ($1, $2, $3, $4, $5)", [newId("fbk"), user ? user.id : null, body, pagePath(b.page), Date.now()]);
  return { ok: true };
});

// For the admin page. `own` is the admins' ids: theirs show in the list but aren't counted, like everything else there.
export async function feedbackFor(days, own, pageName) {
  const rows = await q(`select f.id, f.user_id, f.body, f.page, f.at, f.done, u.name, u.email from feedback f left join users u on u.id = f.user_id order by f.done, f.at desc limit ${SHOWN}`);
  const by = Object.fromEntries((await q(`select to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD') as day, count(*)::int as n from feedback where user_id is null or not (user_id = any($1)) group by 1`, [[...own]])).map((r) => [r.day, r.n]));
  return {
    all: Object.values(by).reduce((t, n) => t + n, 0), days: days.map((day) => ({ day, n: by[day] || 0 })),
    list: rows.map((r) => ({ id: r.id, body: r.body, page: r.page && pageName(r.page), at: Number(r.at), done: r.done, name: r.name || "", email: r.email || "" })),
  };
}
export async function markFeedback(id, op) {
  const r = op === "delete" ? await q("delete from feedback where id = $1 returning id", [id]) : await q("update feedback set done = $2 where id = $1 returning id", [id, op === "done"]);
  if (!r.length) throw new HttpError(404, "That one isn't here anymore.");
}
