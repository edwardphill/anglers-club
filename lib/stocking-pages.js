// Trout stocking as readable pages: /stocking/tennessee, /stocking/north-carolina and /stocking/georgia. The map at /stocking
// is an app and needs JavaScript; these carry the same dates in plain text, by county, for search engines, AI answers and
// anyone printing a list. Everything comes from data/stocking-*.json, plus the Georgia reports lib/gastock.js has saved.
import { createRequire } from "node:module";
import { layout, esc, dateLong } from "./pages.js";
import { AREAS } from "./areas.js";
import { BRAND, orgLd, siteLd } from "./brand.js";

const require = createRequire(import.meta.url);
const TN = require("../data/stocking-tn.json"), NC = require("../data/stocking-nc.json"), GA = require("../data/stocking-ga.json");

export const STOCKING_STATES = [
  { slug: "tennessee", code: "TN", name: "Tennessee", tz: "America/Chicago", D: TN, text: "the state's dated stocking schedule, county by county" },
  { slug: "north-carolina", code: "NC", name: "North Carolina", tz: "America/New_York", D: NC, text: "Delayed Harvest stocking dates by county" },
  { slug: "georgia", code: "GA", name: "Georgia", tz: "America/New_York", D: GA, text: "how often each water is stocked, and the stockings the state has reported" },
];
export const stockingState = (slug) => STOCKING_STATES.find((s) => s.slug === String(slug || "").toLowerCase()) || null;
export const stockingPath = (code) => { const s = STOCKING_STATES.find((x) => x.code === code); return s ? "/stocking/" + s.slug : ""; };

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (d, year) => { const [y, m, day] = d.split("-").map(Number); return `${MON[m - 1]} ${day}${year ? ", " + y : ""}`; };
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const today = (tz, now) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
// A "week" date is a Sunday, and the truck comes within five days of it.
const lastDay = (e) => (e[1] === "week" ? addDays(e[0], 5) : e[0]);
const when = (e, year) => (e[1] === "week" ? "week of " : "") + short(e[0], year);
const out = (url, text) => `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>`;
const byCounty = (waters) => {
  const m = new Map();
  for (const w of waters) m.set(w.county, [...(m.get(w.county) || []), w]);
  return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([c, ws]) => [c, ws.sort((a, b) => a.name.localeCompare(b.name))]);
};
// "Franklin/Moore" is two counties; "Forsyth, Gwinnett" too.
const countyName = (c) => (/[/,]/.test(c) ? c.replace(/\s*[/,]\s*/g, " and ") + " counties" : c + " County");
const anchor = (c) => c.toLowerCase().replace(/[^a-z]+/g, "-");
const countyNav = (rows) => `<p class="meta">Counties: ${rows.map(([c]) => `<a href="#${anchor(c)}">${esc(c)}</a>`).join(", ")}</p>`;
const others = (s) => `<h2>Other states</h2><ul class="plain">${STOCKING_STATES.filter((x) => x !== s).map((x) => `<li><a href="/stocking/${x.slug}">${x.name} trout stocking</a>: ${esc(x.text)}</li>`).join("")}</ul>
<h2>By area</h2><ul class="plain">${AREAS.filter((a) => a.counties[s.code]).map((a) => `<li><a href="/fishing/${a.slug}">${esc(a.title)}</a></li>`).join("")}</ul>`;

// The years a schedule covers, from its own dates ("2026-10-01/2027-06-30"), or the year in its name.
const span = (D) => { const d = D.waters.flatMap((w) => (w.ev || []).map((e) => e[0])).sort(); return d.length ? `${d[0]}/${d[d.length - 1]}` : (/\d{4}/.exec(D.season) || [""])[0]; };

// The years a schedule covers, from its own dates ("2026-10-01/2027-06-30"), or the year in its name.
const span = (D) => { const d = D.waters.flatMap((w) => (w.ev || []).map((e) => e[0])).sort(); return d.length ? `${d[0]}/${d[d.length - 1]}` : (/\d{4}/.exec(D.season) || [""])[0]; };

function datedLines(w, t0) {
  const lines = [], types = [...new Set(w.ev.map((e) => e[2]))];
  const year = (e) => e[0].slice(0, 4) !== t0.slice(0, 4);
  for (const t of types) {
    const ev = w.ev.filter((e) => e[2] === t), next = ev.filter((e) => lastDay(e) >= t0), done = ev.filter((e) => lastDay(e) < t0);
    if (next.length) lines.push(`${esc(t)}: ${next.map((e) => esc(when(e, year(e)))).join("; ")}.`);
    if (done.length) lines.push(`<span class="muted">${esc(t)}, already passed: ${done.map((e) => esc(when(e, year(e)))).join("; ")}.</span>`);
  }
  for (const [t, ms] of w.months || []) lines.push(`${esc(t)}: ${ms.length === 12 ? "every month" : "stocked in " + ms.map((m) => MON[m - 1]).join(", ")}. No exact dates are given.`);
  return lines;
}

function datedBody(s, t0) {
  const D = s.D, rows = byCounty(D.waters), soonEnd = addDays(t0, 14);
  const soon = D.waters.flatMap((w) => w.ev.filter((e) => lastDay(e) >= t0 && e[0] <= soonEnd).map((e) => ({ w, e }))).sort((a, b) => a.e[0].localeCompare(b.e[0]) || a.w.name.localeCompare(b.w.name));
  const coming = D.waters.some((w) => w.ev.some((e) => lastDay(e) >= t0));
  const weekly = D.waters.some((w) => w.ev.some((e) => e[1] === "week"));
  return `<h2>Coming up in the next two weeks</h2>
${soon.length ? `<ul class="plain">${soon.map(({ w, e }) => `<li><strong>${esc(when(e, true).replace(/^w/, "W"))}</strong>: ${esc(w.name)}, ${esc(countyName(w.county))} <span class="muted">(${esc(e[2])})</span></li>`).join("")}</ul>`
    : `<p>${coming ? "Nothing with a date is on the schedule in the next two weeks." : `Every date on the ${esc(D.season)} schedule has passed.${D.pending ? " " + esc(D.pending) + " yet." : ""}`}</p>`}
<h2>Every water, by county</h2>
${weekly ? `<p>A "week of" date is a Sunday. The truck comes within five days after it.</p>` : ""}
${countyNav(rows)}
${rows.map(([c, ws]) => `<h3 id="${anchor(c)}">${esc(countyName(c))}</h3><ul class="plain">${ws.map((w) => `<li><strong>${esc(w.name)}</strong>${w.species.length ? ` <span class="muted">(${esc(w.species.join(", ").toLowerCase())})</span>` : ""}<br>${datedLines(w, t0).join("<br>") || "No date is posted."}</li>`).join("")}</ul>`).join("\n")}`;
}

function georgiaBody(events) {
  const rows = byCounty(GA.waters), groups = new Map(GA.groups.map((g) => [g.id, g]));
  const often = (w) => { const g = groups.get(w.group); return w.mark && g.marks[w.mark] ? g.marks[w.mark].text : g.text; };
  const recent = events.slice(0, 60);
  return `<h2>Stockings the state has reported</h2>
${recent.length ? `<ul class="plain">${recent.map((e) => `<li><strong>${esc(short(e.day, true))}</strong>: ${esc(e.water)}, ${esc(countyName(e.county))}</li>`).join("")}</ul><p class="muted">Dates and names are as the state printed them.</p>`
    : `<p>We haven't saved a weekly report yet. The state posts the latest one ${out(GA.weekly, "here (PDF)")}.</p>`}
<h2>How often each water is stocked, by county</h2>
<p>${esc(GA.winter)}</p>
${countyNav(rows)}
${rows.map(([c, ws]) => `<h3 id="${anchor(c)}">${esc(countyName(c))}</h3><ul class="plain">${ws.map((w) => `<li><strong>${esc(w.name)}</strong>: ${esc(often(w))}</li>`).join("")}</ul>`).join("\n")}`;
}

export function stockingPage({ base, state: s, events = [], now = Date.now() }) {
  const D = s.D, path = "/stocking/" + s.slug, url = base + path, t0 = today(s.tz, now), n = D.waters.length;
  const copy = {
    TN: { h1: `Tennessee trout stocking schedule, ${TN.season}`, description: `Trout stocking dates for ${n} Tennessee waters in the ${TN.season} season, by county: streams, tailwaters, ponds and Delayed Harvest, from TWRA's schedule.`,
      lede: `Dates for ${n} stocked trout waters in Tennessee, by county, from the Tennessee Wildlife Resources Agency (TWRA).` },
    NC: { h1: `North Carolina Delayed Harvest stocking dates, ${NC.season}`, description: `Delayed Harvest trout stocking dates for ${n} western North Carolina waters, ${NC.season}, by county, from the state's schedule.`,
      lede: `${NC.season[0].toUpperCase() + NC.season.slice(1)} stocking dates for ${n} Delayed Harvest trout waters in North Carolina, by county, from the ${NC.agencyLong}. Hatchery Supported waters are not on this list; the state posts those ${out(NC.daily, "day by day")}.` },
    GA: { h1: `Georgia trout stocking, ${GA.season}`, description: `How often Georgia stocks ${n} trout waters in ${GA.season}, by county, with the stockings listed in the state's weekly report.`,
      lede: `Georgia doesn't publish stocking dates ahead of time. It says how often each water is stocked, and posts a report after the trucks have been.` },
  }[s.code];
  const title = `${copy.h1} | ${BRAND}`;
  const body = `<h1>${esc(copy.h1)}</h1>
<p class="lede">${copy.lede}</p>
<div class="launch"><a class="cta" href="/stocking">Open the stocking map</a><p>Every stocked water in Tennessee, North Carolina and Georgia on a map.</p></div>
<p class="meta">Source: ${out(D.source, D.agencyLong || "Tennessee Wildlife Resources Agency")}. We copied it on ${esc(dateLong(D.compiled))}. Weather and water levels move stockings, so check with the state before you drive.</p>
${s.code === "GA" ? georgiaBody(events) : datedBody(s, t0)}
${others(s)}`;
  const crumb = { "@type": "BreadcrumbList", itemListElement: [["Trout stocking", base + "/stocking"], [s.name, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) };
  const data = { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base),
    // The same dates as a file, described the way Google's dataset search reads it.
    { "@type": "Dataset", "@id": url + "#data", name: copy.h1, description: `${copy.description} Free to download as CSV or JSON, with Tennessee, North Carolina and Georgia in one file.`, url, isAccessibleForFree: true, creator: { "@id": base + "/#org" }, isBasedOn: D.source, dateModified: D.compiled, keywords: ["trout stocking", `${s.name} trout stocking`, "trout fishing", "fly fishing"],
      spatialCoverage: { "@type": "Place", name: s.name }, ...(D.season ? { temporalCoverage: span(D) } : {}), variableMeasured: ["stocking date", "water", "county", "program"],
      distribution: [["text/csv", "csv"], ["application/json", "json"]].map(([encodingFormat, x]) => ({ "@type": "DataDownload", encodingFormat, contentUrl: `${base}/data/trout-stocking.${x}` })) },
    { "@type": "WebPage", "@id": url, url, name: title, description: copy.description, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, dateModified: D.compiled, isBasedOn: D.source, breadcrumb: crumb,
      about: { "@type": "Thing", name: `Trout stocking in ${s.name}` }, spatialCoverage: { "@type": "State", name: s.name } }] };
  return layout({ base, path, title, description: copy.description, ld: data, body, head: `<link rel="alternate" type="application/json" href="/data/trout-stocking.json"><link rel="alternate" type="text/csv" href="/data/trout-stocking.csv">`, note: `Stocking information comes from ${D.agencyLong || "the Tennessee Wildlife Resources Agency"}. ${BRAND} is not affiliated with it.` });
}
