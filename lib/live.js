// How many people have the site open right now, for the angler in the home page header, who casts when someone joins. Every open page says it is
// still there about once a minute (public/live.js); a device not heard from for LIVE_MS has left.
//   POST /api/live { id }  ->  { n, joined }: how many are on, and when the newest of the others came   served by api/forum.js, see lib/board-api.js for why
// The id is random, made up by the device, tied to nothing else, and deleted once the device has left.
import { route, readBody, clientKey } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { limit } from "./auth.js";
import { BOT } from "./visits.js";

export const LIVE_MS = 150e3;   // two missed hellos and a little slack

export const liveApi = route(["POST"], async (req) => {
  const ua = String((req.headers && req.headers["user-agent"]) || ""), { id } = readBody(req);
  if (!ua || BOT.test(ua) || typeof id !== "string" || !/^[a-z0-9]{16,40}$/.test(id)) return {};
  await ensureSchema();
  const now = Date.now(), old = now - LIVE_MS;
  // Test copies of the site can share the live database, so they show the number without adding to it.
  if (process.env.VERCEL_ENV !== "preview") {
    await limit("live:" + clientKey(req), 240, 10 * 60e3);
    await q("delete from live where at < $1", [old]);   // first, so someone who comes back later counts as a newcomer
    await q("insert into live (id, at, since) values ($1, $2, $2) on conflict (id) do update set at = excluded.at", [id, now]);
  }
  const [r] = await q("select count(*)::int as n, coalesce(max(since), 0) as joined from live where at >= $1 and id <> $2", [old, id]);
  return { n: r.n + 1, joined: Number(r.joined) };   // everyone else, and the one asking
});
