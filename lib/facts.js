// Questions about the site's own data, answered as plain objects: what is stocked near a place, what to fish on a river,
// which shops are close. The MCP server (lib/mcp.js), the open data files (lib/opendata.js) and the area pages all ask here,
// so a date can't read one way to an AI assistant and another way on a page. Nothing in this file calls a language model.
import { createRequire } from "node:module";
import FP from "./fp-engine.cjs";
import { RIVERS } from "./shops.js";
import { riverBase } from "./rivers.js";
import { town } from "./listings.js";
import { miles } from "./dovedata.js";
import { inArea } from "./areas.js";
import { STOCKING_STATES } from "./stocking-pages.js";

const require = createRequire(import.meta.url);
const DATA = require("../data/flypicker.json"), GEN = require("../data/generation.json");
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NAMES = { tennessee: "TN", tenn: "TN", tn: "TN", "north carolina": "NC", nc: "NC", georgia: "GA", ga: "GA" };
export const stateOf = (s) => NAMES[String(s || "").toLowerCase().replace(/[^a-z ]/g, "").trim()] || "";
export const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
export const todayAt = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

// "Crossville, TN", "Bryson City North Carolina" or just "Townsend" -> where it is. A name in more than one state is taken
// as the first of TN, NC, GA and the others are named in `also`, so the caller can say which one it used.
export function findTown(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim(), m = /^(.*?)[,\s]+(tennessee|tenn\.?|north carolina|georgia|tn|nc|ga)\.?$/i.exec(t);
  const city = m ? m[1].replace(/,$/, "") : t, states = m ? [stateOf(m[2])] : ["TN", "NC", "GA"];
  const hits = states.map((s) => [s, city && town(city, s)]).filter(([, at]) => at);
  if (!hits.length) return null;
  const [state, at] = hits[0], nice = city.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
  return { name: `${nice}, ${state}`, state, lat: at[0], lon: at[1], also: hits.slice(1).map(([s]) => `${nice}, ${s}`) };
}

/* ---------- stocking ---------- */
const lastDay = (e) => (e[1] === "week" ? addDays(e[0], 5) : e[0]);
const gaD = STOCKING_STATES.find((s) => s.code === "GA").D;
const gaOften = (w) => { const g = gaD.groups.find((x) => x.id === w.group); return w.mark && g.marks[w.mark] ? g.marks[w.mark].text : g.text; };
const cleanName = (s) => s.toLowerCase().replace(/\bs\.? /g, "south ").replace(/\bn\.? /g, "north ").replace(/\br\.?$/, "river").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

// Every stocked water in the three states, in one shape.
const ALL = STOCKING_STATES.flatMap((s) => s.D.waters.map((w, i) => {
  const at = w.lat != null ? [[w.lat, w.lon]] : w.county.split(", ").map((c) => gaD.counties[c]);
  return { s, w, i, at, key: cleanName(w.name) };
}));
// events: the Georgia stockings the state has reported (lib/gastock.js readEvents().events). Without them Georgia has only how often.
export function stockings({ near = null, within = 50, area = null, state = "", county = "", water = "", from = "", to = "", today = todayAt(), events = [], limit = 25 } = {}) {
  const ranged = !!(from || to), a = from || "0000-01-01", b = to || "9999-12-31", want = cleanName(water).replace(/^the /, ""), cty = county.toLowerCase().replace(/ (county|co\.?)$/, "").trim();
  const rows = [];
  for (const { s, w, i, at, key } of ALL) {
    if (state && s.code !== state) continue;
    if (area && !inArea(area, s.code, w)) continue;
    if (cty && !w.county.toLowerCase().split(/\s*[/,]\s*/).includes(cty)) continue;
    if (want && !key.includes(want) && !key.includes(want.replace(/ (river|creek|lake)$/, " ").trim() + " ")) continue;
    const mi = near ? Math.min(...at.map(([lat, lon]) => miles(near, { lat, lon }))) : null;
    if (mi !== null && mi > within) continue;
    const row = { water: w.name, county: w.county, state: s.code, ...(mi !== null ? { miles: Math.round(mi) } : {}), ...(w.types ? { programs: w.types } : {}), ...(w.species && w.species.length ? { species: w.species } : {}) };
    let sort = "9999";
    if (s.code === "GA") {
      const seen = events.filter((e) => e.w === i && e.day >= a && e.day <= b);
      if (ranged && !seen.length) continue;
      row.how_often = gaOften(w);
      if (seen.length) row.reported = seen.slice(0, 8).map((e) => e.day);
    } else {
      const ev = w.ev.filter((e) => lastDay(e) >= a && e[0] <= b), next = ev.filter((e) => lastDay(e) >= today), past = ev.filter((e) => lastDay(e) < today);
      const months = [...new Set((w.months || []).flatMap((m) => m[1]))].sort((x, y) => x - y);
      const inMonths = months.filter((m) => { if (!ranged) return true; for (let d = a, n = 0; d <= b && n < 400; d = addDays(d, 1), n++) if (Number(d.slice(5, 7)) === m) return true; return false; });
      if (ranged && !ev.length && !(from && to && inMonths.length)) continue;
      const say = (e) => ({ date: e[0], ...(e[1] === "week" ? { week_of: true } : {}), program: e[2] });
      if (next.length) { row.scheduled = next.slice(0, 8).map(say); sort = next[0][0]; if (next.length > 8) row.more_dates = next.length - 8; }
      if (past.length) row.already_passed = past.slice(-3).map(say);
      if (months.length) row.months_stocked = months.map((m) => MONTHS[m - 1]);
    }
    row.page = `/stocking/${s.slug}`;
    rows.push({ row, mi: mi ?? 0, sort });
  }
  rows.sort((x, y) => (ranged || !near ? x.sort.localeCompare(y.sort) || x.mi - y.mi : x.mi - y.mi || x.sort.localeCompare(y.sort)) || x.row.water.localeCompare(y.row.water));
  // Stockings Georgia reported under a name that isn't on its own list (Delayed Harvest sections, mostly).
  const extra = !state || state === "GA" ? events.filter((e) => e.w == null && e.day >= a && e.day <= b && (!cty || e.county.toLowerCase().split("/").includes(cty)) && (!want || cleanName(e.water).includes(want))
    && (!area || inArea(area, "GA", { county: e.county, name: e.water })) && (!near || e.county.split("/").some((c) => gaD.counties[c] && miles(near, { lat: gaD.counties[c][0], lon: gaD.counties[c][1] }) <= within))) : [];
  return { total: rows.length, waters: rows.slice(0, limit).map((r) => r.row), georgia_reported: extra.slice(0, 20).map((e) => ({ date: e.day, water: e.water, county: e.county })) };
}
export const STOCKING_SOURCES = STOCKING_STATES.map((s) => ({ state: s.code, agency: s.D.agencyLong || "Tennessee Wildlife Resources Agency", source: s.D.source, copied_on: s.D.compiled, covers: s.D.season,
  note: { TN: "Scheduled dates. A week_of date is a Sunday and the truck comes within five days.", NC: `Delayed Harvest waters only. ${s.D.pending || ""}`.trim() + ".", GA: "How often each water is stocked. The state does not publish dates ahead of time; 'reported' dates come from its weekly report." }[s.code] }));

/* ---------- rivers ---------- */
export const HOME_RIVERS = Object.values(RIVERS).filter((r) => r.state !== "ME").sort((a, b) => a.name.localeCompare(b.name));
export function findRiver(text) {
  const t = riverBase(String(text || "").replace(/_/g, " ").replace(/\b(tn|nc|ga|tennessee|georgia|north carolina|tailwater)\b/gi, " ")), so = t.replace(/^soho$/, "south-holston");
  return HOME_RIVERS.find((r) => riverBase(r.name) === so) || null;
}
const WATERS = { caney_fork: /Caney Fork/, elk: /Elk River/, clinch: /Clinch River/, holston: /Cherokee TW/, south_holston: /^S\. Holston TW/, watauga: /^Wilbur Tailwater/, doe: /^Doe River$/, hiwassee: /Apalachia TW/, tellico: /^Tellico River$/, little_river: /^Little River$/, toccoa: /^(Toccoa River|Blue Ridge Tailwaters)$/ };
export function riverStocking(key, today, events = []) {
  const r = RIVERS[key], re = WATERS[key];
  return re ? stockings({ state: r.state, today, events, limit: 500 }).waters.filter((w) => re.test(w.water)) : [];
}
export const damFor = (name) => { const g = GEN.find((x) => new RegExp(x.match, "i").test(name)); return g ? { dam: g.dam, schedule: g.url, note: g.note } : null; };
export function hatchesFor(key, month) {
  return (DATA.rivers[key].hatch_notes || []).filter((n) => !month || n.months.includes(month)).map((n) => ({ ...(month ? {} : { months: n.months.map((m) => MONTHS[m - 1]) }), text: n.text, source: n.source, url: n.url }));
}
export const riverFacts = (key) => (DATA.rivers[key].facts || []).map((f) => ({ text: f.text, source: f.source, url: f.url }));
export const riverPlace = (key) => DATA.rivers[key].place;
export const riversNear = (at, within) => HOME_RIVERS.map((r) => ({ river: r, miles: Math.round(miles(at, r)) })).filter((x) => x.miles <= within).sort((a, b) => a.miles - b.miles);

// The Fly Picker's answer: the two or three flies it would tie on, whether dries are worth it, and where that came from.
export const WATER_TYPES = Object.fromEntries(Object.entries(DATA.water_types).map(([k, v]) => [k, v.name]));
export function flyPicks(req) {
  const full = FP.recommend(req), a = FP.advise(req, full);
  return { month: a.month, water: full.conditions.water_type, water_temp_f: full.conditions.water_temp_f, water_temp_is: full.conditions.temp_source === "angler" ? "what you gave" : "typical for the month",
    dries: a.dries || null,
    picks: a.picks.map((p) => ({ fly: p.name, size: p.sizes, type: p.family, why: p.why, ...(p.sources ? { reports: (p.sources.items || []).slice(0, 2).map((s) => ({ site: s.site, place: s.place, date: s.date, url: s.url })) } : {}) })),
    sources: (a.src || []).map((s) => ({ site: s.site, url: s.url })) };
}
export const hatchChart = (water = "freestone") => FP.hatchChart("south", water);

/* ---------- shops and guides ---------- */
// rows: lib/listings.js merged("shop"|"guide"); pages: the ones with their own page here, already in the same shape.
export function closest(rows, { near = null, within = 60, state = "", limit = 10 }) {
  return rows.filter((x) => !state || x.state === state).map((x) => ({ x, mi: near && x.lat != null && x.lon != null ? miles(near, x) : null }))
    .filter((r) => !near || (r.mi !== null && r.mi <= within)).sort((a, b) => (a.mi ?? 0) - (b.mi ?? 0) || a.x.name.localeCompare(b.x.name)).slice(0, limit)
    .map(({ x, mi }) => ({ name: x.name, city: x.city, state: x.state, ...(mi !== null ? { miles: Math.round(mi) } : {}), ...(x.address ? { address: x.address } : {}), ...(x.phone ? { phone: x.phone } : {}), ...(x.website ? { website: x.website } : {}), ...(x.note ? { about: x.note } : {}), ...(x.waters ? { waters: x.waters } : {}), ...(x.page ? { page: x.page } : {}) }));
}
