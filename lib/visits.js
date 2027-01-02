// Daily visitors and page opens, counted by the site itself so the admin page can show them. Every page says it was opened
// (public/visit.js); that page's number for the day goes up by one, and so does the day's visitors the first time a device
// says so that day. The two counts aren't tied together, and nothing about the visitor is kept: no address and no ID.
//   POST /api/visit { path, again }   again: this device was already counted today
//   POST /api/visit { events: { name: times } }   tracked actions, by the name Analytics knows them by   served by api/forum.js, see lib/board-api.js for why
import crypto from "node:crypto";
import { route, readBody, clientIp } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, isAdmin, limit } from "./auth.js";

export const ZONE = "America/Chicago";   // whose midnight starts a new day on the admin page
export const dayOf = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
export const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|monitor|curl|wget|python|facebookexternalhit/i;

// A page's address as it is counted: no query, no trailing slash. Empty for anything that isn't shaped like one of ours, and for the admin page.
const REPORTS = 600;   // page opens and action reports from one internet connection in an hour (a shop or a campus shares one)
const DEVICES = 60;    // new visitors from one connection in a day
export const under = (key, max, ms) => limit(key, max, ms).then(() => true, (e) => { if (e && e.status === 429) return false; throw e; });
const NAMES = 150;   // different actions counted in one day, for the same reason as PATHS below
const PATHS = 2000;   // different pages counted in one day, so made-up addresses can't fill the table
export function pagePath(v) {
  const p = String(typeof v === "string" ? v : "").split(/[?#]/)[0].replace(/\/+$/, "").replace(/^\/cast-map\/.+/, "/cast-map/trip") || "/";
  return typeof v === "string" && v[0] === "/" && p.length <= 160 && /^(\/|(\/[A-Za-z0-9_-]+){1,3})$/.test(p) && !/^\/(admin|api)(\/|$)/.test(p) ? p : "";
}

// Roughly where a visitor is, from the headers Vercel adds to each request; null when it can't tell.
export function placeOf(req) {
  const h = (req && req.headers) || {}, at = (k) => { try { return decodeURIComponent(String(h["x-vercel-ip-" + k] || "")).trim().slice(0, 80); } catch { return ""; } };
  const country = at("country").toUpperCase(), region = at("country-region").toUpperCase();
  return /^[A-Z]{2}$/.test(country) ? { country, region: /^[A-Z0-9]{1,3}$/.test(region) ? region : "", city: at("city") } : null;
}

// The internet connection a request came over, as a hash keyed with a secret the database doesn't hold, so the saved one can't be
// turned back into an address. An IPv6 home gives each device its own address, so only the part they share is used.
export function netKey(req) {
  let ip = clientIp(req).toLowerCase().replace(/^::ffff:(?=[\d.]+$)/, "");
  if (ip.includes(":")) {
    const [a, b = ""] = ip.split("::"), left = a ? a.split(":") : [], right = b ? b.split(":") : [];
    ip = [...left, ...Array(ip.includes("::") ? Math.max(0, 8 - left.length - right.length) : 0).fill("0"), ...right].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
  }
  const secret = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || "local";
  return crypto.createHmac("sha256", secret).update("home:" + ip).digest("hex");
}
export const homeNet = async () => (await q("select key, at from home_net where id = 1"))[0] || null;
export async function saveHome(req) {
  await q("insert into home_net (id, key, at) values (1, $1, $2) on conflict (id) do update set key = excluded.key, at = excluded.at", [netKey(req), Date.now()]);
}
export const forgetHome = () => q("delete from home_net where id = 1");

// Whether a request comes from someone the admin page counts. Test copies of the site can share the live database, so only the live site counts.
export const person = (req) => { const ua = String((req.headers && req.headers["user-agent"]) || ""); return !!ua && !BOT.test(ua) && process.env.VERCEL_ENV !== "preview"; };
// The admin's own browsers. A browser the admin page has been opened in gets a cookie that lasts over a year and carries nothing
// but "this one is mine". public/admin.js leaves a mark of its own (tv-mine), but Safari wipes what a page's script saved after
// seven days away, and a cookie the server sets isn't wiped. Anyone could set it on themselves; all it does is leave them uncounted.
const MINE = "tv_mine";
export const markMine = (res) => res.setHeader("Set-Cookie", `${MINE}=1; Max-Age=${400 * 86400}; Path=/; HttpOnly; Secure; SameSite=Lax`);
export const isMine = (req) => String((req.headers && req.headers.cookie) || "").split(/;\s*/).includes(MINE + "=1");
// The key of that person's connection, or "" for the admin: signed in, in a marked browser, or on the saved home internet.
export async function countedNet(req) {
  await ensureSchema();
  if (isMine(req) || isAdmin(await currentUser(req))) return "";
  const home = await homeNet(), net = netKey(req);
  return home && home.key === net ? "" : net;
}

export const visitApi = route(["POST"], async (req) => {
  if (!person(req)) return {};
  const net = await countedNet(req);
  if (!net) return {};
  // Nobody signs in to be counted, so one connection can only add so much: past that it is ignored without a word.
  if (!(await under(`visit:${net.slice(0, 32)}`, REPORTS, 3600e3))) return {};
  const { path, again, events } = readBody(req), day = dayOf(Date.now()), page = pagePath(path);
  if (events !== undefined) {
    for (const [name, times] of Object.entries(events && typeof events === "object" ? events : {}).slice(0, 20)) {
      const n = Math.min(20, Math.floor(Number(times)));
      if (!/^[a-z][a-z0-9_]{1,39}$/.test(name) || !(n >= 1)) continue;
      await q(
        `insert into event_counts (day, name, n) select $1::text, $2::text, $3::int
           where (select count(*) from event_counts where day = $1) < ${NAMES} or exists (select 1 from event_counts where day = $1 and name = $2)
         on conflict (day, name) do update set n = event_counts.n + excluded.n`, [day, name, n]);
    }
    return {};
  }
  if (again !== true && await under(`visitor:${net.slice(0, 32)}`, DEVICES, 24 * 3600e3)) {
    await q("insert into visits (day, n) values ($1, 1) on conflict (day) do update set n = visits.n + 1", [day]);
    const at = placeOf(req);
    if (at) await q("insert into visit_places (day, country, region, city, n) values ($1, $2, $3, $4, 1) on conflict (day, country, region, city) do update set n = visit_places.n + 1", [day, at.country, at.region, at.city]);
  }
  if (page) await q(
    `insert into page_views (day, path, n) select $1::text, $2::text, 1
       where (select count(*) from page_views where day = $1) < ${PATHS} or exists (select 1 from page_views where day = $1 and path = $2)
     on conflict (day, path) do update set n = page_views.n + 1`, [day, page]);
  return {};
});
