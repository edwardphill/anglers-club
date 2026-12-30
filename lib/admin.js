// The site admin's page: daily visitors, signups and everyone who has signed up. The page itself is an empty shell anyone
// can open; the numbers and names come from /api/admin, which answers only an admin (ADMIN_EMAILS, signed in with Google).
//   GET /api/admin   { today, since, days: [{ day, visitors, google, name }], totals, users }   (served by api/forum.js)
import { route, HttpError } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, isAdmin } from "./auth.js";
import { ZONE, dayOf } from "./visits.js";
import { layout } from "./pages.js";

const DAYS = 30, USERS = 500;
// Calendar days up to and including `last`, oldest first.
const daysTo = (last, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(last + "T12:00:00Z") - (n - 1 - i) * 864e5).toISOString().slice(0, 10));

export const adminApi = route(["GET"], async (req) => {
  await ensureSchema();
  const user = await currentUser(req);
  if (!user) throw new HttpError(401, "Sign in with Google to see this page.");
  if (!isAdmin(user)) throw new HttpError(403, "This page is only for the person who runs the site.");
  const today = dayOf(Date.now()), days = daysTo(today, DAYS);
  // One at a time: the database connection is a single one.
  const seen = await q("select day, n from visits where day >= $1", [days[0]]);
  const [first] = await q("select min(day) as day from visits");
  // A name that was folded into an existing Google account is the same person, not another signup.
  const joined = await q(
    `select to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD') as day, count(google_sub)::int as google, (count(*) - count(google_sub))::int as name
       from users where not merged group by 1`,
  );
  const [totals] = await q("select count(*)::int as all, count(google_sub)::int as google from users where not merged");
  const users = await q(
    `select u.name, u.email, (u.google_sub is not null) as google, u.at, greatest(u.at, u.seen, coalesce((select max(s.seen) from sessions s where s.user_id = u.id), 0)) as seen
       from users u where not u.merged order by u.at desc limit ${USERS}`,
  );
  const v = Object.fromEntries(seen.map((r) => [r.day, r.n])), j = Object.fromEntries(joined.map((r) => [r.day, r]));
  const since = (first && first.day) || null;
  return {
    today, since, totals: { all: totals.all, google: totals.google, name: totals.all - totals.google },
    // null, not 0, for days before counting began
    days: days.map((day) => ({ day, visitors: since && day >= since ? v[day] || 0 : null, google: j[day] ? j[day].google : 0, name: j[day] ? j[day].name : 0 })),
    users: users.map((u) => ({ name: u.name, email: u.email, google: u.google, at: Number(u.at), seen: Number(u.seen) })),
  };
});

const CSS = `.ad-n{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:18px 0}.ad-n div{background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:14px 16px}.ad-n span{display:block;color:var(--muted);font-size:.88rem}.ad-n b{display:block;font-size:2rem;line-height:1.15;font-weight:700}
.ad-c{position:relative;background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:14px 16px 10px}.ad-c svg{display:block;width:100%;height:150px;overflow:visible}.ad-x{display:flex;justify-content:space-between;color:var(--muted);font-size:.82rem;margin-top:6px}.ad-top{color:var(--muted);font-size:.82rem;margin:0 0 6px}
.ad-tip{min-height:1.5em;margin:0 0 8px;font-size:.94rem}.ad-c .hit{fill:transparent}.ad-c g:hover .hit{fill:rgba(15,61,46,.07)}
.ad-t{overflow-x:auto;background:var(--paper);border:1px solid var(--hair);border-radius:10px}.ad-t table{border-collapse:collapse;width:100%;font-size:.92rem}.ad-t th,.ad-t td{text-align:left;padding:9px 14px;border-bottom:1px solid var(--hair);white-space:nowrap}.ad-t th{font-weight:600;color:var(--muted)}.ad-t tr:last-child td{border-bottom:0}.ad-t .r{text-align:right;font-variant-numeric:tabular-nums}details.ad-d2{margin:14px 0}details.ad-d2 summary{cursor:pointer;color:var(--green);padding:8px 0}`;

export function adminPage({ base }) {
  const body = `<h1>Visitors and signups</h1>
<div id="ad" aria-live="polite"><p class="muted">Loading…</p></div>
<noscript><p>This page needs JavaScript.</p></noscript>`;
  return layout({ base, path: "/admin", title: "Visitors and signups | Tennessee Valley Angler", description: "For the person who runs the site.", body, noindex: true, note: "", head: `<style>${CSS}</style>`, foot: `<script src="/admin.js" defer></script>` });
}
