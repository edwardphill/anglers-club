// Stocking dates to take with you: a calendar a phone or computer subscribes to (/calendar/<key>.ics), and a small box
// other websites can show (/embed/stocking/<key>), with the two pages that set them up (/stocking/calendar, /stocking/box).
// A key names one water, a county, one of the site's areas, or everything within 30 miles of a town. Everything comes from
// data/stocking-*.json, plus the Georgia reports lib/gastock.js has saved; Georgia posts no dates ahead, so it has no calendar.
import { layout, esc, dateLong } from "./pages.js";
import { AREAS, areaNamed, inArea } from "./areas.js";
import { BRAND, orgLd, siteLd } from "./brand.js";
import { STOCKING_STATES } from "./stocking-pages.js";
import { miles } from "./dovedata.js";
import { findTown, addDays, stateOf } from "./facts.js";

export const NEAR_MILES = 30;
const slug = (s) => String(s).toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const split = (c) => c.split(/\s*[/,]\s*/), dated = (code) => code !== "GA";
const countyLabel = (c) => (/[/,]/.test(c) ? split(c).join(" and ") + " counties" : c + " County");
const lastDay = (e) => (e[1] === "week" ? addDays(e[0], 5) : e[0]);
const gaCounties = STOCKING_STATES.find((s) => s.code === "GA").D.counties;

const WATERS = STOCKING_STATES.flatMap((s) => s.D.waters.map((w, i) => ({ s, w, i, key: slug(`${s.code}-${w.name}-${w.county}`), text: slug(w.name).replace(/-/g, " ").replace(/\bs /g, "south ").replace(/\bn /g, "north "),
  at: w.lat != null ? [[w.lat, w.lon]] : split(w.county).map((c) => gaCounties[c]).filter(Boolean) })));
const BY_KEY = new Map(WATERS.map((x) => [x.key, x]));
const COUNTIES = new Map();
for (const x of WATERS) for (const c of split(x.w.county)) {
  const key = slug(`${x.s.code}-${c}-county`);
  if (!COUNTIES.has(key)) COUNTIES.set(key, { key, kind: "county", label: `${c} County, ${x.s.code}`, county: c, state: x.s.code, waters: [] });
  COUNTIES.get(key).waters.push(x);
}
export const waterKeys = () => [...BY_KEY.keys()];

const nearTown = (t) => ({ key: `near-${slug(t.name)}`, kind: "near", label: `within ${NEAR_MILES} miles of ${t.name}`, town: t, waters: WATERS.filter((x) => x.at.some(([lat, lon]) => miles(t, { lat, lon }) <= NEAR_MILES)) });
const ofArea = (a) => ({ key: a.slug, kind: "area", label: a.name, area: a, waters: WATERS.filter((x) => inArea(a, x.s.code, x.w)) });
const ofWater = (x) => ({ key: x.key, kind: "water", label: `${x.w.name}, ${countyLabel(x.w.county)}, ${x.s.code}`, waters: [x] });
// What a key stands for, or null.
export function pickOf(key) {
  const k = String(key || "").toLowerCase();
  if (BY_KEY.has(k)) return ofWater(BY_KEY.get(k));
  if (COUNTIES.has(k)) return COUNTIES.get(k);
  const a = AREAS.find((x) => x.slug === k);
  if (a) return ofArea(a);
  const m = /^near-([a-z0-9-]+)-(tn|nc|ga)$/.exec(k), t = m && findTown(`${m[1].replace(/-/g, " ")}, ${m[2]}`);
  return t ? nearTown(t) : null;
}
// What someone may have meant by "Tellico", "Monroe County", "Townsend, TN" or "the Smokies".
export function search(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!t) return [];
  const m = /^(.*?)[,\s]+(tennessee|tenn\.?|north carolina|georgia|tn|nc|ga)\.?$/i.exec(t), state = m ? stateOf(m[2]) : "", name = m ? m[1].replace(/,$/, "") : t;
  const county = slug(name.replace(/\s+(county|co\.?)$/i, "")), want = slug(name).replace(/-/g, " ").replace(/\bs /g, "south ").replace(/\bn /g, "north ");
  const area = areaNamed(t), town = /\s(county|co\.?)$/i.test(name) ? null : findTown(t);
  return [...(area && area.slug ? [ofArea(area)] : []),
    ...[...COUNTIES.values()].filter((c) => slug(c.county) === county && (!state || c.state === state)),
    ...(town ? [town, ...town.also.map(findTown)].map(nearTown).filter((p) => p.waters.length) : []),
    ...(want.length > 2 ? WATERS.filter((x) => x.text.includes(want) && (!state || x.s.code === state)).slice(0, 20).map(ofWater) : [])];
}
// The scheduled dates from `from` on, soonest first. e is [date, "day" or "week", program].
export const datesOf = (pick, from = "") => pick.waters.filter((x) => dated(x.s.code)).flatMap((x) => x.w.ev.filter((e) => lastDay(e) >= from).map((e) => ({ x, e }))).sort((a, b) => a.e[0].localeCompare(b.e[0]) || a.x.w.name.localeCompare(b.x.w.name));
export const hasCalendar = (pick) => pick.waters.some((x) => dated(x.s.code) && x.w.ev.length);
export const calendarPath = (key) => `/calendar/${key}.ics`;
// Georgia stockings the state has reported in the last three weeks, newest first.
export function reportedFor(pick, events, today) {
  const from = addDays(today, -21), ga = new Set(pick.waters.filter((x) => x.s.code === "GA").map((x) => x.i));
  const inside = (e) => (e.w != null ? ga.has(e.w) : pick.kind === "county" ? pick.state === "GA" && split(e.county).includes(pick.county) : pick.kind === "area" ? inArea(pick.area, "GA", { county: e.county, name: e.water })
    : pick.kind === "near" && split(e.county).some((c) => gaCounties[c] && miles(pick.town, { lat: gaCounties[c][0], lon: gaCounties[c][1] }) <= NEAR_MILES));
  return events.filter((e) => e.day >= from && e.day <= today && inside(e)).sort((a, b) => b.day.localeCompare(a.day));
}

/* ---------- the calendar file ---------- */
// RFC 5545: commas, semicolons and backslashes are escaped, and a line is folded at 75 bytes without splitting a letter.
const ics = (s) => String(s).replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
function fold(line) {
  const out = []; let cur = "", n = 0;
  for (const ch of line) { const b = Buffer.byteLength(ch); if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; } cur += ch; n += b; }
  return [...out, cur].join("\r\n ");
}
const plain = (d) => d.replace(/-/g, "");
export function calendarFile({ base, pick }) {
  const name = pick.kind === "water" ? `Trout stocking: ${pick.waters[0].w.name}` : `Trout stocking: ${pick.label}`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${BRAND}//Trout stocking//EN`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${ics(name)}`, `NAME:${ics(name)}`, `X-WR-CALDESC:${ics(`Scheduled trout stockings from ${BRAND}, ${base}/stocking`)}`,
    `URL:${base}/stocking/calendar?pick=${pick.key}`, "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D"];
  for (const { x: { s, w, key }, e } of datesOf(pick)) {
    const week = e[1] === "week", where = `${countyLabel(w.county)}, ${s.code}`;
    lines.push("BEGIN:VEVENT", `UID:${key}-${plain(e[0])}-${slug(e[2])}@tvangler.com`, `DTSTAMP:${plain(s.D.compiled)}T120000Z`,
      // An all-day event ends on the day after its last one.
      `DTSTART;VALUE=DATE:${plain(e[0])}`, `DTEND;VALUE=DATE:${plain(addDays(lastDay(e), 1))}`,
      `SUMMARY:${ics(`Trout stocking${week ? " this week" : ""}: ${w.name}`)}`, `LOCATION:${ics(`${w.name}, ${where}`)}`,
      `DESCRIPTION:${ics(`${e[2]}. ${week ? "The state gives a week, not a day: the truck comes within five days of Sunday. " : ""}Weather and water levels move stockings, so check with the state before you drive.\n\nEvery date: ${base}/stocking/${s.slug}\nSource: ${s.D.agencyLong || "Tennessee Wildlife Resources Agency"}`)}`,
      `URL:${base}/stocking/${s.slug}`, ...(w.lat != null ? [`GEO:${w.lat};${w.lon}`] : []), "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  return [...lines, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}

/* ---------- shared bits of the pages ---------- */
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const short = (d) => `${MON[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}`;
const when = (e) => (e[1] === "week" ? "Week of " : "") + short(e[0]);
const todayAt = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const title1 = (p) => (p.kind === "near" ? `Within ${NEAR_MILES} miles of ${p.town.name}` : p.label);
const states = (p) => [...new Set(p.waters.map((x) => x.s))];
// Some waters are stocked in set months, with no days given.
const monthsOf = (p) => (p.kind === "water" ? [...new Set((p.waters[0].w.months || []).flatMap((m) => m[1]))].sort((a, b) => a - b) : []);
// Why a pick has nothing coming, said for the states it covers.
const nothing = (p) => (monthsOf(p).length ? `${monthsOf(p).length === 12 ? "Stocked every month" : `Stocked in ${monthsOf(p).map((m) => MON[m - 1]).join(", ")}`}. The state gives no exact days.` : states(p).every((s) => s.code === "GA") ? "Georgia doesn't post its dates ahead of time." : states(p).some((s) => s.code === "NC") ? "No dates are posted right now. North Carolina hasn't posted its spring dates yet." : "No dates are posted right now.");
const FORM_CSS = `.pick{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.pick input{flex:1 1 240px;font:inherit;padding:11px 12px;border:1px solid #B9C7BF;border-radius:8px;background:#fff;color:var(--ink);min-height:46px}.pick button{margin:0;border:0;cursor:pointer;min-height:46px;font-size:1rem}.pick label{flex:1 0 100%;font-weight:500}
.picked{border:1px solid var(--hair);background:var(--paper);border-radius:10px;padding:4px 18px 16px;margin:18px 0}.picked h2{margin:16px 0 6px}.row{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.row .cta{margin:0}.picked button.cta{border:0;cursor:pointer}.picked button.ghost{border:1px solid #CAD6CF}.copy{width:100%;font:.86rem/1.5 ui-monospace,Menlo,Consolas,monospace;padding:10px 12px;border:1px solid #B9C7BF;border-radius:8px;background:var(--ground);color:var(--ink);resize:vertical}.picked iframe{display:block;margin:12px 0}`;
const form = (path, q) => `<form class="pick" action="${path}" method="get"><label for="for">A town, county, area or water</label><input id="for" name="for" value="${esc(q)}" placeholder="Townsend, TN" maxlength="80" autocomplete="off" required><button class="cta">Find it</button></form>`;
const choices = (path, list, q, ok) => `<ul class="plain">${list.map((p) => `<li>${ok(p) ? `<a href="${path}?${q ? `for=${encodeURIComponent(q)}&amp;` : ""}pick=${p.key}">${esc(title1(p))}</a>` : esc(title1(p))}${p.kind === "water" ? "" : ` <span class="muted">${p.waters.length} ${p.waters.length === 1 ? "water" : "waters"}</span>`}${ok(p) ? "" : ` <span class="muted">${monthsOf(p).length ? esc(nothing(p)) : "(no dates to add)"}</span>`}</li>`).join("")}</ul>`;
// What Analytics hears about a pick. A water, county or area is named; a town isn't, since someone typed it and it may be home.
export const said = (p) => ({ kind: p.kind, ...(p.kind === "water" ? { water: p.waters[0].w.name, county: p.waters[0].w.county, state: p.waters[0].s.code } : p.kind === "county" ? { county: p.county, state: p.state } : p.kind === "area" ? { choice: p.area.name } : { state: p.town.state }) });
const bucket = (n) => (n > 5 ? "6+" : n > 1 ? "2-5" : String(n));
function script(tool, q, found, pick) {
  const top = found.length && found.length <= 3 && found[0].kind !== "near" ? found[0].label : "";
  const search = q ? { tool, results: bucket(found.length), ...(top ? { match: top } : {}) } : null;
  return `<script>(function(){var say=function(n,p){if(window.flyTrack)flyTrack(n,p)},pick=${JSON.stringify(pick ? said(pick) : {}).replace(/</g, "\\u003c")},seek=${JSON.stringify(search).replace(/</g, "\\u003c")};
if(seek)say("site_search",seek);
document.addEventListener("click",function(e){var b=e.target.closest("[data-copy]"),a=e.target.closest("[data-cal]");if(a)say("calendar_add",Object.assign({method:a.dataset.cal},pick));if(!b)return;
var t=document.getElementById(b.dataset.copy),done=function(){b.textContent="Copied";if(b.dataset.copy==="code")say("box_copy",pick);else say("calendar_add",Object.assign({method:"address"},pick))};t.select();
var old=function(){if(document.execCommand("copy"))done()};if(navigator.clipboard)navigator.clipboard.writeText(t.value).then(done,old);else old()})})()</script>`;
}
// The picked thing: the one asked for by key, or the only thing the words could mean.
function read(query, ok) {
  const q = String(query.for || "").replace(/\s+/g, " ").trim().slice(0, 80), found = search(q), key = pickOf(query.pick);
  return { q, found, pick: key && ok(key) ? key : !query.pick && found.length === 1 && ok(found[0]) ? found[0] : null };
}
const page = ({ base, path, title, description, h1, body, foot }) => layout({ base, path, title: `${title} | ${BRAND}`, description, body: `<h1>${esc(h1)}</h1>\n${body}`, head: `<style>${FORM_CSS}</style>`, foot,
  note: `Stocking dates come from the state wildlife agencies. ${BRAND} is not affiliated with them.`,
  ld: { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base), { "@type": "WebPage", "@id": base + path, url: base + path, name: title, description, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" },
    breadcrumb: { "@type": "BreadcrumbList", itemListElement: [["Trout stocking", base + "/stocking"], [h1, base + path]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) } }] } });

/* ---------- /stocking/calendar ---------- */
// Google's and Outlook's own "add this calendar" screens. The buttons go through our address (?to=google), so Analytics,
// which records the full address of links that leave the site, doesn't record which town someone picked.
export function addTo(base, pick, to) {
  const url = base + calendarPath(pick.key);
  return { google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(url.replace(/^https?:/, "webcal:"))}`, outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent("Trout stocking")}` }[to] || "";
}
export function calendarPage({ base, query = {}, now = Date.now() }) {
  const path = "/stocking/calendar", today = todayAt(now), { q, found, pick } = read(query, hasCalendar);
  let panel = "";
  if (pick) {
    const url = base + calendarPath(pick.key), cal = url.replace(/^https?:/, "webcal:"), next = datesOf(pick, today);
    panel = `<section class="picked"><h2>${esc(title1(pick))}</h2>
<div class="row"><a class="cta" data-cal="apple" href="${esc(cal)}">Add to iPhone or Mac</a><a class="cta ghost" data-cal="google" href="${calendarPath(pick.key)}?to=google" rel="nofollow">Add to Google Calendar</a><a class="cta ghost" data-cal="outlook" href="${calendarPath(pick.key)}?to=outlook" rel="nofollow">Add to Outlook</a></div>
<p class="muted">On Android, open this page on a computer and add it to Google Calendar there. It then shows on your phone.</p>
<p><label for="address">Any other calendar can subscribe to this address:</label></p><textarea class="copy" id="address" rows="2" readonly>${esc(url)}</textarea><button type="button" class="cta ghost" data-copy="address">Copy the address</button>
<h3>${next.length ? "Next dates" : "No dates yet"}</h3>
${next.length ? `<ul class="plain">${next.slice(0, 6).map(({ x, e }) => `<li><strong>${esc(when(e))}</strong>: ${esc(x.w.name)} <span class="muted">(${esc(e[2])})</span></li>`).join("")}</ul>${next.length > 6 ? `<p class="muted">And ${next.length - 6} more.</p>` : ""}` : `<p>${esc(nothing(pick))} Add the calendar now and they'll show up once we have them.</p>`}</section>`;
  }
  const body = `<p class="lede">Pick a town, county or water, and its trout stocking dates show up in the calendar you already use. It's free, and there's no account.</p>
${form(path, q)}
${panel}
${q && !(found.length === 1 && pick) ? (found.length ? `<h2>${pick ? "Other matches" : "Which one?"}</h2>${choices(path, found.filter((p) => !pick || p.key !== pick.key), q, hasCalendar)}` : `<p>Nothing here matches "${esc(q)}". Try the nearest town or the county.</p>`) : ""}
<h2>By area</h2>${choices(path, AREAS.map(ofArea).filter(hasCalendar), "", hasCalendar)}
<h2>Good to know</h2>
<ul class="plain"><li>Tennessee's dates run through ${esc(dateLong(datesOf({ waters: WATERS.filter((x) => x.s.code === "TN") }).pop().e[0]))}. Some are a week, not a day, so those fill the week on your calendar.</li>
<li>North Carolina's are for Delayed Harvest waters only.</li><li>Georgia doesn't post dates ahead of time. Its <a href="/stocking/georgia">reported stockings are here</a>.</li>
<li>When we update a date here, your calendar picks it up the next time it checks. Google can take a day or more.</li><li>Weather and water levels move stockings, so check with the state before you drive.</li></ul>
<p>Run a shop, club or cabin? <a href="/stocking/box">Put these dates on your website</a>.</p>`;
  return page({ base, path, title: "Trout stocking calendar for your phone", h1: "Stocking dates in your calendar", description: "Add Tennessee and North Carolina trout stocking dates to your iPhone, Google or Outlook calendar. Pick a town, county or stream. Free, no account.", body, foot: script("stocking_calendar", q, found, pick) });
}

/* ---------- /stocking/box ---------- */
const boxTitle = (p) => (p.kind === "near" ? `Trout stocking near ${p.town.name}` : `Trout stocking: ${p.kind === "water" ? p.waters[0].w.name : p.label}`);
const BOX_H = 400;
export function boxPage({ base, query = {} }) {
  const path = "/stocking/box", any = () => true, { q, found, pick } = read(query, any);
  let panel = "";
  if (pick) {
    const src = `/embed/stocking/${pick.key}`, frame = (from) => `<iframe src="${from}${src}" title="${esc(boxTitle(pick))}" width="100%" height="${BOX_H}" style="max-width:480px;border:1px solid #DCE4DF;border-radius:10px" loading="lazy"></iframe>`;
    panel = `<section class="picked"><h2>${esc(title1(pick))}</h2>${frame("")}
<p><label for="code">Paste this into your website where you want the box:</label></p><textarea class="copy" id="code" rows="6" readonly>${esc(`${frame(base)}\n<p>Stocking dates from <a href="${base}/stocking">${BRAND}</a></p>`)}</textarea><button type="button" class="cta" data-copy="code">Copy the code</button></section>`;
  }
  const body = `<p class="lede">A free box for your site that shows the next trout stockings near you. It updates by itself.</p>
${form(path, q)}
${panel}
${q && !(found.length === 1 && pick) ? (found.length ? `<h2>${pick ? "Other matches" : "Which one?"}</h2>${choices(path, found.filter((p) => !pick || p.key !== pick.key), q, any)}` : `<p>Nothing here matches "${esc(q)}". Try the nearest town or the county.</p>`) : ""}
<h2>By area</h2>${choices(path, AREAS.map(ofArea), "", any)}
<h2>How to add it</h2>
<ul class="plain"><li><strong>WordPress:</strong> add a Custom HTML block and paste the code.</li><li><strong>Squarespace:</strong> add a Code block or an Embed block and paste it.</li><li><strong>Wix:</strong> choose Embed Code, then Embed HTML, and paste it.</li><li>If someone else runs your site, send them the code.</li></ul>
<p>It costs nothing and sets no cookies. Please keep the line under it that says where the dates come from.</p>`;
  return page({ base, path, title: "Free trout stocking box for your website", h1: "Stocking dates on your website", description: "A free box for fly shops, clubs, cabins and campgrounds that shows the next trout stockings nearby in Tennessee, North Carolina and Georgia. Copy and paste.", body, foot: script("stocking_box", q, found, pick) });
}

/* ---------- /embed/stocking/<key>: what the box shows ---------- */
// No scripts, cookies or outside files: it runs on someone else's page.
export function boxView({ base, pick, events = [], now = Date.now() }) {
  const today = todayAt(now), next = datesOf(pick, today), done = reportedFor(pick, events, today), rows = next.slice(0, done.length ? 3 : 5), many = pick.kind !== "water";
  const only = states(pick).length === 1 ? states(pick)[0] : null, all = only ? `/stocking/${only.slug}` : "/stocking", go = (p) => `${base}${p}${p.includes("?") ? "&amp;" : "?"}utm_source=stocking-box&amp;utm_medium=embed&amp;utm_content=${pick.kind}`;
  const li = (d, name, extra) => `<li><b>${esc(d)}</b><span>${many ? esc(name) + (extra ? `<i>${esc(extra)}</i>` : "") : esc(extra)}</span></li>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(boxTitle(pick))}</title><base target="_blank">
<style>*{box-sizing:border-box}html,body{height:100%}body{margin:0;display:flex;flex-direction:column;background:#fff;color:#0C1A14;font:15px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}h1{margin:0;padding:12px 16px;background:#1D5C63;color:#fff;font-size:1.05rem;line-height:1.3}main{flex:1;overflow:auto;padding:2px 16px}h2{font-size:.82rem;font-weight:600;color:#55655C;margin:12px 0 0}ul{list-style:none;margin:0;padding:0}li{display:grid;grid-template-columns:7.2em 1fr;gap:10px;padding:8px 0;border-bottom:1px solid #DCE4DF}li:last-child{border:0}b{font-weight:600}i{display:block;font-style:normal;color:#55655C;font-size:.86rem}footer{padding:10px 16px;border-top:1px solid #DCE4DF;font-size:.86rem;color:#55655C}a{color:#0F6B4F}</style></head>
<body><h1>${esc(boxTitle(pick))}</h1><main>
${rows.length ? `${done.length ? "<h2>Coming up</h2>" : ""}<ul>${rows.map(({ x, e }) => li(when(e), x.w.name, many ? countyLabel(x.w.county) : e[2])).join("")}</ul>` : ""}
${done.length ? `<h2>Reported by Georgia</h2><ul>${done.slice(0, rows.length ? 2 : 5).map((e) => li(short(e.day), e.water, countyLabel(e.county))).join("")}</ul>` : ""}
${rows.length || done.length ? "" : `<p>${esc(nothing(pick))}${only && only.code === "GA" ? " Nothing here is in its reports from the last three weeks." : ""}</p>`}
</main><footer><a href="${go(all)}">Every date</a>${hasCalendar(pick) ? ` &middot; <a href="${go(`/stocking/calendar?pick=${pick.key}`)}">Add to your calendar</a>` : ""}<br>Weather can move a stocking. From <a href="${go("/")}">${BRAND}</a></footer></body></html>`;
}
