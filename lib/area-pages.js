// Pages for the parts of the Southern Appalachians people search for by name: /fishing, /fishing/cumberland-plateau and
// the rest (lib/areas.js). Every fact on them is either the site's own data, read when the page is asked for, or a rule
// with the page it came from. Shops and guides come from the directory. Nothing is written per page beyond its opening line.
import { layout, esc, dateLong, riverSlug, crumbs } from "./pages.js";
import { BRAND, orgLd, siteLd, faqLd } from "./brand.js";
import { AREAS, TOWNS, WHOLE, RULES_CHECKED, areaPath, townPath } from "./areas.js";
import { STOCKING_STATES } from "./stocking-pages.js";
import * as F from "./facts.js";

const out = (url, t) => `<a href="${esc(url)}" rel="noopener">${esc(t)}</a>`;
const short = (d) => dateLong(d).replace(/, \d{4}$/, "");
export const county = (w) => (/[/,]/.test(w.county) ? w.county.replace(/\s*[/,]\s*/g, " and ") + " counties" : w.county + " County");
export const when = (d) => (d.week_of ? "week of " : "") + short(d.date);
const statesOf = (a) => STOCKING_STATES.filter((s) => a.areas || a.counties[s.code]);
export const section = (h, body) => (body ? `<h2>${esc(h)}</h2>\n${body}\n` : "");
export const list = (rows) => (rows.length ? `<ul class="plain">${rows.map((r) => `<li>${r}</li>`).join("")}</ul>` : "");

// What the trucks are due to bring in the next two weeks, soonest first.
function soonRows(area, today, manyStates) {
  const end = F.addDays(today, 14);
  return F.stockings({ area, from: today, to: end, today, limit: 1e4 }).waters
    .flatMap((w) => (w.scheduled || []).filter((d) => d.date <= end).map((d) => ({ w, d }))).sort((a, b) => a.d.date.localeCompare(b.d.date) || a.w.water.localeCompare(b.w.water))
    .map(({ w, d }) => `<strong>${esc(when(d).replace(/^w/, "W"))}</strong>: ${esc(w.water)}, ${esc(county(w))}${manyStates ? ", " + w.state : ""} <span class="muted">(${esc(d.program)})</span>`);
}
// Every stocked water in the area with its next date, or how often. A long list goes to the state's own page instead.
function watersHtml(area, today) {
  return statesOf(area).map((s) => {
    const ws = F.stockings({ area, state: s.code, today, limit: 1e4 }).waters.sort((a, b) => a.county.localeCompare(b.county) || a.water.localeCompare(b.water));
    if (!ws.length) return "";
    const more = `<p><a href="/stocking/${s.slug}">All of ${esc(s.name)}'s stocked waters, ${s.code === "GA" ? "and how often each one is stocked" : "with every date"}</a></p>`, h = statesOf(area).length > 1 ? `<h3>${esc(s.name)}</h3>` : "";
    const passed = s.code !== "GA" && !ws.some((w) => w.scheduled || w.months_stocked);
    const say = (w) => (w.how_often ? "" : w.scheduled ? "next: " + when(w.scheduled[0]) : w.months_stocked ? "stocked in " + (w.months_stocked.length === 12 ? "every month" : w.months_stocked.join(", ")) : passed ? "" : "no more dates posted");
    const groups = new Map(); for (const w of ws) groups.set(w.county, [...(groups.get(w.county) || []), { ...w, water: w.water.replace(/ \(NEW\)$/, "") }]);
    return `${h}${passed ? `<p>Every date on the ${esc(s.D.season)} schedule has passed.${s.D.pending ? " " + esc(s.D.pending) + " yet." : ""} These are the Delayed Harvest waters.</p>` : ""}
<ul class="plain">${[...groups].map(([, l]) => `<li><strong>${esc(county(l[0]))}</strong>: ${l.map((w) => esc(w.water) + (say(w) ? ` <span class="muted">(${esc(say(w))})</span>` : "")).join("; ")}</li>`).join("")}</ul>${more}`;
  }).join("\n");
}
const place = (x) => [x.city, x.state].filter(Boolean).join(", ");
// "Unicoi Outfitters, Helen" is how a shop with two stores is told apart in the directory; the town follows it here anyway.
export const who = (kind) => (y) => { const x = { ...y, name: y.city && y.name.endsWith(", " + y.city) ? y.name.slice(0, -y.city.length - 2) : y.name }, said = ` data-listing="${esc(x.name)}" data-kind="${kind}"`; return `${x.page ? `<a href="${esc(x.page)}">${esc(x.name)}</a>` : /^https?:\/\//.test(x.website || "") ? `<a href="${esc(x.website)}" rel="nofollow noopener"${said}>${esc(x.name)}</a>` : esc(x.name)}${place(x) ? ", " + esc(place(x)) : ""}${x.phone ? ` <span class="muted">· ${/^\D*(\d\D*){10}$/.test(x.phone) ? `<a class="ph" href="tel:+1${x.phone.replace(/\D/g, "")}"${said}>${esc(x.phone)}</a>` : esc(x.phone)}</span>` : ""}${x.waters ? ` <span class="muted">· ${esc(x.waters)}</span>` : ""}`; };
const inStates = (rows, area) => rows.filter((x) => area.areas || Object.hasOwn(area.counties, x.state));

export const PAGE = ({ base, path, title, description, trail, h1, body, about, faq }) => layout({ base, path, title, description, body,
  note: `Stocking dates come from the state agencies and move with weather and water. ${BRAND} is not affiliated with them. Check flows and regulations before you go.`,
  ld: { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base), { "@type": "CollectionPage", "@id": base + path, url: base + path, name: title, headline: h1, description, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, publisher: { "@id": base + "/#org" }, breadcrumb: crumbs(base, ...trail), about: [{ "@type": "Place", name: about }, { "@type": "Thing", name: "Trout fishing" }, { "@type": "Thing", name: "Fly fishing" }] }, ...(faq ? [faqLd(faq)] : [])] } });

export function areaPage({ base, area, shops = [], guides = [], events = [], now = Date.now() }) {
  const today = F.todayAt(now), month = Number(today.slice(5, 7)), date = today, center = { lat: area.center[0], lon: area.center[1] }, near = { near: center, within: area.miles, limit: 12 };
  const many = statesOf(area).length > 1, soon = soonRows(area, today, many), total = F.stockings({ area, today, limit: 1 }).total;
  const georgia = area.counties.GA ? events.slice(0, 15) : [];
  const small = F.flyPicks({ region: "south", water_type: "small_stream", date });
  const rivers = area.rivers.map((k) => { const r = F.HOME_RIVERS.find((x) => x.key === k), p = F.flyPicks({ river: k, date }); return `<a href="/rivers/${riverSlug(k)}">${esc(r.name)}</a>: ${esc(p.picks.map((x) => `${x.fly} ${x.size}`).join(", "))}`; });
  const s = F.closest(inStates(shops, area), near), g = F.closest(inStates(guides, area), near);
  const body = `<h1>${esc(area.title)}</h1>
<p class="lede">${esc(area.lede)}</p>
<div class="launch"><a class="cta" href="/stocking">Open the stocking map</a><p>${total} stocked waters in this area.</p></div>
${section("Stocked in the next two weeks", area.counties.GA && !many ? "" : list(soon) || "<p>Nothing with a date is on the schedule here in the next two weeks.</p>")}
${section("Stockings Georgia has reported", list(georgia.map((e) => `<strong>${esc(dateLong(e.day))}</strong>: ${esc(e.water)}, ${esc(e.county)} County`)))}
${section(`What to fish in ${F.MONTHS[month - 1]}`, `${list(rivers)}${area.riverNote ? `<p>${esc(area.riverNote)}</p>` : ""}
<p><strong>Small mountain streams:</strong> ${esc(small.picks.map((x) => `${x.fly} ${x.size}`).join(", "))}. ${esc(small.dries ? small.dries.text : "")}</p>
<p class="muted">From the <a href="/picker">Fly Picker</a>, which ranks flies from hatch charts and dated reports.</p>`)}
${section("Before you go", area.rules.length ? `${list(area.rules.map(([t, src, url]) => `${esc(t)} <span class="muted">· ${out(url, src)}</span>`))}<p class="muted">Checked ${esc(dateLong(RULES_CHECKED))}. Rules change, so read the agency's page before you fish.</p>` : "")}
${section("Every stocked water", watersHtml(area, today))}
${section("Fly shops", s.length ? list(s.map(who("shops"))) + `<p><a href="/shops">All fly shops on the map</a></p>` : "")}
${section("Guides", g.length ? list(g.map(who("guides"))) + `<p><a href="/guides">All guides</a></p>` : "")}
${section("By town", list(TOWNS.filter((t) => t.area === area.slug).map((t) => `<a href="${townPath(t)}">Trout fishing near ${esc(t.name)}</a>`)))}
${section("Nearby", list([...AREAS.filter((a) => a !== area).map((a) => `<a href="${areaPath(a)}">${esc(a.title)}</a>`), `<a href="/forum">Ask on the forum</a>`]))}`;
  const description = `${area.lede} ${total} stocked waters, what to fish this month, rules and fly shops.`;
  return PAGE({ base, path: areaPath(area), title: `${area.title}: stocking, flies and rules | ${BRAND}`, description, h1: area.title, about: area.name, trail: [["Fishing by area", "/fishing"], [area.name, areaPath(area)]], body });
}

export function areasIndex({ base, now = Date.now() }) {
  const today = F.todayAt(now), month = Number(today.slice(5, 7)), soon = soonRows(WHOLE, today, true);
  const chart = F.hatchChart("freestone").filter((h) => h.months[month - 1]);
  const body = `<h1>${esc(WHOLE.title)}</h1>
<p class="lede">Trout water in Tennessee, western North Carolina and North Georgia, by area.</p>
<ul class="plain">${AREAS.map((a) => `<li><a href="${areaPath(a)}"><strong>${esc(a.title)}</strong></a><br>${esc(a.lede)} <span class="muted">${F.stockings({ area: a, today, limit: 1 }).total} stocked waters.</span></li>`).join("")}</ul>
${section(`What trout are eating in ${F.MONTHS[month - 1]}`, `${list(chart.map((h) => `${esc(h.name)}${h.months[month - 1] === "peak" ? ` <span class="muted">(peak)</span>` : ""}`))}<p class="muted">On freestone rivers in the Southern Appalachians, from the <a href="/picker">Fly Picker</a>. Tailwaters run on their own calendar, so see the river's page.</p>`)}
${section("Rivers", list(F.HOME_RIVERS.map((r) => `<a href="/rivers/${riverSlug(r.key)}">${esc(r.name)}</a>, ${r.state}`)))}
${section("Stocked in the next two weeks", soon.length ? list(soon.slice(0, 25)) + (soon.length > 25 ? `<p>And ${soon.length - 25} more on the <a href="/stocking">stocking map</a>.</p>` : "") : "<p>Nothing with a date is on the schedules in the next two weeks.</p>")}
<p>See also <a href="/shops">fly shops and guides</a>, the <a href="/forum">forum</a> and <a href="/news">fishing news and columns</a>.</p>`;
  return PAGE({ base, path: "/fishing", title: `Southern Appalachian fly fishing: TN, NC and GA by area | ${BRAND}`, description: "Trout and fly fishing in the Southern Appalachians by area: the Cumberland Plateau, Smoky Mountains, western North Carolina, East Tennessee and North Georgia.", h1: WHOLE.title, about: "Southern Appalachian Mountains", trail: [["Fishing by area", "/fishing"]], body });
}
