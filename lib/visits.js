// Daily visitors, counted by the site itself so the admin page can show them. Each device says hello once a day
// (public/visit.js) and that day's number goes up by one. Nothing about the visitor is kept: no address, no ID, no page.
//   POST /api/visit   served by api/forum.js, see lib/board-api.js for why
import { route } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, isAdmin } from "./auth.js";

export const ZONE = "America/Chicago";   // whose midnight starts a new day on the admin page
export const dayOf = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
export const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|monitor|curl|wget|python|facebookexternalhit/i;

export const visitApi = route(["POST"], async (req) => {
  const ua = String((req.headers && req.headers["user-agent"]) || "");
  // Test copies of the site can share the live database, so only the live site counts.
  if (!ua || BOT.test(ua) || process.env.VERCEL_ENV === "preview") return {};
  await ensureSchema();
  if (isAdmin(await currentUser(req))) return {};
  await q("insert into visits (day, n) values ($1, 1) on conflict (day) do update set n = visits.n + 1", [dayOf(Date.now())]);
  return {};
});
