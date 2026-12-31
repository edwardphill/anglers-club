// The site admin's page: daily visitors, top pages, signups, what people posted and everyone who has signed up. The page itself is an empty shell anyone
// can open; the numbers and names come from /api/admin, which answers only an admin (ADMIN_EMAILS, signed in with Google).
//   GET /api/admin   { today, since, days: [{ day, visitors, google, name }], totals, pagesSince, pages, pageDays, actionDays, placesSince, states, towns, posted, actionsSince, actions, search, mcp, feedback, home, users }   (served by api/forum.js)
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
  // One number for each day of the charts: null, not 0, before counting began.
  const perDay = (rows, from) => { const n = {}; for (const r of rows) n[r.day] = (n[r.day] || 0) + r.n; return days.map((day) => ({ day, n: from && day >= from ? n[day] || 0 : null })); };
  const pageDays = await q("select day, sum(n)::int as n from page_views where day >= $1 group by day", [days[0]]), actionDays = await q("select day, sum(n)::int as n from event_counts where day >= $1 group by day", [days[0]]);
  const posted = {}, by = {};
  for (const [kind, from] of Object.entries(POSTED)) {
    const rows = (await q(
      `select who, count(*)::int as n, count(*) filter (where day >= $3)::int as month, count(*) filter (where day >= $1)::int as week, count(*) filter (where day = $2)::int as today
         from (select who, to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD') as day from (${from}) a) b group by who`, [week, today, days[0]])).filter((r) => !own.has(r.who));
    const by30 = await q(`select day, who, count(*)::int as n from (select who, to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD') as day from (${from}) a) b where day >= $1 group by day, who`, [days[0]]);
    const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
    posted[kind] = { today: sum("today"), week: sum("week"), month: sum("month"), all: sum("n"), days: perDay(by30.filter((r) => !own.has(r.who)), days[0]) };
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
    pageDays: perDay(pageDays, opened && opened.day), actionDays: perDay(actionDays, acted && acted.day),
    placesSince: (placed && placed.day) || null, // for the maps: a state's code, and where a town is when the map has it
    states: states.map(place(stateName, (r) => ({ code: r.country === "US" ? r.region : "" }))), towns: towns.map(place(townName, (r) => ({ at: spot(r) }))),
    actionsSince: (acted && acted.day) || null, actions: actions.map((a) => ({ name: actionName(a.name), event: a.name, today: a.today, week: a.week, month: a.month })),
    posted, search: searchOut(await lastSearch()), mcp: await mcpUse(days, Object.fromEntries(TOOL_LIST.map((t) => [t.name, t.title || t.name]))), feedback: await feedbackFor(days, own, pageName), home: await homeOut(req),
    users: users.map((u) => ({ forum: 0, board: 0, trout: 0, clubs: 0, dates: 0, ...by[u.id], name: u.name, email: u.email, google: u.google, at: Number(u.at), seen: Number(u.seen) })),
  };
});

const CSS = `.ad-n{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:10px 0}.ad-n div{background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:8px 12px}.ad-n span{color:var(--muted);font-size:.84rem}.ad-n b{font-size:1.4rem;line-height:1.2;margin-right:8px}
.ad-c{background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:10px 12px 8px;min-width:0}.ad-c h3{margin:0;font-size:.94rem}.ad-c svg{display:block;width:100%;height:84px;overflow:visible}.ad-x{display:flex;justify-content:space-between;gap:6px;color:var(--muted);font-size:.76rem;margin-top:4px;white-space:nowrap}.ad-top{color:var(--muted);font-size:.82rem;margin:0}
.ad-big{margin:0;line-height:1.2}.ad-big b{font-size:1.7rem;margin-right:6px}.ad-big span{color:var(--muted);font-size:.8rem}
.ad-tip{min-height:1.4em;margin:0 0 6px;font-size:.84rem;line-height:1.4}.ad-c .hit{fill:transparent}
.ad-h{margin:8px 0;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:.88rem}.ad-h p{margin:0;flex:1 1 260px}.ad-h .si-err{flex:1 1 100%}.ad-h .si-err:empty{display:none}.ad-h .cta{font-size:.94rem;cursor:pointer;min-height:44px}.ad-key{display:flex;gap:4px 16px;flex-wrap:wrap;color:var(--muted);font-size:.88rem;margin:0 0 8px}.ad-key span{line-height:1.35}.ad-key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.ad-2>.ad-c{display:flex;flex-direction:column}.ad-2>.ad-c svg{flex:1 0 84px}
.ad-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:10px;margin:10px 0}.ad-duo,.ad-five{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0}.ad-five>:last-child{grid-column:1/-1}@media(min-width:760px){.ad-five{grid-template-columns:repeat(5,minmax(0,1fr))}.ad-five>:last-child{grid-column:auto}.ad-five .ad-most{display:none}}.ad-b{background:var(--paper);border:1px solid var(--hair);border-radius:10px;padding:10px 12px;margin:10px 0;min-width:0}.ad-2 .ad-b{margin:0}.ad-b h3{margin:0 0 6px;font-size:.94rem}.ad-b .ad-note{margin:-2px 0 8px;font-size:.82rem}.ad-b ol{list-style:none;margin:0;padding:0}.ad-b li{position:relative;margin:0 0 3px;padding:0}
.ad-r{position:relative;display:flex;justify-content:space-between;gap:12px;font-size:.9rem;line-height:1.35;padding:4px 8px}.ad-r>:first-child{min-width:0;overflow-wrap:anywhere}.ad-r b{font-weight:600;font-variant-numeric:tabular-nums}.ad-r small{color:var(--muted);font-size:.78rem;margin-left:8px}.ad-r small.ad-long{display:block;margin:0}.ad-bar{position:absolute;inset:0 auto 0 0;border-radius:3px;min-width:3px;opacity:.2}.ad-zero{background:none!important}
.ad-pick{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0}.ad-pick button{font:500 .94rem/1 var(--sans);color:var(--ink);background:var(--paper);border:1px solid #B9C7BF;border-radius:8px;min-height:44px;padding:0 16px;cursor:pointer}.ad-pick button[aria-pressed=true]{background:var(--deep);border-color:var(--deep);color:#fff}
.ad-f p{margin:0;white-space:pre-line;overflow-wrap:anywhere}.ad-f small{display:block;margin:4px 0 0;color:var(--muted);font-size:.85rem}.ad-f li{padding:0 0 6px;border-bottom:1px solid var(--hair)}.ad-f li:last-child{border-bottom:0;margin:0}.ad-f button{font:500 .9rem/1 var(--sans);color:var(--green);background:none;border:0;min-height:44px;padding:0 18px 0 0;cursor:pointer}
.ad-m svg{display:block;width:100%;height:auto;margin:0 auto}.ad-m .ad-tip{min-height:2.8em}.ad-m .us path{stroke:#fff;stroke-width:1;vector-effect:non-scaling-stroke;stroke-linejoin:round}.ad-m .us path.on{stroke:#26332B;stroke-width:2}
.ad-m .dm text,.ad-m .us text{font-family:var(--sans);font-weight:700;text-anchor:middle;pointer-events:none}.ad-m .dm text{fill:#26332B;stroke:#FCFAF2;stroke-width:3.5px}.ad-m .dm text.nm{font-weight:500}.ad-m .dm .hit{fill:transparent;cursor:pointer}
.ad-scale{display:flex;align-items:center;gap:8px;margin:10px 0 0;font-size:.85rem;color:var(--muted)}.ad-scale i{flex:0 1 130px;height:10px;border-radius:5px}
details.ad-d2{margin:2px 0 0}details.ad-d2 summary{cursor:pointer;color:var(--green);padding:8px;font-size:.88rem}
.ad-s{border-top:1px solid var(--hair);padding:2px 0 8px}.ad-s>summary{display:flex;align-items:center;justify-content:space-between;min-height:44px;cursor:pointer;list-style:none}.ad-s>summary::-webkit-details-marker{display:none}.ad-s>summary::after{content:"";flex:none;width:9px;height:9px;margin:0 6px;border:solid var(--green);border-width:0 2px 2px 0;transform:rotate(45deg)}.ad-s[open]>summary::after{transform:rotate(-135deg)}.ad-s>summary h2{margin:0;font-size:1.2rem}.ad-s>p{margin:0 0 8px;font-size:.88rem;line-height:1.45}.ad-s{scroll-margin-top:52px}
.ad-side{position:sticky;top:0;z-index:2;display:flex;gap:0 16px;overflow-x:auto;scrollbar-width:none;margin:0 -18px 8px;padding:0 18px;background:var(--ground);border-bottom:1px solid var(--hair)}.ad-side::-webkit-scrollbar{display:none}.ad-side a{flex:none;font-size:.9rem;line-height:44px;color:var(--muted);text-decoration:none;white-space:nowrap}.ad-side a:hover{color:var(--ink)}.ad-side a[aria-current]{color:var(--ink);font-weight:600;box-shadow:inset 0 -3px var(--green)}
@media(min-width:900px){main{max-width:1000px}.ad-grid{display:grid;grid-template-columns:180px minmax(0,1fr);gap:24px;align-items:start}.ad-side{top:12px;flex-direction:column;margin:0;padding:0;border:0;overflow:visible}.ad-side a{line-height:1.3;padding:8px 12px;border-left:3px solid var(--hair)}.ad-side a[aria-current]{border-color:var(--green);box-shadow:none}.ad-side .ad-all{align-self:flex-start;padding:0 15px}.ad-s{scroll-margin-top:8px}.ad-main>.ad-s:first-child{border-top:0}}
.ad-all{flex:none;font:500 .9rem/1 var(--sans);color:var(--green);background:none;border:0;min-height:44px;padding:0 6px;cursor:pointer}`;

export function adminPage({ base }) {
  const body = `<h1>Admin</h1>
<div id="ad" aria-live="polite"><p class="muted">Loading…</p></div>
<noscript><p>This page needs JavaScript.</p></noscript>`;
  return layout({ base, path: "/admin", title: "Visitors and signups | Tennessee Valley Angler", description: "For the person who runs the site.", body, noindex: true, note: "", head: `<style>${CSS}</style>`, foot: `<script src="/drawn-map.js" defer></script><script src="/state-map.js" defer></script><script src="/admin.js" defer></script>` });
}
