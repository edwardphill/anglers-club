// The week's totals for the short note Edward gets about what to improve. The admin page needs a person signed in with Google,
// and the note is written when nobody is, so this puts the same totals in the site's own log on Vercel, which only the
// Vercel team can read. The answer to the request holds nothing, so it doesn't matter who asks.
//   GET /api/weekly   { ok }   (served by api/forum.js)
// A week is the last seven whole days, Central time, next to the seven before. Only totals: no names, emails, IDs, or
// anything a person wrote (a forum page goes by its address). Suggestions are a count; the words stay on the admin page.
import { route, clientIp } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { adminEmails, limit } from "./auth.js";
import { ZONE, dayOf } from "./visits.js";
import { POSTED, SIGNED, pageName, actionName, stateName, townName } from "./admin.js";
import { lastSearch } from "./search-console.js";

const TOP = 40;
const DAY = `to_char(to_timestamp(at / 1000) at time zone '${ZONE}', 'YYYY-MM-DD')`;
const back = (day, n) => new Date(Date.parse(day + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);

export async function weekly(now = Date.now()) {
  const today = dayOf(now), week = back(today, 7), before = back(today, 14), at = [week, before, today];
  const mine = "," + adminEmails().join(",") + ",";
  const SUMS = "coalesce(sum(n) filter (where day >= $1), 0)::int as week, coalesce(sum(n) filter (where day < $1), 0)::int as before";
  const tally = (table, by) => q(`select ${by.join(", ")}, ${SUMS} from ${table} where day >= $2 and day < $3 group by ${by.join(", ")} order by week desc, before desc, ${by.join(", ")} limit ${table === "event_counts" ? 150 : TOP}`, at);   // every action: a rare one, such as a signup, can matter most
  const named = (rows, name) => rows.map((r) => [name(r), r.week, r.before]);
  // One at a time: the database connection is a single one.
  const since = {};
  for (const [k, table] of Object.entries({ visitors: "visits", pages: "page_views", actions: "event_counts", places: "visit_places", assistants: "mcp_calls" })) since[k] = (await q(`select min(day) as day from ${table}`))[0].day;
  const visitors = (await q("select day, n from visits where day >= $1 and day < $2 order by day", [before, today])).map((r) => [r.day, r.n]);
  const pages = named(await tally("page_views", ["path"]), (r) => (pageName(r.path) === r.path ? r.path : `${pageName(r.path)} (${r.path})`));
  const actions = named(await tally("event_counts", ["name"]), (r) => `${actionName(r.name)} (${r.name})`);
  const states = named(await tally("visit_places", ["country", "region"]), stateName);
  const towns = named((await tally("visit_places", ["country", "region", "city"])).filter((r) => r.city), townName);
  const assistants = named(await tally("mcp_calls", ["who", "tool"]), (r) => `${r.who}: ${r.tool || "looked around"}`);
  const count = async (from, more, args) => { const [r] = await q(`select count(*) filter (where day >= $1)::int as week, count(*) filter (where day < $1)::int as before from (select ${DAY} as day, who from (${from}) a) b where day >= $2 and day < $3 ${more}`, args); return [r.week, r.before]; };
  const OTHERS = "and (who is null or who not in (select id from users u where u.google_sub is not null and u.email <> '' and position(',' || lower(u.email) || ',' in $4) > 0))";
  const added = {};
  for (const [kind, from] of Object.entries(POSTED)) added[kind] = await count(from, OTHERS, [...at, mine]);
  added.suggestions = await count("select user_id as who, at from feedback", OTHERS, [...at, mine]);
  added.signups = await count(`select u.id as who, u.at from users u where ${SIGNED.replace("$1", "$4")}`, "", [...at, mine]);
  const s = await lastSearch();
  return { about: { week: [week, back(today, 1)], before: [before, back(week, 1)], since, rows: "[name, this week, week before]" }, visitors, added, pages, actions, states, towns, assistants, search: s };
}

export const weeklyApi = route(["GET"], async (req) => {
  await limit("weekly:" + clientIp(req), 10, 3600e3);
  await ensureSchema();
  // One line for each part, so none is long enough to be cut off.
  for (const [part, value] of Object.entries(await weekly())) console.log(`WEEKLY ${part} ${JSON.stringify(value)}`);
});
