// River Watch: a local, newspaper-ready page (/river-watch/chattanooga) built from the same data files as the rest of the
// site, so a stocking update shows up in both places. Each edition is an entry in data/river-watch.json: its counties,
// its partner's name and links, and which modules are on. `draft: true` keeps it out of search engines.
// Modules not built yet: column, photos (needs approval per photo) and catches (totals by river, never a location).
import { createRequire } from "node:module";
import { esc, layout } from "./pages.js";

const require = createRequire(import.meta.url);
const EDITIONS = require("../data/river-watch.json");
const TN = require("../data/stocking-tn.json");
const DAMS = require("../data/generation.json");

export const edition = (slug) => (Object.hasOwn(EDITIONS, slug) ? { slug, ...EDITIONS[slug] } : null);

const MON = ["Jan.", "Feb.", "March", "April", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const short = (d) => { const [, m, day] = d.split("-").map(Number); return `${MON[m - 1]} ${day}`; };
const full = (d) => `${short(d)}, ${d.slice(0, 4)}`;
const plus = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const localDay = (now, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));

// A "week" date is the Sunday; TWRA stocks within the five days after it, so it stays listed until then.
const lastDay = ([d, kind]) => (kind === "week" ? plus(d, 5) : d);

export function upcoming(ed, today) {
  const end = plus(today, ed.days), rows = [];
  for (const w of TN.waters) {
    if (!w.county.split("/").some((c) => ed.counties.includes(c))) continue;
    for (const ev of w.ev) if (lastDay(ev) >= today && ev[0] <= end) rows.push({ date: ev[0], week: ev[1] === "week", type: ev[2], water: w.name, county: w.county, species: w.species, lat: w.lat, lon: w.lon });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.water.localeCompare(b.water));
}

// Dated stockings still to come, by county, statewide. Waters TWRA lists by month only have no dates to count.
export function countyRanking(today) {
  const by = new Map();
  for (const w of TN.waters) {
    const n = w.ev.filter((ev) => lastDay(ev) >= today).length;
    if (!n) continue;
    const c = by.get(w.county) || { county: w.county, dates: 0, waters: 0 };
    c.dates += n; c.waters++; by.set(w.county, c);
  }
  const rows = [...by.values()].sort((a, b) => b.dates - a.dates || a.county.localeCompare(b.county));
  rows.forEach((r) => { r.rank = 1 + rows.findIndex((x) => x.dates === r.dates); });
  return rows;
}

const HEAD = `<style>
.rw-bar{border-bottom:3px solid var(--deep)}
.rw-draft{background:#FFF6DD;border:1px solid #E8D49A;border-radius:8px;padding:10px 14px;font-size:.92rem}
.rw-t{width:100%;border-collapse:collapse;margin:12px 0}.rw-t th{text-align:left;font:500 .78rem/1.4 var(--sans);color:var(--muted);border-bottom:1px solid var(--hair);padding:6px 10px 6px 0}
.rw-t td{border-bottom:1px solid var(--hair);padding:9px 10px 9px 0;vertical-align:top}.rw-t .n{text-align:right;font-variant-numeric:tabular-nums}.rw-t td:first-child{white-space:nowrap}
.rw-t tr.here td{background:var(--green-wash);font-weight:600}
label.rw-f{display:block;color:var(--muted);font-size:.92rem;margin-top:10px}select{font:inherit;color:inherit;padding:8px 10px;border:1px solid var(--hair);border-radius:8px;background:var(--paper);margin-left:6px}
</style>`;

const SCRIPT = `<script>
(function () {
  var s = document.getElementById("rw-county"); if (!s) return;
  s.addEventListener("change", function () {
    var n = 0;
    document.querySelectorAll("[data-county]").forEach(function (r) { r.hidden = !!s.value && r.getAttribute("data-county") !== s.value; if (!r.hidden) n++; });
    document.getElementById("rw-count").textContent = n + (n === 1 ? " stocking" : " stockings");
    flyTrack("stocking_filter", { county: s.value || "all" });
  });
})();
</script>`;

function stocking(ed, today) {
  const rows = upcoming(ed, today), counties = [...new Set(rows.map((r) => r.county))].sort();
  return `<h2>Next trout stockings</h2>
${rows.length ? `<label class="rw-f">County <select id="rw-county"><option value="">All</option>${counties.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>
<p class="muted" role="status"><span id="rw-count">${rows.length} ${rows.length === 1 ? "stocking" : "stockings"}</span> scheduled in the next ${ed.days} days</p>
<table class="rw-t"><thead><tr><th>Scheduled</th><th>Water</th><th>County</th></tr></thead><tbody>
${rows.map((r) => `<tr data-county="${esc(r.county)}"><td><time datetime="${r.date}">${r.week ? "Week of " : ""}${short(r.date)}</time></td><td><a href="https://www.google.com/maps/search/?api=1&amp;query=${r.lat},${r.lon}" rel="noopener" data-ev="stocking_map" data-ev-label="${esc(r.water)}">${esc(r.water)}</a><br><span class="muted">${esc(r.species.join(", "))}</span></td><td>${esc(r.county)}</td></tr>`).join("\n")}
</tbody></table>` : `<p>No dated stockings in the next ${ed.days} days.</p>`}
<p class="muted">Scheduled, not confirmed: weather and water conditions can move a date. "Week of" dates are Sundays, with fish due within five days. Source: <a href="${esc(TN.source)}" rel="noopener">${esc(TN.agency)}</a>, as compiled ${full(TN.compiled)}.</p>`;
}

function dams(ed) {
  const list = DAMS.filter((d) => ed.dams.includes(d.water));
  if (!list.length) return "";
  return `<h2>Before you wade</h2>${list.map((d) => `<div class="rep"><h3>${esc(d.water)}, below ${esc(d.dam)}</h3><p>${esc(d.note)}</p><p><a href="${esc(d.url)}" rel="noopener" data-ev="dam_schedule" data-ev-label="${esc(d.water)}">Check the release schedule</a></p></div>`).join("")}`;
}

function counties(ed, today) {
  const all = countyRanking(today), top = all.slice(0, 5), mine = all.filter((r) => ed.counties.includes(r.county) && !top.includes(r));
  const row = (r) => `<tr${ed.counties.includes(r.county) ? ' class="here"' : ""}><td class="n">${r.rank}</td><td>${esc(r.county)}</td><td class="n">${r.dates}</td><td class="n">${r.waters}</td></tr>`;
  return `<h2>Where the trout are going</h2>
<p>Tennessee counties by dated stockings still on the schedule. ${esc(ed.area)}-area counties are highlighted.</p>
<table class="rw-t"><thead><tr><th class="n">Rank</th><th>County</th><th class="n">Dates</th><th class="n">Waters</th></tr></thead><tbody>${[...top, ...mine].map(row).join("")}</tbody></table>
<p class="muted">Counts dates, not fish. Tailwaters and reservoirs that ${esc(TN.agency)} lists by month are left out, which understates counties such as Polk.</p>`;
}

export function riverWatchPage({ base, ed, now = Date.now() }) {
  const today = localDay(now, ed.timezone), p = ed.partner, on = ed.modules;
  const title = `${ed.name}: ${ed.area} trout stocking and river conditions`;
  const description = `Scheduled trout stockings, dam release links and county rankings for the ${ed.area} area, from public records.`;
  const path = "/river-watch/" + ed.slug;
  return layout({
    base, path, title, description, noindex: ed.draft, head: HEAD, foot: SCRIPT,
    ld: { "@context": "https://schema.org", "@type": "WebPage", name: title, url: base + path, description },
    header: `<header class="site rw-bar"><a href="${path}">${esc(ed.name)}</a><nav>${p.name && p.url ? `<a href="${esc(p.url)}" data-ev="partner_click">${esc(p.name)}</a>` : ""}<a href="/">Powered by TVAngler.com</a></nav></header>`,
    footer: `<footer>Public-record data, compiled by TVAngler.com. Not affiliated with TWRA or the Tennessee Valley Authority. Check flows and regulations before you go.<nav aria-label="More"><a href="/stocking">Full stocking map</a> <a href="/picker">Fly Picker</a> <a href="/plan">Trip planner</a> <a href="/privacy">Privacy</a></nav></footer>`,
    body: `${ed.draft ? `<p class="rw-draft">Draft for review. Not published.</p>` : ""}
<h1>What's happening on ${esc(ed.area)}'s rivers</h1><p class="lede">Updated for ${full(today)}.</p>
${on.stocking ? stocking(ed, today) : ""}${on.dams ? dams(ed) : ""}${on.counties ? counties(ed, today) : ""}
${on.column && ed.column.url ? `<h2>From the column</h2><p><a href="${esc(ed.column.url)}" data-ev="column_click">${esc(ed.column.title)}</a></p>` : ""}
${p.name && p.subscribe ? `<p><a class="cta" href="${esc(p.subscribe)}" data-ev="subscribe_click">Subscribe to ${esc(p.name)}</a></p>` : ""}`,
  });
}
