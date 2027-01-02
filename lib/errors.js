// What broke for a visitor, for the admin page: an address that isn't here, a page or request our server failed, a script that
// broke, a photo or file that didn't load. The browser reports it (public/errors.js), so robots guessing addresses don't fill the list.
//   POST /api/errors { kind, path, what, came }   served by api/forum.js
// Nothing about who it was is kept: the page, when, where a dead link was, and the kind of device. Everything in a report can be
// made up, so each part has to have the right shape, and one connection can only send so many.
import { route, readBody, str } from "./http.js";
import { q } from "./db.js";
import { person, countedNet, under, ZONE } from "./visits.js";

const KINDS = ["missing", "server", "script", "file"];
const EACH = 30, ALL = 2000;   // reports from one connection in an hour, and from everyone in a day
const KEEP = 30 * 864e5, FOREVER = 9e15;

// An address without its query, its odd characters or the part that is a person's own trip.
export const errorPath = (v) => { const p = str(v, 2000).split(/[?#]/)[0].replace(/^\/cast-map\/.+/, "/cast-map/trip"); return p[0] === "/" ? p.replace(/[^A-Za-z0-9/._~%-]/g, "_").slice(0, 120) : ""; };
// What failed: a file of ours with a line, or an address of ours with its status.
const what = (v) => str(v, 200).replace(/[^A-Za-z0-9/._~%: -]/g, "_").slice(0, 120);
const came = (v) => { const s = str(v, 2000); return s[0] === "/" ? errorPath(s) : /^[a-z0-9.-]{3,80}$/i.test(s) ? s.toLowerCase() : ""; };
export function deviceOf(ua) {
  const on = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "Mac" : "Other device";
  const by = /FBAN|FBAV/.test(ua) ? "Facebook app" : /Instagram/.test(ua) ? "Instagram app" : /Edg/.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
  return by ? `${on}, ${by}` : on;
}

export const errorsApi = route(["POST"], async (req) => {
  if (!person(req)) return {};
  const b = readBody(req), r = { kind: str(b.kind, 10), path: errorPath(b.path), what: what(b.what), came: came(b.came), device: deviceOf(String(req.headers["user-agent"])) };
  if (!KINDS.includes(r.kind) || !r.path || /^\/admin(\/|$)/.test(r.path)) return {};
  // The log line is written even when the database is the thing that failed.
  const log = () => console.log("VISITOR_ERROR " + JSON.stringify(r));
  try {
    const net = await countedNet(req);
    if (!net || !(await under(`oops:${net.slice(0, 32)}`, EACH, 3600e3)) || !(await under("oops:all", ALL, 24 * 3600e3))) return {};
    const now = Date.now();
    await q("insert into page_errors (at, kind, path, what, came, device) values ($1, $2, $3, $4, $5, $6)", [now, r.kind, r.path, r.what, r.came, r.device]);
    await q("delete from page_errors where at < $1", [now - KEEP]);
  } catch (e) { log(); throw e; }
  log();
  return {};
});

// For the admin page: what is still open, the newest first, and how many of each kind a day (null before anyone could report one).
export async function errorsFor(days, pageName) {
  const open = await q(
    `select e.kind, e.path, e.what, count(*)::int as n, max(e.at) as last, (array_agg(e.came order by e.at desc) filter (where e.came <> ''))[1] as came, (array_agg(e.device order by e.at desc))[1] as device
       from page_errors e left join page_errors_done d on d.kind = e.kind and d.path = e.path and d.what = e.what
      where e.at > $1 and e.at > coalesce(d.until, 0) group by e.kind, e.path, e.what order by last desc limit 50`, [Date.now() - KEEP]);
  const rows = await q(`select to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD') as day, kind, count(*)::int as n from page_errors group by 1, 2`);
  const by = {}; for (const r of rows) (by[r.day] ||= {})[r.kind] = r.n;
  const since = Object.keys(by).sort()[0] || null;
  return {
    since, open: open.map((r) => ({ kind: r.kind, path: r.path, what: r.what, name: pageName(r.path), n: r.n, last: Number(r.last), came: r.came || "", device: r.device })),
    days: days.map((day) => { const d = by[day] || {}, on = since && day >= since; return { day, missing: on ? d.missing || 0 : null, server: on ? d.server || 0 : null, broke: on ? (d.script || 0) + (d.file || 0) : null }; }),
  };
}

// Takes one off the list: until it happens again, or for good.
export async function markError(b, action) {
  await q("insert into page_errors_done (kind, path, what, until) values ($1, $2, $3, $4) on conflict (kind, path, what) do update set until = excluded.until",
    [str(b.kind, 10), errorPath(b.path), what(b.what), action === "ignore" ? FOREVER : Date.now()]);
}
