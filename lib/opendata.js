// The site's own data as files anyone can open, a news feed, and the page that explains the MCP server. Served by
// api/page.js at /data/..., /feed.xml, /mcp and /.well-known/... Nothing here is linked from the menus: these are for
// search engines, AI assistants, spreadsheets and feed readers.
import { layout, esc, dateLong, riverSlug } from "./pages.js";
import { BRAND, HOME_DESC, CONTACT, orgLd, siteLd } from "./brand.js";
import { STOCKING_STATES } from "./stocking-pages.js";
import { TOOL_LIST, mcpUrl, serverCard, mcpManifest } from "./mcp.js";
import { NEWS } from "./news.js";
import { coming, eventLabel, eventsOut, EVENTS, EVENTS_CHECKED } from "./events.js";
import { threadPath } from "./forumkeys.js";
import { HUNT, BIRDS, birdPath, facts, today } from "./hunting.js";
import * as F from "./facts.js";
import { FACTS as CHALLENGE } from "./challenge.js";

const CREDIT = `Please credit ${BRAND} with a link to the page, and the state agency named as the source.`;

/* ---------- /data ---------- */
export function stockingJson({ base, events, now }) {
  const today = F.todayAt(now), all = F.stockings({ today, events, limit: 1e6 });
  return JSON.stringify({ name: "Trout stocking in Tennessee, North Carolina and Georgia", from: BRAND, page: base + "/stocking", credit: CREDIT, as_of: today, sources: F.STOCKING_SOURCES,
    waters: STOCKING_STATES.flatMap((s) => s.D.waters.map((w, i) => ({ state: s.code, county: w.county, water: w.name, ...(w.lat != null ? { lat: w.lat, lon: w.lon } : {}), ...(w.species && w.species.length ? { species: w.species } : {}),
      ...(s.code === "GA" ? { how_often: all.waters.find((x) => x.state === "GA" && x.water === w.name && x.county === w.county).how_often, reported: events.filter((e) => e.w === i).map((e) => e.day) }
        : { stockings: w.ev.map(([date, kind, program]) => ({ date, exact: kind !== "week", program })), ...(w.months && w.months.length ? { months: w.months.map(([program, months]) => ({ program, months })) } : {}) }) }))),
    georgia_reported_under_other_names: events.filter((e) => e.w == null).map((e) => ({ date: e.day, water: e.water, county: e.county })) }, null, 1);
}
// One row per dated stocking. Georgia's are the ones it has reported; the other two states' are scheduled.
export function stockingCsv({ events }) {
  const cell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = STOCKING_STATES.filter((s) => s.code !== "GA").flatMap((s) => s.D.waters.flatMap((w) => w.ev.map(([date, kind, program]) => [date, kind === "week" ? "week of" : "day", s.code, w.county, w.name, program, "scheduled", w.lat, w.lon])));
  rows.push(...events.map((e) => [e.day, "day", "GA", e.county, e.water, e.dh ? "Delayed Harvest" : "", "reported", "", ""]));
  rows.sort((a, b) => a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]) || a[4].localeCompare(b[4]));
  return [["date", "date_kind", "state", "county", "water", "program", "status", "lat", "lon"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
export function hatchJson({ base }) {
  return JSON.stringify({ name: "Hatches by month on Southern Appalachian trout rivers", from: BRAND, page: base + "/rivers", credit: `Please credit ${BRAND} with a link to the page, and the source named with each note.`,
    rivers: F.HOME_RIVERS.map((r) => ({ river: r.name, state: r.state, where: F.riverPlace(r.key), lat: r.lat, lon: r.lon, page: `${base}/rivers/${riverSlug(r.key)}`, hatches: F.hatchesFor(r.key) })) }, null, 1);
}
export function huntingJson({ base, now }) {
  return JSON.stringify({ name: "Tennessee bird hunting seasons", from: BRAND, page: base + "/hunting", credit: CREDIT, season_year: HUNT.season, checked_on: HUNT.checked, note: "Dates and limits change. Check with the Tennessee Wildlife Resources Agency before hunting.",
    birds: BIRDS.map((b) => ({ ...facts(b, today(now)), page: base + birdPath(b) })) }, null, 1);
}

export function eventsJson({ base, now }) {
  return JSON.stringify({ name: "Fly fishing festivals and film nights in Tennessee, North Carolina and North Georgia", from: BRAND, page: base + "/news#festivals", credit: `Please credit ${BRAND} with a link to the page.`, checked_on: EVENTS_CHECKED, note: "Dates come from each event's own site and can change. Check with the event before you go.", events: eventsOut(coming(now)) }, null, 1);
}

/* ---------- /feed.xml ---------- */
const x = (s) => esc(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
export function feed({ base, reports = [], threads = [], events = [], now }) {
  const day = (d) => d + "T12:00:00Z", weeks = new Map();
  for (const e of events) weeks.set(e.day, [...(weeks.get(e.day) || []), e]);
  const rows = [
    ...NEWS.columns.map(([title, url, d]) => ({ id: url, url, title, at: day(d), by: "Edward Hill", text: "Edward Hill's column in the Chattanooga Times Free Press." })),
    { id: base + CHALLENGE.page + "#" + CHALLENGE.starts, url: base + CHALLENGE.page, title: `${CHALLENGE.name} is open`, at: day(CHALLENGE.starts), by: BRAND, text: CHALLENGE.how },   // shows from its first day
    ...reports.map((r) => ({ id: `${base}/shops/${r.shop.slug}#r-${r.id}`, url: `${base}/shops/${r.shop.slug}#r-${r.id}`, title: `${r.riverName}: ${r.title}`, at: day(r.reportedOn), by: r.shop.name, text: r.summary })),
    ...[...weeks].slice(0, 15).map(([d, l]) => ({ id: `${base}/stocking/georgia#${d}`, url: `${base}/stocking/georgia`, title: `Georgia trout stockings reported for ${dateLong(d)}`, at: day(d), by: BRAND, text: l.map((e) => `${e.water}, ${e.county} County`).join("; ") + "." })),
    // A new entry each time the dates are updated for a new season.
    ...BIRDS.map((b) => ({ id: `${base}${birdPath(b)}#${HUNT.season.replace("\u2013", "-")}`, url: base + birdPath(b), title: b.title, at: day(HUNT.posted), by: BRAND, text: b.description })),
    ...EVENTS.map((e) => ({ id: `${base}/news#${encodeURIComponent(eventLabel(e))}`, url: e.url, title: `${e.kind === "film" ? "Film night" : "Festival"}: ${e.name}, ${e.town}`, at: day(e.listed), by: BRAND, text: `${e.from === e.to ? dateLong(e.from) : `${dateLong(e.from)} to ${dateLong(e.to)}`}, ${e.place}. ${e.hours}`.replace(/\.?$/, ".") })),
    ...threads.map((t) => ({ id: base + threadPath(t), url: base + threadPath(t), title: "Forum: " + t.title, at: new Date(Number(t.lastAt)).toISOString(), by: "Forum", text: "A thread on the forum." })),
  ].filter((r) => Date.parse(r.at) <= now + 86400e3).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50);
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>${BRAND}</title><subtitle>${x(HOME_DESC)}</subtitle><id>${x(base)}/</id><link href="${x(base)}/"/><link rel="self" type="application/atom+xml" href="${x(base)}/feed.xml"/><updated>${rows.length ? rows[0].at : new Date(now).toISOString()}</updated><author><name>${BRAND}</name></author>
${rows.map((r) => `<entry><title>${x(r.title)}</title><id>${x(r.id)}</id><link href="${x(r.url)}"/><updated>${r.at}</updated><author><name>${x(r.by)}</name></author><summary>${x(r.text)}</summary></entry>`).join("\n")}
</feed>
`;
}

/* ---------- /.well-known ---------- */
export function wellKnown(file, base) {
  const url = mcpUrl(base);
  if (file === "server-card") return serverCard(base);
  if (file === "mcp") return mcpManifest(base);
  // RFC 9727: where a site's APIs are and where they are explained.
  if (file === "api-catalog") return { linkset: [{ anchor: url, "service-doc": [{ href: url, type: "text/html" }], "service-desc": [{ href: base + "/.well-known/mcp/server-card.json", type: "application/json" }] }, { anchor: base + "/data/trout-stocking.json", "service-doc": [{ href: base + "/stocking", type: "text/html" }] }] };
  return null;
}

/* ---------- the page at /mcp ---------- */
export function mcpPage({ base }) {
  const url = mcpUrl(base), title = `Fishing MCP server for Claude and ChatGPT | ${BRAND}`;
  const description = "A free MCP server for trout and fly fishing in Tennessee, western North Carolina and North Georgia: stocking dates, flies by river, shops, guides and more.";
  const ask = ["Where can I trout fish near Crossville on Saturday?", "What should I tie on for the South Holston in April?", "Which streams near Bryson City get stocked this month?", "Is there a fly shop between Knoxville and Townsend?"];
  const body = `<h1>Use our tools in your AI assistant</h1>
<p class="lede">Claude, ChatGPT and other assistants can look things up here: stocking dates, flies, rivers, shops, guides, the forum and news. It's free and there is nothing to sign in to.</p>
<h2>How to add it</h2>
<ol class="plain"><li>In your assistant's settings, find connectors. Some call them apps or MCP servers.</li><li>Add a custom one with this address: <strong>${esc(url)}</strong></li><li>Ask it a fishing question.</li></ol>
<h2>Things to ask</h2>
<ul class="plain">${ask.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
<h2>What it can look up</h2>
<ul class="plain">${TOOL_LIST.map((t) => `<li><strong>${esc(t.title)}</strong> <span class="muted">(${t.name})</span><br>${esc(t.description)}</li>`).join("")}</ul>
<p>It can only read, and only what is already public on this site. Club calendars are private, so they aren't in it.</p>
<h2>The data as files</h2>
<ul class="plain"><li><a href="/data/trout-stocking.csv">Trout stocking dates</a> as a spreadsheet file, or <a href="/data/trout-stocking.json">as JSON</a></li><li><a href="/data/river-hatches.json">Hatches by river and month</a></li><li><a href="/data/hunting-seasons.json">Tennessee bird hunting seasons</a></li><li><a href="/data/fishing-events.json">Fly fishing festivals and film nights</a></li><li><a href="/feed.xml">Feed</a> of new shop reports, Georgia stockings, festivals, columns and forum threads</li></ul>
<p>${esc(CREDIT)} Questions go to <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>`;
  const ld = { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base),
    { "@type": "WebPage", "@id": url, url, name: title, description, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, mainEntity: { "@id": url + "#api" } },
    { "@type": "WebAPI", "@id": url + "#api", name: `${BRAND} MCP server`, description, url, documentation: url, provider: { "@id": base + "/#org" }, isAccessibleForFree: true }] };
  return layout({ base, path: "/mcp", title, description, ld, body, note: "Stocking dates come from the state agencies and can change. Check flows and regulations before you go." });
}
