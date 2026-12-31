// The trip planner (the trip planner): an angler or a club member asks where and when to fish; Claude answers from the app's data
// (the Fly Picker's hatch model and reports, the state stocking schedule, the club's trip reports
// and planned trips) plus a few targeted web searches for what changes daily (dam generation,
// flows, weather, fresh reports). Answers stream back to the page as newline-delimited JSON.
import { createRequire } from "node:module";
import { q } from "./db.js";
import FP from "./fp-engine.cjs";
import { AREAS, RULES_CHECKED } from "./areas.js";
import { seasonsText } from "./seasons.js";
import { guideOut, resolveShops, tripNames, miles as guideMiles } from "./guides.js";

const require = createRequire(import.meta.url);
const FPDATA = require("../data/flypicker.json");
const STOCK = require("../data/stocking-tn.json");
const STOCK_GA = require("../data/stocking-ga.json");
const STOCK_NC = require("../data/stocking-nc.json");
const GEN = require("../data/generation.json");

const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MON = MONTH.map((m) => m.slice(0, 3));

export const MODEL = () => process.env.PLANNER_MODEL || "claude-sonnet-5-5";
const API = () => (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "") + "/v1/messages";

/* ---------- dates ---------- */
export function todayIn(tz) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
const parseD = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDays = (s, n) => { const d = parseD(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const longDate = (s) => parseD(s).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDate = (s) => parseD(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function miles(a, b) {
  const r = 3958.8, rad = Math.PI / 180, p1 = a.lat * rad, p2 = b.lat * rad;
  const x = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(x)));
}

// Public questions have no club, only a state: say "from a central point in Tennessee", not "from the club".
const fromWhere = (club) => (club.public ? club.from : "the club");

/* ---------- the club's data, as compact text for the prompt ---------- */
function flyPickerSection(club, t0) {
  const month = Number(t0.slice(5, 7));
  const rivers = Object.entries(FPDATA.rivers).filter(([, r]) => r.region === club.region);
  const lines = [`## What's eating and what to fish (the Fly Picker, ${MONTH[month - 1]})`,
    "Modeled from the season, typical water temperature, and fishing reports. For each river the Fly Picker names the 2 or 3 flies worth tying on and says whether dries are worth it this month. Use those, not a longer list."];
  const asReq = (req) => ({ fly_type: "any", water_temp_f: null, sky: "partly", windy: false, flow: "normal", date: t0, ...req });
  const link = (s) => (s.url ? `[${s.site}](${s.url})` : s.site);
  const one = (req, label) => {
    const a = FP.advise(asReq(req));
    const r = FP.recommend(asReq(req));
    lines.push(`### ${label} (typical water ${r.conditions.water_temp_f}°F)`);
    if (a.dries) lines.push(`Dries: ${a.dries.verdict === "no" ? "NO" : a.dries.verdict === "yes" ? "YES" : "ONLY IF FISH ARE RISING"}. ${a.dries.text}`);
    for (const f of a.picks) {
      const src = a.kind === "plan" ? a.src.map(link).join("; ") : (f.sources?.items || []).slice(0, 2).map((s) => `[${s.site}, ${s.place}, ${s.date}](${s.url})`).join("; ");
      lines.push(`- ${f.name} ${f.sizes || ""} (${f.family}): ${f.why}${src ? `. Reports: ${src}` : ""}`);
    }
    if (!a.picks.length) lines.push("- Nothing fits strongly enough to recommend.");
    return a;
  };
  for (const [id, river] of rivers) {
    const a = one({ river: id }, `${river.label || river.name}: ${river.place || ""}`);
    for (const f of a.facts || []) lines.push(`- Rule or fact: ${f.text} ([${f.source}](${f.url}))`);
    const notes = (river.hatch_notes || []).filter((n) => (n.months || []).includes(month));
    for (const n of notes) lines.push(`- Note: ${n.text}${n.url ? ` ([${n.source}${n.date ? ", " + n.date : ""}](${n.url}))` : ""}`);
  }
  const types = club.region === "south" ? ["tailwater", "freestone", "small_stream"] : ["freestone", "tailwater"];
  for (const wt of types) one({ region: club.region, water_type: wt }, `Any ${FPDATA.water_types[wt]?.name || wt} in the ${club.region} region`);
  return lines.join("\n");
}

// Georgia publishes how often each water is stocked, not which days. The prompt says so, so the planner never makes up a date.
function stockingSectionGA(club, t0) {
  const D = STOCK_GA, month = Number(t0.slice(5, 7));
  const rows = D.waters.map((w) => {
    const mi = Math.min(...w.county.split(", ").map((c) => miles(club, { lat: D.counties[c][0], lon: D.counties[c][1] })));
    const g = D.groups[w.group - 1], plan = w.mark ? g.marks[w.mark].text : g.text;
    return { mi, line: `- ${w.name} (${w.county} ${w.county.includes(",") ? "counties" : "County"}, about ${mi} mi from ${fromWhere(club)}): ${plan}` };
  }).filter((r) => r.mi <= 150).sort((a, b) => a.mi - b.mi);
  return [`## Stocking (${D.agencyLong} ${D.season} frequency sheet, ${D.source})`,
    `Georgia publishes how often each water is stocked, not the days. The regular schedule runs ${D.months}, and it is ${month >= 3 && month <= 10 ? "inside" : "outside"} that season today. ${D.winter} Never give a stocking date for a Georgia water, and never say one was stocked on a particular day from this list. The state's weekly stocking report (${D.weekly}) lists the waters stocked in a past week, posted after the stocking; fetch it when the question is about what went in recently, and say when its latest week was. Distances run to the county seat, so they are rough. Waters within 150 miles, nearest first:`,
    ...rows.slice(0, 60).map((r) => r.line)].join("\n");
}

// North Carolina: only the Delayed Harvest dates are in hand. The prompt says what is missing, so the planner checks the state's own pages for the rest.
function stockingSectionNC(club, t0) {
  const D = STOCK_NC;
  const rows = D.waters.map((w) => ({ mi: miles(club, w), line: w })).filter((r) => r.mi <= 175).sort((a, b) => a.mi - b.mi)
    .map(({ mi, line: w }) => `- ${w.name} (${w.county} Co., about ${mi} mi from ${fromWhere(club)}): scheduled ${w.ev.map((e) => shortDate(e[0]) + (e[0] < t0 ? " (past)" : "")).join(", ")}`);
  return [`## Stocking (${D.agencyLong}, Delayed Harvest, ${D.season}, ${D.source})`,
    `These are scheduled dates, not confirmed stockings. As of ${D.compiled} no later dates were posted; never guess one. Hatchery Supported waters are not in this list: the state publishes them at ${D.hatchery}, and what was stocked this week at ${D.daily}. Fetch those when the question needs them. Delayed Harvest waters have seasonal catch-and-release and artificial-only rules; tell the angler to check the current ones. Distances are rough. Waters within 175 miles, nearest first:`,
    ...rows].join("\n");
}

function stockingSection(club, t0) {
  if (club.state === STOCK_NC.state) return stockingSectionNC(club, t0);
  if (club.state === STOCK_GA.state) return stockingSectionGA(club, t0);
  if (club.state !== STOCK.state) return "";
  const evEnd = (e) => (e[1] === "week" ? addDays(e[0], 5) : e[0]);
  const label = (e) => (e[1] === "week" ? `week of ${shortDate(e[0])}` : shortDate(e[0]));
  const month = Number(t0.slice(5, 7));
  const rows = [];
  for (const L of STOCK.waters) {
    const mi = miles(club, L);
    if (mi > 175) continue;
    const recent = L.ev.filter((e) => evEnd(e) < t0 && e[0] >= addDays(t0, -35));
    const next = L.ev.filter((e) => evEnd(e) >= t0 && e[0] <= addDays(t0, 45)).slice(0, 3);
    const monthly = [...new Set(L.months.flatMap((m) => m[1]))].sort((a, b) => a - b);
    if (!recent.length && !next.length && !monthly.includes(month)) continue;
    const bits = [];
    if (recent.length) bits.push("stocked " + recent.slice(-2).map(label).join(", "));
    if (next.length) bits.push("next " + next.map(label).join(", "));
    if (monthly.length) bits.push("stocked monthly in " + monthly.map((m) => MON[m - 1]).join(", "));
    rows.push({ mi, line: `- ${L.name} (${L.county} Co., ${mi} mi from ${fromWhere(club)}; ${L.types.join(", ")}; ${L.species.join(", ")}): ${bits.join("; ")}` });
  }
  rows.sort((a, b) => a.mi - b.mi);
  return [`## Stocking (${STOCK.agency} ${STOCK.season} schedule, ${STOCK.source})`,
    `"Week of" dates are Sundays; the stocking happens within five days. Waters within 175 miles with a stocking in the last five weeks or the next six:`,
    ...rows.slice(0, 45).map((r) => r.line)].join("\n");
}

// The page each state keeps its trout rules on. Rules come from the agency or its official guide, never from a shop.
export const RULE_PAGES = {
  TN: { name: "Tennessee trout regulations", url: "https://www.eregulations.com/tennessee/fishing/trout-regulations" },
  NC: { name: "NC Wildlife Resources Commission trout rules", url: "https://www.ncwildlife.gov/fishing/trout-fishing-north-carolina" },
  GA: { name: "Georgia trout regulations", url: "https://www.eregulations.com/georgia/fishing/trout-fishing" },
};
const PLACE_NAMES = { TN: "Tennessee", NC: "North Carolina", GA: "Georgia" };
// What the Tennessee page itself marks as different from the year before. Nothing else may be called a change.
const RULE_CHANGES = "The Tennessee page marks two changes for 2026: Big Soddy Creek's catch-and-release season now starts November 1 instead of October 1, and Piney River is no longer Delayed Harvest.";

function rulesSection() {
  const seen = new Set(), rules = [];
  for (const a of AREAS) for (const [text, source, url] of a.rules) if (!seen.has(text)) { seen.add(text); rules.push(`- ${text} ([${source}](${url}))`); }
  return ["## Fishing rules, from the agencies",
    "Each state's own page:", ...Object.entries(RULE_PAGES).map(([st, r]) => `- ${PLACE_NAMES[st]}: [${r.name}](${r.url})`),
    `Rules read on the agencies' pages on ${RULES_CHECKED} (the river notes above hold more, each with its source):`, ...rules,
    RULE_CHANGES].join("\n");
}

// An answer that states a rule always carries the state's page. The model is asked to link it; when it doesn't, this adds the line.
const RULE_WORDS = /delayed harvest|catch[ -]and[ -]release|artificial (?:lures?|flies|only)|artificials|\bno bait\b|\bpermits?\b|\blicen[sc]es?\b|\bcreel\b|\b(?:daily|bag|size|length|statewide) limit|\b(?:trout|fish|browns?|rainbows?) (?:a|per) day\b|\d+[- ]inch(?:es)? (?:minimum|or (?:longer|over))|\bslot\b|closed to (?:all )?fishing/i;
export function rulesLine({ answer, urls = [], question = "", state }) {
  if (!RULE_WORDS.test(answer)) return "";
  const said = `${question}\n${answer}`, has = (w) => new RegExp(`\\b${w}\\b`).test(said);
  // The water decides whose rules apply, so a river or state named in the exchange comes before the angler's own state.
  let states = Object.keys(RULE_PAGES).filter((st) => has(PLACE_NAMES[st]) || Object.values(FPDATA.rivers).some((r) => String(r.place).endsWith(`, ${st}`) && has(r.name.replace(/ River$/, ""))));
  if (!states.length) states = RULE_PAGES[state] ? [state] : [];
  const linked = [...urls, ...(answer.match(/https?:\/\/[^\s)\]>]+/g) || [])];
  const missing = states.filter((st) => !linked.some((u) => u.replace(/\/$/, "").startsWith(RULE_PAGES[st].url)));
  if (!missing.length) return "";
  return `\n\nCheck the current rules before you go: ${missing.map((st) => `[${RULE_PAGES[st].name}](${RULE_PAGES[st].url})`).join(", ")}.`;
}

async function clubSection(club, t0) {
  const [reports, trips] = await Promise.all([
    q(`select t.water, t.title, t.date, t.kind, r.worked, r.count, r.cond, r.notes, m.handle
       from reports r join trips t on t.id = r.trip_id left join members m on m.id = r.member_id
       where r.club_id = $1 and t.date >= $2 order by t.date desc limit 25`, [club.id, addDays(t0, -120)]),
    q(`select t.water, t.title, t.date, t.time, t.seats, m.handle as host,
         (select count(*) from rsvps v where v.trip_id = t.id and v.status = 'in')::int as ins
       from trips t left join members m on m.id = t.host_id
       where t.club_id = $1 and t.date >= $2 and t.date <= $3 and not t.canceled and t.kind = 'fish'
       order by t.date, t.time limit 20`, [club.id, t0, addDays(t0, 21)]),
  ]);
  const lines = ["## The club's recent trip reports"];
  if (!reports.length) lines.push("None in the last four months.");
  for (const r of reports) {
    const bits = [r.worked && `worked: ${r.worked}`, r.count !== null && r.count !== undefined && `${r.count} ${r.kind === "hunt" ? "harvested" : "fish"}`, r.cond && `conditions: ${r.cond}`, r.notes && `notes: ${String(r.notes).slice(0, 240)}`].filter(Boolean);
    lines.push(`- ${shortDate(r.date)}, ${r.title || r.water}${r.title && r.water ? ` (${r.water})` : ""}, ${r.handle || "a member"}: ${bits.join("; ")}`);
  }
  lines.push("", "## Fishing trips members have planned (next three weeks)");
  if (!trips.length) lines.push("None.");
  for (const t of trips) {
    const seats = t.seats === null || t.seats === undefined ? "open invite" : `${Math.max(0, t.seats - t.ins)} of ${t.seats} seats open`;
    lines.push(`- ${shortDate(t.date)}${t.time ? " " + t.time : ""}: ${t.title || t.water}${t.title && t.water ? ` (${t.water})` : ""}, hosted by ${t.host || "a member"}, ${seats}`);
  }
  return lines.join("\n");
}

function generationSection() {
  if (!GEN.length) return "";
  return ["## Dam generation schedules (check these first for tailwater questions)",
    ...GEN.map((g) => `- ${g.water}, ${g.dam}: ${g.url} (${g.note})`)].join("\n");
}

// Guides who have signed up on Tennessee Valley Angler and work near the club (or on the club region's rivers): the trip planner
// names them first when someone asks about a guided trip or the pick is on their water. Guides who haven't signed up
// can still be mentioned from a web search, and the prompt says so.
async function guidesSection(club, base) {
  const rows = await q("select * from guides where status = 'active' order by name limit 200");
  const regionRivers = new Set(Object.entries(FPDATA.rivers).filter(([, r]) => r.region === club.region).map(([id]) => id));
  const listed = rows.length ? await q("select slug, name, instagram from fly_shops where status = 'active'") : [];
  const picked = rows.map((g) => {
    const mi = g.lat != null && g.lon != null ? guideMiles(club, { lat: g.lat, lon: g.lon }) : null;
    const near = (mi !== null && mi <= 200) || (g.rivers || []).some((k) => regionRivers.has(k)) || (mi === null && !(g.rivers || []).length);
    return near ? { g: guideOut({ ...g, shops: resolveShops(g.shops, listed) }), mi } : null;
  }).filter(Boolean).sort((a, b) => (a.mi ?? 1e9) - (b.mi ?? 1e9)).slice(0, 12);
  const lines = ["## Guides who list themselves on Tennessee Valley Angler (anglers can message them on Tennessee Valley Angler)"];
  if (!picked.length) {
    lines.push("None near " + (club.public ? "this place" : "this club") + " yet. For a guided trip you may search the web for guides or outfitters on that water and name a couple; say they aren't on Tennessee Valley Angler.");
    return lines.join("\n");
  }
  for (const { g, mi } of picked) {
    const rivs = (g.rivers || []).map((k) => (FPDATA.rivers[k] || {}).name).filter(Boolean);
    const bits = [
      [...rivs, g.waters].filter(Boolean).length ? "guides on " + [...rivs, g.waters].filter(Boolean).join(", ") : "",
      tripNames(g.trips).length ? "trips: " + tripNames(g.trips).join(", ") : "",
      g.years ? `${g.years} years guiding (self-reported)` : "",
      g.credentials ? `${g.credentials} (self-reported)` : "",
      g.instagrams.length ? "Instagram " + g.instagrams.map((h) => "@" + h).join(", ") : "",
      g.shops.length ? "works with " + g.shops.map((s) => s.name + (s.listed ? "" : " (not on Tennessee Valley Angler)")).join(", ") : "",
    ].filter(Boolean);
    lines.push(`- ${g.name}${g.city ? " (" + [g.city, g.state].filter(Boolean).join(", ") + (mi !== null ? `, about ${mi} mi from ${fromWhere(club)}` : "") + ")" : ""}: ${bits.join("; ")}. ${String(g.about).slice(0, 220)} Tennessee Valley Angler page, with a message button: ${base}/guides/${g.slug}`);
  }
  lines.push("These profiles are written by the guides and aren't verified. Instagram and shop ties are things the member can check.");
  return lines.join("\n");
}

export async function buildContext(club, t0, { base = "" } = {}) {
  const waters = Array.isArray(club.waters) ? club.waters : [];
  const head = club.public
    ? [`# An angler in ${club.stateName}${club.city !== club.stateName ? ", near " + club.city : ""}`,
       `Reference point: ${club.lat}, ${club.lon}, a central point in ${club.stateName}. Distances below are measured from it, so treat them as rough; use the place the angler named for anything about "near me".`]
    : [`# ${club.name}, ${club.city}, ${club.state}`,
       `Club location: ${club.lat}, ${club.lon}. Home waters: ${waters.length ? waters.join(", ") : "not listed"}.`];
  return [
    ...head,
    `Today: ${longDate(t0)}. Tomorrow: ${longDate(addDays(t0, 1))}.`,
    "",
    generationSection(),
    "",
    flyPickerSection(club, t0),
    "",
    stockingSection(club, t0),
    "",
    rulesSection(),
    "",
    seasonsText(t0),
    "",
    club.id ? await clubSection(club, t0) : "",
    "",
    await guidesSection(club, base),
  ].filter((x) => x !== null).join("\n");
}

export function systemPrompt(club, t0) {
  const text = systemPromptText(club, t0);
  return club.public ? publicWording(text, club) : text;
}

// The public guide has no club and no trip reports: same instructions, said to an angler instead of a club member.
function publicWording(text, club) {
  return text
    .replace(/^You are the trip planner for the .*? who fish together\. Members ask where and when to go fishing\./, `You are the trip planner on Tennessee Valley Angler. Anglers ask where and when to go fishing. This one fishes in ${club.stateName}${club.city !== club.stateName ? ", near " + club.city : ""}.`)
    .replace("the Fly Picker's hatch model and the fishing reports behind it, the state stocking schedule, and the club's own trip reports and planned trips", "the Fly Picker's hatch model and the fishing reports behind it, and the state stocking schedule where there is one")
    .replace(/the club data/g, "the data").replace(/club data/g, "data")
    .replace(/the member/g, "the angler").replace(/The member/g, "The angler").replace(/a member/g, "an angler").replace(/members/g, "anglers").replace(/Members/g, "Anglers")
    .replace("near the club", "near the angler")
    .replace(/ If an angler already has a trip planned that fits, say so\./, "")
    + (club.state === "TN" ? "" : club.state === "GA" ? `\nThe stocking frequencies cover Georgia, but Georgia publishes no dates. The Fly Picker's hatch model and the dam generation pages cover Tennessee and the Southeast, so for Georgia water lean on web search for local reports, say plainly what you could not confirm, and don't present a Tennessee hatch chart as local.` : club.state === "NC" ? `\nThe stocking list covers only North Carolina's Delayed Harvest waters. The Fly Picker's hatch model covers the Southeast and the dam generation pages cover Tennessee, so for North Carolina water lean on web search for local reports, say plainly what you could not confirm, and don't present a Tennessee hatch chart as local.` : `\nThe Fly Picker's hatch model and the stocking schedule cover mostly Tennessee and the Southeast. For water elsewhere, lean on web search, say plainly what you could not confirm, and don't present a Tennessee hatch chart as local.`);
}

function systemPromptText(club, t0) {
  return `You are the trip planner for the ${club.name}, a private club of friends around ${club.city}, ${club.state} who fish together. Members ask where and when to go fishing. Answer like a well-informed friend at the local fly shop: direct, specific and brief.

Today is ${longDate(t0)} in ${club.tz}. Work out the exact date the member means ("tomorrow", "Saturday", "this weekend") from that.

Start from the club data in the member's message: the Fly Picker's hatch model and the fishing reports behind it, the state stocking schedule, and the club's own trip reports and planned trips. Then use web search, and fetch a page when a search result isn't enough, for what changes day to day and isn't in the data:
- dam release or generation schedules for tailwaters. Use the schedule pages listed in the club data first (for the Caney Fork, TVA's page for Center Hill Dam). TVA also posts schedules for its own dams, such as Tims Ford on the Elk River and Normandy on the Duck, and for the Corps of Engineers dams on the Cumberland system, such as Dale Hollow on the Obey. Those pages load their numbers with scripts, so if a fetch comes back without the schedule, say so and link the page,
- current flows or gauge heights (USGS),
- the weather forecast for the day in question,
- fishing reports from the last few weeks.
Keep searches few and targeted. If you can't find a generation schedule or a flow, say so plainly and say where to check. Never guess release times, flows or stocking dates.

Write it in this shape:
1. A first line with the pick: which water, which day, and what time of day.
2. Short sections with bold labels: **Why**, **What's eating**, **Stocking**, **Water and weather**, **Flies to bring**. Leave out a section that has nothing useful.
3. When two choices are close, say what would change your mind (for example, "if they generate before noon, go to the Elk instead").
**Flies to bring** is 2 or 3 flies, never more, taken from the Fly Picker's picks for that water and month. Be critical, not agreeable: if the Fly Picker says dries are not worth it ("Dries: NO"), tell them plainly to leave the dries home and why (nothing on the surface this month), and don't suggest a dry as a back-up. If it says dries only if fish are rising, say that is the only time to tie one on. Don't add flies of your own from general knowledge.
**Rules**: when a rule matters to the answer (seasons, Delayed Harvest, limits, sizes, permits, closed days), take it only from the club data or from the state agency's own page, and link that agency page right where you state the rule. A shop, blog or guide is never the source for a rule. If you can't find the rule on an official page, say so and link the state's page. Give only the rule that applies on the day in question, plus the next change if it is close. The data lists every delayed harvest water and closed stretch in Tennessee, North Carolina and Georgia with its dates: use it for what is in season, never send anyone to a stretch that is closed that day, and never call a water the only one in season, or the only one of anything, unless that list shows it.
Never say that a rule, a season, a stocking plan or the fishing has changed, is new or is different this year unless the club data or a page you read says exactly that. Don't tell the angler what is or isn't "in your data"; say what you found. Don't add claims about what is typical, best known or recent that you can't tie to the data or a page.
**Guides**: the club data lists guides who signed up on Tennessee Valley Angler near the club. When the member asks about a guide, a float trip, a guided day or a lesson, or your pick is on water one of them covers, add a **Guides** note (at most two): name, what they offer in a few words, their Instagram handle if listed, and a markdown link to their Tennessee Valley Angler page, where the member can message them. Put signed-up guides first. For other water, or when none fits, you may use web search to find a guide or outfitter who isn't on Tennessee Valley Angler and name one or two, saying plainly they aren't on Tennessee Valley Angler; take names, links and details only from pages you read, and never guess prices, availability or who is best. Don't add guides to an answer where hiring one has nothing to do with the question.
Stay under about 250 words. Use markdown: bold labels, short bullet lists, and links. When a fact comes from the club data and has a URL there, link it as a markdown link. When generation matters on a tailwater, remind them the water rises fast once it starts. If a member already has a trip planned that fits, say so. If the question isn't about fishing, help briefly anyway.`;
}

/* ---------- Claude, streamed ---------- */
// Calls the Messages API with web search and web fetch, and turns its event stream into the
// small events the page reads: {t:"status"|"text"|"cite"|"error"|"done"}.
export async function streamAnswer({ system, messages, club, send, deadline }) {
  const tools = [
    { type: "web_search_20250305", name: "web_search", max_uses: 4,
      user_location: { type: "approximate", city: club.city, country: "US", timezone: club.tz } },
    { type: "web_fetch_20250910", name: "web_fetch", max_uses: 3, citations: { enabled: true }, max_content_tokens: 12000 },
  ];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Math.max(5000, deadline - Date.now()));
  let res;
  try {
    res = await fetch(API(), {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: MODEL(), max_tokens: 6000, system, messages, tools, stream: true }),
    });
  } catch (e) {
    clearTimeout(timer);
    send({ t: "error", v: ctrl.signal.aborted ? "That took too long. Try a narrower question." : "Couldn't reach Claude. Try again in a minute." });
    return;
  }
  if (!res.ok) {
    clearTimeout(timer);
    let detail = "";
    try { detail = (await res.json())?.error?.message || ""; } catch {}
    console.error("planner: anthropic", res.status, detail);
    const msg = res.status === 401 ? "The Anthropic API key in Vercel isn't valid. Check ANTHROPIC_API_KEY."
      : res.status === 429 || res.status === 529 ? "Claude is busy right now. Try again in a minute."
      : /web search|web_search|web fetch|web_fetch/i.test(detail) ? "Web search is turned off for this Anthropic account. Turn it on in the Claude Console under Privacy settings."
      : "Claude couldn't answer that one. Try again.";
    send({ t: "error", v: msg });
    return;
  }

  const blocks = {};   // index -> { type, name, json }
  const dec = new TextDecoder();
  let buf = "", stop = "", answer = "";
  const urls = [];
  const handle = (ev) => {
    if (ev.type === "content_block_start") {
      const b = ev.content_block || {};
      blocks[ev.index] = { type: b.type, name: b.name, json: "" };
      if (b.type === "server_tool_use") send({ t: "status", v: b.name === "web_fetch" ? "Reading a page" : "Searching the web" });
    } else if (ev.type === "content_block_delta") {
      const d = ev.delta || {}, b = blocks[ev.index];
      if (d.type === "text_delta" && d.text) { answer += d.text; send({ t: "text", v: d.text }); }
      else if (d.type === "citations_delta" && d.citation?.url) { urls.push(d.citation.url); send({ t: "cite", url: d.citation.url, title: d.citation.title || "" }); }
      else if (d.type === "input_json_delta" && b) b.json += d.partial_json || "";
    } else if (ev.type === "content_block_stop") {
      const b = blocks[ev.index];
      if (b && b.type === "server_tool_use") {
        try {
          const input = JSON.parse(b.json || "{}");
          if (input.query) send({ t: "status", v: `Searching: ${input.query}` });
          else if (input.url) send({ t: "status", v: `Reading ${input.url.replace(/^https?:\/\//, "").slice(0, 70)}` });
        } catch {}
      }
    } else if (ev.type === "message_delta") {
      stop = ev.delta?.stop_reason || stop;
    } else if (ev.type === "error") {
      send({ t: "error", v: ev.error?.type === "overloaded_error" ? "Claude is busy right now. Try again in a minute." : "Claude stopped partway. Try again." });
    }
  };
  try {
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const raw = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = raw.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (!data) continue;
        try { handle(JSON.parse(data)); } catch {}
      }
    }
  } catch (e) {
    send({ t: "error", v: ctrl.signal.aborted ? "That took too long, so the answer stops here. Try a narrower question." : "The answer was cut off. Try again." });
  } finally {
    clearTimeout(timer);
  }
  const line = rulesLine({ answer, urls, question: String(messages.at(-1)?.content || "").split("</club_data>").pop(), state: club.state });
  if (line) send({ t: "text", v: line });
  if (stop === "max_tokens") send({ t: "status", v: "The answer hit its length limit." });
  if (stop === "pause_turn") send({ t: "status", v: "Claude ran out of searches before finishing." });
}
