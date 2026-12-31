// The site admin's page: daily visitors, top pages, signups, what people posted and everyone who has signed up. The page itself is an empty shell anyone
// can open; the numbers and names come from /api/admin, which answers only an admin (ADMIN_EMAILS, signed in with Google).
//   GET /api/admin   { today, since, days: [{ day, visitors, google, name }], totals, pagesSince, pages, placesSince, states, towns, posted, actionsSince, actions, search, mcp, feedback, home, users }   (served by api/forum.js)
//   POST /api/admin { op: "home" | "home-off" }   leaves the connection this comes over out of the visitor counts, or stops
//   POST /api/admin { op: "feedback", id, action: done|undo|delete }   ticks a visitor's suggestion off, puts it back or deletes it
//   POST /api/admin { op: "search", pass }   reads Google Search Console again (lib/search-console.js)
// The admins' own accounts are left out of every count and of the list.
import { spot } from "./visitor-map.js";
import { route, readBody, str, HttpError } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, isAdmin, adminEmails, limit } from "./auth.js";
import { readSearch, lastSearch, SCOPE } from "./search-console.js";
import { ZONE, dayOf, netKey, homeNet, saveHome, forgetHome } from "./visits.js";
import { mcpUse } from "./mcp-count.js";
import { feedbackFor, markFeedback } from "./feedback.js";
import { TOOL_LIST } from "./mcp.js";
import { layout } from "./pages.js";
import { NAV, PRODUCTS, OTHER } from "./brand.js";

const DAYS = 30, USERS = 500, PAGES = 60, PLACES = 300;   // more than the page shows, so it can put the busiest today or this week first
// Calendar days up to and including `last`, oldest first.
const daysTo = (last, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(last + "T12:00:00Z") - (n - 1 - i) * 864e5).toISOString().slice(0, 10));

// What the pages are called; the rest go by their address.
const NAMES = { ...Object.fromEntries([...PRODUCTS, ...OTHER].map((p) => [p.path, p.name])), ...Object.fromEntries(NAV), "/": "Home", "/cast-map/trip": "A friend's trip", "/guides": "Fly Fishing Guides", "/plan": "Trip Planner", "/trip-planner": "About the trip planner", "/about": "About", "/my-shop": "My Shop", "/privacy": "Privacy", "/fishing": "Fishing by Area", "/grouse": "Grouse Report" };

export const pageName = (path) => NAMES[path] || (path.startsWith("/club/") ? "A club's " + path.slice(6) + " tab" : path);
// What the page needs to ask Google for a new look, and the last one with its pages named. A club's address is left as it is: Google only knows it if it's public.
const searchOut = (s) => ({ client: process.env.GOOGLE_CLIENT_ID || "", scope: SCOPE, last: s && { ...s, pages: s.pages.map((p) => ({ ...p, path: p.name, name: NAMES[p.name] || p.name })) } });

const STATES = Object.fromEntries("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC Washington, D.C.|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming".split("|").map((s) => [s.slice(0, 2), s.slice(3)]));
const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
const country = (c) => { try { return COUNTRY.of(c) || c; } catch { return c; } };
// A state for the US, the country for anywhere else.
export const stateName = (r) => (r.country === "US" ? STATES[r.region] || "Elsewhere in the US" : country(r.country));
export const townName = (r) => `${r.city}, ${r.country === "US" ? r.region || "US" : country(r.country)}`;

// Tracked actions in plain words, by the name Analytics knows them by. One that isn't here shows as its name.
const ACTIONS = { login: "Signed in", sign_up: "Signed up", login_prompt: "Was asked to sign in", login_dismiss: "Closed the sign-in box", tool_open: "Opened a tool", site_search: "Searched", share: "Shared something",
  stocking_water: "Opened a stocking water", stocking_filter: "Filtered the stocking list", stocking_action: "Used a stocking button", stocking_map: "Used the stocking map", flypicker_change: "Changed the Fly Picker", hatch_open: "Opened a hatch", fly_feedback: "Rated a fly", river_request: "Asked for a river", species_open: "Opened a trout species", catch_logged: "Logged a fish", dove_field: "Opened a dove field", dove_filter: "Filtered dove fields",
  planner_question: "Asked the trip planner", planner_answer: "Got a trip planner answer", planner_blocked: "Hit the trip planner limit", form_open: "Started a form", hit_list_save: "Saved a hit list", photo_chosen: "Picked a photo", photo_submit: "Posted a Fly Board photo", flyer_submit: "Posted a flyer", inquiry_sent: "Wrote about a flyer", forum_post: "Posted in the forum",
  club_created: "Started a club", club_action: "Did something in a club", trip_posted: "Added a calendar date", shop_action: "Did something in My shop", listing_added: "Added a listing", claim_sent: "Claimed a shop or guide", listing_open: "Opened a shop or guide", contact_click: "Contacted a shop or guide", listing_filter: "Filtered shops and guides", news_click: "Opened a news link", festival_click: "Opened a festival link",
  cast_save: "Put a trip on the Cast Map", cast_join: "Tapped I'm in on the Cast Map", cast_drag: "Dragged the Cast Map figure", cast_day: "Picked a day on the Cast Map", cast_remove: "Took a trip off the Cast Map", cast_invite_view: "Opened a friend's trip", cast_report: "Went to say how a trip was",
  calendar_add: "Added a stocking calendar", box_copy: "Copied the stocking box for a website", hunt_link: "Opened a hunting link", chat_available: "Saw that chat was open", chat_open: "Opened chat", chat_hide: "Closed the chat button", chat_join: "Joined the chat room", chat_starter: "Tapped a suggested first message", chat_message: "Sent a chat message", chat_private_open: "Opened a private chat", chat_private_start: "Started a private chat", chat_profile_open: "Opened a profile from chat", chat_report: "Reported a chat message", chat_block: "Blocked someone in chat", chat_clear: "Cleared a chat", challenge_state: "Worked on the three-state challenge", challenge_finish: "Finished the three-state challenge", profile_save: "Saved a profile", profile_remove: "Removed a profile", member_open: "Opened a member's profile", member_report: "Reported a member", feedback_shown: "Was asked what else to build", feedback_sent: "Suggested something", feedback_close: "Closed the suggestion card", request_failed: "Hit a failed request", site_error: "Hit a page error", dam_schedule: "Opened a dam schedule", trip_flies: "Opened a trip's flies" };
export const actionName = (n) => ACTIONS[n] || n.charAt(0).toUpperCase() + n.slice(1).replace(/_/g, " ");

// What counts as a post: forum threads and replies and Fly Board photos and flyers that are up (not taken down or waiting), and
// every fish on a Trout Map life list. For clubs, only how many were started and how many dates went on their calendars are counted. Fish logged in the password days belong to a club member, who may have a user by now.
export const POSTED = {
  forum: "select author_id as who, at from forum_threads where not hidden union all select author_id, at from forum_posts where not hidden",
  board: "select author_id as who, at from board_pins where status = 'live'",
  trout: "select coalesce(c.user_id, m.user_id) as who, c.at from catches c left join members m on m.id = c.member_id",
  clubs: "select m.user_id as who, c.at from clubs c left join members m on m.id = c.owner_id",
  dates: "select m.user_id as who, t.at from trips t left join members m on m.id = t.host_id where not t.canceled",
};

// Signups: everyone but the admins and names folded into another account. $1 is the admins' addresses, between commas.
export const SIGNED = "not u.merged and not (u.google_sub is not null and u.email <> '' and position(',' || lower(u.email) || ',' in $1) > 0)";
// Whether a home connection is saved, when, and whether this request came over it.
async function homeOut(req) { const h = await homeNet(); return h ? { at: Number(h.at), here: h.key === netKey(req) } : null; }

export const adminApi = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  const user = await currentUser(req);
  if (!user) throw new HttpError(401, "Sign in with Google to see this page.");
  if (!isAdmin(user)) throw new HttpError(403, "This page is only for the person who runs the site.");
  if (req.method === "POST") {
    const b = readBody(req), op = str(b.op, 20);
    if (op === "search") {
      await limit("search:" + user.id, 60, 3600e3, "That's a lot of looks in an hour. Try again later.");
      try { return { search: searchOut(await readSearch(str(b.pass, 5000))) }; } catch (e) { if (e.link) return { error: e.message, link: e.link }; throw e; }
    }
    if (op === "feedback") {
      const action = str(b.action, 10);
      if (!["done", "undo", "delete"].includes(action)) throw new HttpError(400, "That isn't something this page does.");
      await markFeedback(str(b.id, 40), action);
      return { ok: true };
    }
    if (op === "home") await saveHome(req);
    else if (op === "home-off") await forgetHome();
    else throw new HttpError(400, "That isn't something this page does.");
    return { home: await homeOut(req) };
  }
  const mine = "," + adminEmails().join(",") + ",";
  const today = dayOf(Date.now()), days = daysTo(today, DAYS);
  // One at a time: the database connection is a single one.
  const seen = await q("select day, n from visits where day >= $1", [days[0]]);
  const [first] = await q("select min(day) as day from visits");
  // A name that was folded into an existing Google account is the same person, not another signup.
  const joined = await q(
    `select to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD') as day, count(google_sub)::int as google, (count(*) - count(google_sub))::int as name
       from users u where ${SIGNED} group by 1`, [mine],
  );
  const [totals] = await q("select count(*)::int as all, count(google_sub)::int as google from users u where " + SIGNED, [mine]);
  const users = await q(
    `select u.id, u.name, u.email, (u.google_sub is not null) as google, u.at, greatest(u.at, u.seen, coalesce((select max(s.seen) from sessions s where s.user_id = u.id), 0)) as seen
       from users u where ${SIGNED} order by u.at desc limit ${USERS}`, [mine],
  );
  const week = days[DAYS - 7], pages = await q(
    `select path, sum(n)::int as month, coalesce(sum(n) filter (where day >= $2), 0)::int as week, coalesce(sum(n) filter (where day = $3), 0)::int as today
       from page_views where day >= $1 group by path order by month desc, path limit ${PAGES}`, [days[0], week, today]);
  const COUNTS = "sum(n)::int as month, coalesce(sum(n) filter (where day >= $2), 0)::int as week, coalesce(sum(n) filter (where day = $3), 0)::int as today";
  const states = await q(`select country, case when country = 'US' then region else '' end as region, ${COUNTS} from visit_places where day >= $1 group by 1, 2 order by month desc, 1, 2 limit ${PLACES}`, [days[0], week, today]);
  const towns = await q(`select country, region, city, ${COUNTS} from visit_places where day >= $1 and city <> '' group by 1, 2, 3 order by month desc, 3, 2 limit ${PLACES}`, [days[0], week, today]);
  const [placed] = await q("select min(day) as day from visit_places");
  const place = (name, more) => (r) => ({ name: name(r), today: r.today, week: r.week, month: r.month, ...more(r) });
  const actions = await q(`select name, ${COUNTS} from event_counts where day >= $1 group by name order by month desc, name limit 150`, [days[0], week, today]);
  const [acted] = await q("select min(day) as day from event_counts");
  const [opened] = await q("select min(day) as day from page_views");
  const own = new Set((await q("select id from users where google_sub is not null and email <> '' and position(',' || lower(email) || ',' in $1) > 0", [mine])).map((r) => r.id));
  const posted = {}, by = {};
  for (const [kind, from] of Object.entries(POSTED)) {
    const rows = (await q(
      `select who, count(*)::int as n, count(*) filter (where day >= $3)::int as month, count(*) filter (where day >= $1)::int as week, count(*) filter (where day = $2)::int as today
         from (select who, to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD') as day from (${from}) a) b group by who`, [week, today, days[0]])).filter((r) => !own.has(r.who));
    const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
    posted[kind] = { today: sum("today"), week: sum("week"), month: sum("month"), all: sum("n") };
    for (const r of rows) if (r.who) (by[r.who] ||= {})[kind] = r.n;
  }
  const v = Object.fromEntries(seen.map((r) => [r.day, r.n])), j = Object.fromEntries(joined.map((r) => [r.day, r]));
  const since = (first && first.day) || null;
  return {
    today, since, totals: { all: totals.all, google: totals.google, name: totals.all - totals.google },
    // null, not 0, for days before counting began
    days: days.map((day) => ({ day, visitors: since && day >= since ? v[day] || 0 : null, google: j[day] ? j[day].google : 0, name: j[day] ? j[day].name : 0 })),
    pagesSince: (opened && opened.day) || null,
    pages: pages.map((p) => ({ path: p.path, name: pageName(p.path), today: p.today, week: p.week, month: p.month })),
    placesSince: (placed && placed.day) || null, // for the maps: a state's code, and where a town is when the map has it
    states: states.map(place(stateName, (r) => ({ code: r.country === "US" ? r.region : "" }))), towns: towns.map(place(townName, (r) => ({ at: spot(r) }))),
    actionsSince: (acted && acted.day) || null, actions: actions.map((a) => ({ name: actionName(a.name), event: a.name, today: a.today, week: a.week, month: a.month })),
    posted, search: searchOut(await lastSearch()), mcp: await mcpUse(days, Object.fromEntries(TOOL_LIST.map((t) => [t.name, t.title || t.name]))), feedback: await feedbackFor(days, own, pageName), home: await homeOut(req),
    users: users.map((u) => ({ forum: 0, board: 0, trout: 0, clubs: 0, dates: 0, ...by[u.id], name: u.name, email: u.email, google: u.google, at: Number(u.at), seen: Number(u.seen) })),
  };
});

const CSS = `.ad-n{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:18px 0}.ad-n div{background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:14px 16px}.ad-n span{display:block;color:var(--muted);font-size:.88rem}.ad-n b{display:block;font-size:2rem;line-height:1.15;font-weight:700}
.ad-c{position:relative;background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:14px 16px 10px}.ad-c svg{display:block;width:100%;height:150px;overflow:visible}.ad-x{display:flex;justify-content:space-between;color:var(--muted);font-size:.82rem;margin-top:6px}.ad-top{color:var(--muted);font-size:.82rem;margin:0 0 6px}
.ad-tip{min-height:1.5em;margin:0 0 8px;font-size:.94rem}.ad-c .hit{fill:transparent}
.ad-t{overflow-x:auto;background:var(--paper);border:1px solid var(--hair);border-radius:10px}.ad-t table{border-collapse:collapse;width:100%;font-size:.92rem}.ad-t th,.ad-t td{text-align:left;padding:9px 14px;border-bottom:1px solid var(--hair);white-space:nowrap}.ad-t th{font-weight:600;color:var(--muted)}.ad-t tr:last-child td{border-bottom:0}.ad-t .r{text-align:right;font-variant-numeric:tabular-nums}.ad-t td a{display:inline-block;max-width:330px;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom}@media(max-width:640px){.ad-t th,.ad-t td{padding:9px 9px}.ad-t td a{max-width:34vw}}.ad-gap{height:14px}.ad-t td small{display:block;color:var(--muted);font:400 .74rem/1.3 var(--label)}.ad-t td.ad-w{white-space:normal}.ad-h{margin:14px 0}.ad-h .cta{font-size:.94rem;cursor:pointer;min-height:44px}.ad-2 h3{margin:6px 0 8px;font-size:1rem}.ad-2 .ad-b h3{margin-top:0}.ad-key{display:flex;gap:4px 16px;flex-wrap:wrap;color:var(--muted);font-size:.88rem;margin:0 0 8px}.ad-key span{line-height:1.35}.ad-key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.ad-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;margin:14px 0;align-items:start}.ad-b{background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:14px 16px;margin:14px 0;min-width:0}.ad-2 .ad-b{margin:0}.ad-b h3{margin:0 0 10px;font-size:1rem}.ad-b .ad-note{margin:-4px 0 12px;font-size:.88rem}.ad-b ol{list-style:none;margin:0;padding:0}.ad-b li{margin:0 0 11px;padding:0}
.ad-r{display:flex;justify-content:space-between;gap:14px;font-size:.94rem;line-height:1.35}.ad-r>:first-child{min-width:0;overflow-wrap:anywhere}.ad-r b{font-weight:600;font-variant-numeric:tabular-nums}.ad-r small{display:block;color:var(--muted);font-size:.8rem}.ad-bar{height:8px;margin-top:4px;border-radius:0 4px 4px 0;min-width:3px}.ad-zero{background:none!important}
.ad-pick{display:flex;gap:6px;flex-wrap:wrap;margin:28px 0 0}.ad-pick button{font:500 .94rem/1 var(--sans);color:var(--ink);background:var(--paper);border:1px solid #B9C7BF;border-radius:8px;min-height:44px;padding:0 16px;cursor:pointer}.ad-pick button[aria-pressed=true]{background:var(--deep);border-color:var(--deep);color:#fff}
.ad-f p{margin:0;white-space:pre-line;overflow-wrap:anywhere}.ad-f small{display:block;margin:4px 0 0;color:var(--muted);font-size:.85rem}.ad-f li{padding:0 0 6px;border-bottom:1px solid var(--hair)}.ad-f li:last-child{border-bottom:0;margin:0}.ad-f button{font:500 .9rem/1 var(--sans);color:var(--green);background:none;border:0;min-height:44px;padding:0 18px 0 0;cursor:pointer}
.ad-ms{align-items:stretch}.ad-m svg{display:block;width:100%;height:auto;margin:0 auto}.ad-m .ad-tip{margin:0 0 6px;font-size:.92rem;line-height:1.4;min-height:2.8em}.ad-m .us path{stroke:#fff;stroke-width:1;vector-effect:non-scaling-stroke;stroke-linejoin:round}.ad-m .us path.on{stroke:#26332B;stroke-width:2}
.ad-m .dm text,.ad-m .us text{font-family:var(--sans);font-weight:700;text-anchor:middle;pointer-events:none}.ad-m .dm text{fill:#26332B;stroke:#FCFAF2;stroke-width:3.5px}.ad-m .dm text.nm{font-weight:500}.ad-m .dm .hit{fill:transparent;cursor:pointer}
.ad-scale{display:flex;align-items:center;gap:8px;margin:10px 0 0;font-size:.85rem;color:var(--muted)}.ad-scale i{flex:0 1 130px;height:10px;border-radius:5px}
details.ad-d2{margin:14px 0}details.ad-d2 summary{cursor:pointer;color:var(--green);padding:8px 0}`;

export function adminPage({ base }) {
  const body = `<h1>Visitors and signups</h1>
<div id="ad" aria-live="polite"><p class="muted">Loading…</p></div>
<noscript><p>This page needs JavaScript.</p></noscript>`;
  return layout({ base, path: "/admin", title: "Visitors and signups | Tennessee Valley Angler", description: "For the person who runs the site.", body, noindex: true, note: "", head: `<style>${CSS}</style>`, foot: `<script src="/drawn-map.js" defer></script><script src="/state-map.js" defer></script><script src="/admin.js" defer></script>` });
}
