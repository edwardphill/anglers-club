// The site admin's page: daily visitors, top pages, signups, what people posted and everyone who has signed up. The page itself is an empty shell anyone
// can open; the numbers and names come from /api/admin, which answers only an admin (ADMIN_EMAILS, signed in with Google).
//   GET /api/admin   { today, since, days: [{ day, visitors, google, name }], totals, pagesSince, pages, pageDays, actionDays, placesSince, states, towns, posted, casting, chat, actionsSince, actions, search, mcp, errors, feedback, home, users }   (served by api/forum.js)
//   POST /api/admin { op: "home" | "home-off" }   leaves the connection this comes over out of the visitor counts, or stops
//   POST /api/admin { op: "feedback", id, action: done|undo|delete }   ticks a visitor's suggestion off, puts it back or deletes it
//   GET  /api/admin?op=errors   { errors } alone, which the open page asks for again every half minute
//   POST /api/admin { op: "error", kind, path, what, action: fixed|ignore }   takes an error off the list until it happens again, or for good
//   POST /api/admin { op: "search", pass }   reads Google Search Console again (lib/search-console.js)
// The admins' own accounts are left out of every count and of the list.
import { spot } from "./visitor-map.js";
import { route, readBody, str, HttpError } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, isAdmin, adminEmails, limit } from "./auth.js";
import { readSearch, lastSearch, SCOPE } from "./search-console.js";
import { ZONE, dayOf, netKey, homeNet, saveHome, forgetHome, markMine } from "./visits.js";
import { mcpUse } from "./mcp-count.js";
import { feedbackFor, markFeedback } from "./feedback.js";
import { errorsFor, markError } from "./errors.js";
import { TOOL_LIST } from "./mcp.js";
import { layout } from "./pages.js";
import { NAV, PRODUCTS, OTHER } from "./brand.js";

const DAYS = 30, USERS = 500, PAGES = 60, PLACES = 300;   // more than the page shows, so it can put the busiest today or this week first
// Calendar days up to and including `last`, oldest first.
const daysTo = (last, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(last + "T12:00:00Z") - (n - 1 - i) * 864e5).toISOString().slice(0, 10));

// What the pages are called. One under a named page goes by both ("Rivers: Caney Fork"); the rest go by their address.
const NAMES = { ...Object.fromEntries([...PRODUCTS, ...OTHER].map((p) => [p.path, p.name])), ...Object.fromEntries(NAV), "/": "Home", "/cast-map": "Cast Map", "/us-cast-map": "US Cast Map", "/cast-map/trip": "A friend's trip", "/guides": "Fly Fishing Guides", "/plan": "Trip Planner", "/trip-planner": "About the trip planner", "/about": "About", "/my-shop": "My Shop", "/privacy": "Privacy", "/fishing": "Fishing by Area", "/grouse": "Grouse Report" };

const under = (path) => { const m = /^(\/[a-z-]+)((?:\/[a-z]{3,}(?:-[a-z]+)*)+)$/.exec(path); return m && NAMES[m[1]] ? `${NAMES[m[1]]}: ${m[2].slice(1).replace(/[/-]/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase())}` : path; };
export const pageName = (path) => NAMES[path] || (path.startsWith("/club/") ? "A club's " + path.slice(6) + " tab" : under(path));
// What the page needs to ask Google for a new look, and the last one with its pages named. A club's address is left as it is: Google only knows it if it's public.
const searchOut = (s) => ({ client: process.env.GOOGLE_CLIENT_ID || "", scope: SCOPE, last: s && { ...s, pages: s.pages.map((p) => ({ ...p, path: p.name, name: pageName(p.name) })) } });

const STATES = Object.fromEntries("AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC Washington, D.C.|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming".split("|").map((s) => [s.slice(0, 2), s.slice(3)]));
const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
const country = (c) => { try { return COUNTRY.of(c) || c; } catch { return c; } };
// A state for the US, the country for anywhere else.
export const stateName = (r) => (r.country === "US" ? STATES[r.region] || "Elsewhere in the US" : country(r.country));
export const townName = (r) => `${r.city}, ${r.country === "US" ? r.region || "US" : country(r.country)}`;

// Tracked actions in plain words, by the name Analytics knows them by. One that isn't here shows as its name.
const ACTIONS = { from_google: "Came from Google", from_bing: "Came from Bing", from_duckduckgo: "Came from DuckDuckGo", from_yahoo: "Came from Yahoo", from_brave: "Came from Brave Search", from_ecosia: "Came from Ecosia", from_chatgpt: "Came from ChatGPT", from_claude: "Came from Claude", from_perplexity: "Came from Perplexity", from_gemini: "Came from Gemini", from_copilot: "Came from Copilot", from_mcp: "Came from an assistant using our tools",
  report_source_click: "Opened a report's source", column_click: "Opened a column", partner_click: "Opened the paper's site", subscribe_click: "Tapped subscribe", to_flyfisher: "Came over from River Watch",
  login: "Signed in", sign_up: "Signed up", login_prompt: "Was asked to sign in", login_dismiss: "Closed the sign-in box", tool_open: "Opened a tool", site_search: "Searched", faq_open: "Opened a question", share: "Shared something",
  stocking_water: "Opened a stocking water", stocking_filter: "Filtered the stocking list", stocking_action: "Used a stocking button", stocking_map: "Used the stocking map", flypicker_change: "Changed the Fly Picker", hatch_note: "Tapped the hatch by a title", hatch_open: "Opened a hatch", fly_feedback: "Rated a fly", river_request: "Asked for a river", species_open: "Opened a trout species", trout_filter: "Changed what the Trout Map shows", card_photo: "Put a photo on their trout card", catch_logged: "Logged a fish", trout_tell: "Told the Trout Map what they caught", trout_told: "Got a list of likely trout", dove_field: "Opened a dove field", dove_filter: "Filtered dove fields",
  planner_question: "Asked the trip planner", planner_answer: "Got a trip planner answer", planner_blocked: "Hit the trip planner limit", form_open: "Started a form", hit_list_save: "Saved a hit list", photo_chosen: "Picked a photo", photo_submit: "Posted a Fly Board photo", flyer_submit: "Posted a flyer", inquiry_sent: "Wrote about a flyer", forum_post: "Posted in the forum",
  club_created: "Started a club", club_action: "Did something in a club", trip_posted: "Added a calendar date", shop_action: "Did something in My shop", listing_added: "Added a listing", claim_sent: "Claimed a shop or guide", listing_open: "Opened a shop or guide", contact_click: "Contacted a shop or guide", link_out: "Opened a link to another site, a phone number or an email", listing_filter: "Filtered shops and guides", news_click: "Opened a news link", news_upvote: "Upvoted a news story", festival_click: "Opened a festival link", festival_filter: "Filtered festivals",
  cast_save: "Put a trip on the Cast Map", cast_join: "Tapped I'm in on the Cast Map", cast_drag: "Dragged the Cast Map figure", cast_near: "Looked for rivers near them on the Cast Map", cast_zoom_out: "Zoomed out to the US Cast Map", cast_remove: "Took a trip off the Cast Map", cast_invite_view: "Opened a friend's trip",
  calendar_add: "Added a stocking calendar", box_copy: "Copied the stocking box for a website", hunt_link: "Opened a hunting link", hunt_request: "Asked for a hunting state or bird", chat_available: "Saw that chat was open", chat_open: "Opened chat", chat_hide: "Closed the chat button", chat_join: "Joined the chat room", chat_starter: "Tapped a suggested first message", chat_message: "Sent a chat message", chat_private_open: "Opened a private chat", chat_private_start: "Started a private chat", chat_report: "Reported a chat message", chat_block: "Blocked someone in chat", chat_clear: "Cleared a chat", challenge_state: "Worked on the three-state challenge", challenge_finish: "Finished the three-state challenge", profile_save: "Saved a profile", profile_remove: "Removed a profile", member_open: "Opened a member's profile", member_report: "Reported a member", feedback_shown: "Was asked what else to build", feedback_sent: "Suggested something", feedback_close: "Closed the suggestion card", request_failed: "Hit a failed request", site_error: "Hit a page error", dam_schedule: "Opened a dam schedule", trip_flies: "Opened a trip's flies" };
// Counted, but not something a person did: what was put in front of them, and errors. Kept out of the total.
const QUIET = ["login_prompt", "chat_available", "feedback_shown", "request_failed", "site_error"];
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

export const adminApi = route(["GET", "POST"], async (req, res) => {
  await ensureSchema();
  const user = await currentUser(req);
  if (!user) throw new HttpError(401, "Sign in with Google to see this page.");
  if (!isAdmin(user)) throw new HttpError(403, "This page is only for the person who runs the site.");
  markMine(res);   // this browser is the admin's from now on, signed in or not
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
    if (op === "error") {
      const action = str(b.action, 10);
      if (!["fixed", "ignore"].includes(action)) throw new HttpError(400, "That isn't something this page does.");
      await markError(b, action);
      return { ok: true };
    }
    if (op === "home") await saveHome(req);
    else if (op === "home-off") await forgetHome();
    else throw new HttpError(400, "That isn't something this page does.");
    return { home: await homeOut(req) };
  }
  const mine = "," + adminEmails().join(",") + ",";
  const today = dayOf(Date.now()), days = daysTo(today, DAYS);
  if (req.query && req.query.op === "errors") return { errors: await errorsFor(days, pageName) };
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
  const pageDays = await q("select day, sum(n)::int as n from page_views where day >= $1 group by day", [days[0]]), actionDays = await q("select day, sum(n)::int as n from event_counts where day >= $1 and not (name = any($2)) and name not like 'from\\_%' group by day", [days[0], QUIET]);
  const chatDays = perDay(await q("select day, n from event_counts where day >= $1 and name = 'chat_message'", [days[0]]), acted && acted.day), last = (n) => chatDays.slice(-n).reduce((t, d) => t + (d.n || 0), 0);
  const [casting] = await q("select count(distinct user_id)::int as n from cast_trips where day >= $1", [today]);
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
    actionsSince: (acted && acted.day) || null, actions: actions.map((a) => ({ name: actionName(a.name), event: a.name, quiet: QUIET.includes(a.name), arrival: a.name.startsWith("from_"), today: a.today, week: a.week, month: a.month })),
    posted, casting: casting.n, chat: { today: last(1), week: last(7), month: last(DAYS), days: chatDays }, search: searchOut(await lastSearch()), mcp: await mcpUse(days, Object.fromEntries(TOOL_LIST.map((t) => [t.name, t.title || t.name]))), errors: await errorsFor(days, pageName), feedback: await feedbackFor(days, own, pageName), home: await homeOut(req),
    users: users.map((u) => ({ forum: 0, board: 0, trout: 0, clubs: 0, dates: 0, ...by[u.id], name: u.name, email: u.email, google: u.google, at: Number(u.at), seen: Number(u.seen) })),
  };
});

// Airtable's dashboards are the model: white cards with a hairline on light gray, thin lines, plain headline numbers, the sections down the side.
const CSS = `body{background:#F7F8FA}main{--ground:#F7F8FA;--hair:#E3E6EB;--ink:#1D1F25;--muted:#616670;--acc:#166EE1;color:var(--ink)}main h1{margin:20px 0 4px;font-size:1.5rem}main p{margin:0 0 8px}
.ad-n,.ad-duo,.ad-2,.ad-six{display:grid;gap:10px;margin:0 0 10px}.ad-n{grid-template-columns:repeat(auto-fit,minmax(90px,1fr))}.ad-duo,.ad-six,.ad-4{grid-template-columns:repeat(2,minmax(0,1fr))}.ad-2{grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))}
.ad-n>div,.ad-c,.ad-b{background:var(--paper);border:1px solid var(--hair);border-radius:6px;padding:10px 12px;min-width:0}.ad-b,.ad-s>.ad-c{margin:0 0 10px}.ad-2>.ad-b{margin:0}.ad-c h3,.ad-b h3{margin:0;font-size:.88rem;letter-spacing:0}
.ad-n span{display:block;color:var(--muted);font-size:.8rem;line-height:1.35}.ad-n b{display:block;font-size:1.75rem;line-height:1.2;font-weight:600;letter-spacing:-.02em}.ad-n small{display:block;color:var(--muted);font-size:.76rem;line-height:1.35}
.ad-tip{min-height:1.4em;margin:0 0 10px!important;font-size:.8rem;line-height:1.4;color:var(--muted)}.ad-plot{position:relative;height:96px;margin-left:30px}.ad-c .ad-plot svg{display:block;width:100%;height:100%;overflow:visible}.ad-plot span{position:absolute;right:calc(100% + 6px);transform:translateY(-50%);font-size:.7rem;line-height:1;color:var(--muted);font-variant-numeric:tabular-nums}.ad-touch{touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:pointer}.ad-read{display:flex;align-items:center;margin:0 -6px 4px 0}.ad-read .ad-tip{flex:1;min-width:0;margin:0!important}.ad-step{touch-action:manipulation;flex:none;display:grid;place-items:center;width:28px;height:28px;padding:0;background:none;border:0;border-radius:5px;cursor:pointer}.ad-step::before{content:"";width:7px;height:7px;border:solid var(--ink);border-width:0 0 1.5px 1.5px;transform:translateX(2px) rotate(45deg)}.ad-step.next::before{transform:translateX(-2px) rotate(225deg)}@media(hover:hover){.ad-step:hover{background:#ECEFF3}}.ad-step[aria-disabled=true]{opacity:.25;cursor:default}
.ad-x{display:flex;justify-content:space-between;gap:6px;margin:6px 0 0 30px;color:var(--muted);font-size:.7rem;white-space:nowrap}.ad-2>.ad-c{display:flex;flex-direction:column}.ad-2>.ad-c .ad-touch{flex:1;display:flex;flex-direction:column}.ad-2>.ad-c .ad-plot{flex:1 0 96px}
.ad-key{display:flex;gap:2px 14px;flex-wrap:wrap;color:var(--muted);font-size:.8rem;margin:2px 0!important}.ad-key i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}
.ad-b h3{margin-bottom:6px}.ad-b .ad-note{margin:-4px 0 8px;font-size:.8rem;line-height:1.4}.ad-b ol{list-style:none;margin:0;padding:0}.ad-b li{position:relative;margin:0 0 2px;padding:0}
.ad-r{position:relative;display:flex;justify-content:space-between;gap:12px;font-size:.86rem;line-height:1.35;padding:4px 8px}.ad-r a{color:var(--ink);text-decoration:none}.ad-r a:hover{color:var(--acc);text-decoration:underline}.ad-r>:first-child{min-width:0;overflow-wrap:anywhere}.ad-r b{font-weight:500;font-variant-numeric:tabular-nums}.ad-r small{color:var(--muted);font-size:.76rem;margin-left:8px}.ad-r small.ad-long{display:block;margin:0}.ad-new li+li{border-top:1px solid var(--hair)}.ad-new .ad-r{padding:6px 0}.ad-new .ad-r b{white-space:nowrap;font-weight:400;color:var(--muted)}.ad-new .ad-r span{font-weight:600}.ad-new small.ad-long{font-size:.84rem;color:var(--ink);user-select:all}.ad-new .ad-more{margin:8px 0 0}.ad-bar{position:absolute;inset:0 auto 0 0;border-radius:3px;min-width:2px;opacity:.14}.ad-zero{background:none!important}
.ad-pick{display:inline-flex;background:#E9ECF1;border-radius:6px;padding:2px}.ad-pick button{font:500 .86rem/1 var(--sans);color:var(--muted);background:none;border:0;border-radius:5px;min-height:40px;padding:0 16px;cursor:pointer}.ad-pick button[aria-pressed=true]{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(20,24,36,.18)}.ad-top2{padding:8px 0 2px;background:var(--ground)}
.ad-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:.86rem}.ad-h p{margin:0;flex:1 1 260px;line-height:1.45}.ad-h .si-err{flex:1 1 100%}.ad-h .si-err:empty{display:none}.ad-s .cta{font-size:.86rem;cursor:pointer;min-height:44px;border-radius:6px;margin:0;border:1px solid var(--acc);background:var(--acc)}.ad-s .cta.ghost{background:#fff;color:var(--ink);border-color:#CDD2DB}
.ad-f p{margin:0;white-space:pre-line;overflow-wrap:anywhere}.ad-f small{display:block;margin:4px 0 0;color:var(--muted);font-size:.8rem}.ad-f li{padding:0 0 6px;border-bottom:1px solid var(--hair)}.ad-f li:last-child{border-bottom:0;margin:0}.ad-f button{font:500 .86rem/1 var(--sans);color:var(--acc);background:none;border:0;min-height:44px;padding:0 18px 0 0;cursor:pointer}
.ad-m svg{display:block;width:100%;height:auto;margin:0 auto}.ad-m .ad-tip{min-height:2.8em}.ad-m .us path{stroke:#C3CAD6;stroke-width:1;vector-effect:non-scaling-stroke;stroke-linejoin:round}.ad-m .us path.on{stroke:#1D1F25;stroke-width:2}
.ad-m .se{border-radius:4px}.ad-m .se path{vector-effect:non-scaling-stroke;stroke-linejoin:round}.ad-m .se .st{fill:#fff;stroke:#AEB6C4;stroke-width:1}.ad-m .se .ours{stroke:#5B6577;stroke-width:1.3;fill:none}.ad-m .se .co{fill:none;stroke:#EDF0F4;stroke-width:.8}
.ad-m .se text,.ad-m .us text{font-family:var(--sans);font-weight:700;text-anchor:middle;pointer-events:none}.ad-m .se text{fill:#1D1F25;stroke:#fff;stroke-width:3px;paint-order:stroke;stroke-linejoin:round}.ad-m .se text.nm{font-weight:500;fill:#444B59}.ad-m .se .hit{fill:transparent;cursor:pointer}
.ad-scale{display:flex;align-items:center;gap:8px;margin:8px 0 0;font-size:.78rem;color:var(--muted)}.ad-scale i{flex:0 1 130px;height:8px;border-radius:4px}.ad-m .ad-top{margin:4px 0 0;font-size:.78rem;line-height:1.4}
.ad-live{display:inline-flex;align-items:center;gap:6px}.ad-live::before{content:"";width:8px;height:8px;border-radius:50%;background:#048A0E}.ad-warn{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;margin:0 0 10px;background:#FFF4F2;border:1px solid #F2C4BC;border-radius:6px;font-size:.9rem;color:var(--ink)}.ad-e p{font-weight:500}.ad-e li>div{margin:0}details.ad-d2{margin:2px 0 0}details.ad-d2 summary{cursor:pointer;color:var(--acc);padding:8px;font-size:.84rem}
.ad-s{margin:0;padding:6px 0 8px;scroll-margin-top:48px}.ad-s>summary{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;list-style:none}.ad-s>summary::-webkit-details-marker{display:none}.ad-s>summary::before{content:"";flex:none;width:7px;height:7px;margin:0 2px;border:solid var(--muted);border-width:0 1.5px 1.5px 0;transform:rotate(-45deg)}.ad-s[open]>summary::before{transform:rotate(45deg)}.ad-s>summary h2{margin:0;font-size:1.06rem}.ad-s>p{font-size:.84rem;line-height:1.45}.ad-s:not([open]){border-bottom:1px solid var(--hair);padding:0}
.ad-side{position:sticky;top:0;z-index:3;display:flex;gap:0 4px;overflow-x:auto;scrollbar-width:none;margin:0 -18px;padding:4px 14px;background:var(--ground);border-bottom:1px solid var(--hair)}.ad-side::-webkit-scrollbar{display:none}.ad-side a{flex:none;padding:0 10px;border-radius:5px;font-size:.86rem;line-height:40px;color:var(--muted);text-decoration:none;white-space:nowrap}.ad-side a[hidden]{display:none}.ad-side a:hover{color:var(--ink);background:#ECEFF3}.ad-side a[aria-current]{color:#0D52AC;background:#E3EDFC;font-weight:500}
.ad-all{flex:none;font:500 .84rem/1 var(--sans);color:var(--acc);background:none;border:0;min-height:40px;padding:0 10px;cursor:pointer}
.ad-six .ad-plot{height:72px}@media(min-width:700px){.ad-six{grid-template-columns:repeat(3,minmax(0,1fr))}.ad-4{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:699px){.ad-duo,.ad-six{grid-template-columns:minmax(0,1fr)}.ad-c .ad-plot,.ad-six .ad-plot{height:120px}.ad-c .ad-tip{font-size:1rem;color:var(--ink)}.ad-step{width:44px;height:44px}.ad-touch{padding-bottom:8px;margin-bottom:-8px}.ad-x{font-size:.78rem}}@media(min-width:900px){main,footer{max-width:1000px}.ad-grid{display:grid;grid-template-columns:176px minmax(0,1fr);gap:24px;align-items:start}.ad-side{top:10px;flex-direction:column;gap:2px;margin:8px 0 0;padding:0;border:0;overflow:visible}.ad-side a{line-height:1.3;padding:8px 10px}.ad-side .ad-all{align-self:flex-start}.ad-top2{position:sticky;top:0;z-index:2}.ad-s{scroll-margin-top:52px}}`;

export function adminPage({ base }) {
  const body = `<h1>Admin</h1>
<div id="ad" aria-live="polite"><p class="muted">Loading…</p></div>
<noscript><p>This page needs JavaScript.</p></noscript>`;
  return layout({ base, path: "/admin", title: "Visitors and signups | Tennessee Valley Angler", description: "For the person who runs the site.", body, noindex: true, note: "", head: `<style>${CSS}</style>`, foot: `<script src="/state-map.js" defer></script><script src="/admin.js" defer></script>` });
}
