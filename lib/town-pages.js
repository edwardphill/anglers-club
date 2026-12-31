// "Where can I trout fish near Townsend?" is how people ask an assistant, so each town here has a page that answers it in
// plain text: /fishing/near/townsend-tn. A town is on the list only if the site has something particular to it, and every
// line comes from the site's own data on the day. An assistant that can't call /mcp can still read these.
import { esc, dateLong, riverSlug } from "./pages.js";
import { BRAND } from "./brand.js";
import { AREAS, TOWNS, RULES_CHECKED, areaPath, townPath } from "./areas.js";
import { PAGE, section, list, who, county, when } from "./area-pages.js";
import { STOCKING_STATES } from "./stocking-pages.js";
import * as F from "./facts.js";
import { seasonsFor } from "./seasons.js";
import { miles } from "./dovedata.js";

const WITHIN = 30;
const spots = new Map(TOWNS.map((t) => { const at = F.findTown(t.name); return [t, { lat: at.lat, lon: at.lon }]; }));

const flies = (p) => p.picks.map((x) => `${x.fly} ${x.size}`).join(", ");
// "Doe River (Roan Mountain State Park to Elizabethton), TN" without the name, which is already the link.
const spot = (key) => { const p = F.riverPlace(key), m = /\((.*)\), (\w\w)$/.exec(p); return m ? `${m[1]}, ${m[2]}` : p; };
const mi = (n) => (n < 1 ? "in town" : n === 1 ? "1 mile" : `${n} miles`);
const and = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l.at(-1));

export function townPage({ base, town, shops = [], guides = [], events = [], now = Date.now() }) {
  const t = { ...town, ...spots.get(town), area: AREAS.find((a) => a.slug === town.area) };
  const today = F.todayAt(now), month = F.MONTHS[Number(today.slice(5, 7)) - 1], near = { near: { lat: t.lat, lon: t.lon }, within: WITHIN };
  const all = F.stockings({ ...near, today, events, limit: 1e4 }), waters = all.waters.map((w) => ({ ...w, water: w.water.replace(/ \(NEW\)$/, "") }));
  const dated = waters.filter((w) => w.scheduled).flatMap((w) => w.scheduled.map((d) => ({ w, d }))).sort((a, b) => a.d.date.localeCompare(b.d.date) || a.w.miles - b.w.miles);
  const next = dated[0], rivers = F.riversNear(t, WITHIN).filter((r) => r.miles <= 20 || r.river.state === t.state), small = F.flyPicks({ region: "south", water_type: "small_stream", date: today });
  // Georgia's list has no map points, only counties, so it gets no mileage.
  const where = (w) => `${esc(w.water)}, ${esc(county(w))}, ${w.state}` + (w.state === "GA" ? "" : ` <span class="muted">(${mi(w.miles)})</span>`);
  const answerWhere = `${rivers.length ? `The ${and(rivers.slice(0, 3).map((r) => `${r.river.name} (${mi(r.miles)})`))} ${rivers.length === 1 ? "is" : "are"} the closest ${rivers.length === 1 ? "river" : "rivers"} we have a guide to. ` : ""}${waters.length ? `We list ${waters.length} stocked trout ${waters.length === 1 ? "water" : "waters"} within about ${WITHIN} miles of ${t.city}.` : `No water within about ${WITHIN} miles is on a state stocking list we carry.`}`;
  const pending = STOCKING_STATES.find((x) => x.code === "NC").D.pending;
  const answerWhen = [next && `The next date on a state schedule near ${t.city} is ${when(next.d).replace(/^week/, "the week")}, ${next.d.date.slice(0, 4)}: ${next.w.water} in ${county(next.w)}, ${next.w.state}.`,
    t.state === "GA" && "Georgia doesn't publish dates ahead of time. It says how often each water is stocked, and reports each stocking afterward.",
    t.state === "NC" && pending && `${pending.replace("NCWRC", "The North Carolina Wildlife Resources Commission")} yet.`].filter(Boolean).join(" ") || `No dates near ${t.city} are on the schedules right now.`;
  const flyLine = rivers.length ? rivers.slice(0, 2).map((r) => `${r.river.name}: ${flies(F.flyPicks({ river: r.river.key, date: today }))}`).join(". ") + `. Small mountain streams: ${flies(small)}.` : `Small mountain streams: ${flies(small)}.`;
  const s = F.closest(shops, { ...near, limit: 6 }), g = F.closest(guides, { ...near, limit: 8 });
  const ga = [...waters.filter((w) => w.reported).map((w) => ({ date: w.reported[0], water: w.water, county: w.county })), ...all.georgia_reported].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const listed = [...waters].sort((a, b) => a.miles - b.miles).slice(0, 15), hint = (w) => (w.scheduled ? "Next: " + when(w.scheduled[0]) : w.how_often || (w.months_stocked ? (w.months_stocked.length === 12 ? "Stocked every month" : "Stocked in " + w.months_stocked.join(", ")) : ""));
  const special = seasonsFor([...waters.map((w) => ({ name: w.water, state: w.state, county: county(w) })), ...rivers.map((r) => ({ name: r.river.name, state: r.river.state }))], today).map((x) => [x.rule, x.source, x.url]);
  const facts = rivers.slice(0, 1).flatMap((r) => F.riverFacts(r.river.key)).filter((f) => !(/^Closed to all fishing/.test(f.text) && special.some(([x]) => x.startsWith("Closed") && x.includes(rivers[0].river.name)))), h1 = `Trout fishing near ${t.name}`;
  const faq = [[`Where can you fish for trout near ${t.city}?`, answerWhere], [`When are trout stocked near ${t.city}?`, answerWhen], [`What flies work near ${t.city} in ${month}?`, flyLine]];
  const body = `<h1>${esc(h1)}</h1>
<p class="lede">Stocked water, stocking dates, flies and rules around ${esc(t.city)}.</p>
<h2>${esc(faq[0][0])}</h2>
<p>${esc(answerWhere)}</p>
${list(rivers.slice(0, 4).map((r) => `<a href="/rivers/${riverSlug(r.river.key)}">${esc(r.river.name)}</a>, ${mi(r.miles)}. <span class="muted">${esc(spot(r.river.key))}</span>`))}
${listed.length ? `<h3>Stocked waters</h3>${list(listed.map((w) => where(w) + (hint(w) ? `. ${esc(hint(w))}` : "")))}${waters.length > listed.length ? `<p>And ${waters.length - listed.length} more on the <a href="/stocking">stocking map</a>.</p>` : ""}<p class="muted">Miles are in a straight line. The road is longer.${waters.some((w) => w.state === "NC") ? " North Carolina stocks more water than this. Our list has its Delayed Harvest waters only." : ""}</p>` : ""}
<h2>${esc(faq[1][0])}</h2>
<p>${esc(answerWhen)}</p>
${dated.length > 1 ? list(dated.slice(1, 9).map(({ w, d }) => `<strong>${esc(when(d).replace(/^w/, "W"))}</strong>: ${where(w)} <span class="muted">· ${esc(d.program)}</span>`)) : ""}
${section("Stockings Georgia has reported", list(ga.map((e) => `<strong>${esc(dateLong(e.date))}</strong>: ${esc(e.water)}, ${esc(e.county)} County`)))}
${section(faq[2][0], `${list([...rivers.slice(0, 3).map((r) => `<a href="/rivers/${riverSlug(r.river.key)}">${esc(r.river.name)}</a>: ${esc(flies(F.flyPicks({ river: r.river.key, date: today })))}`), `Small mountain streams: ${esc(flies(small))}`])}<p class="muted">From the <a href="/picker">Fly Picker</a>, which ranks flies from hatch charts and dated reports.</p>`)}
${section("Before you go", list([...special, ...t.area.rules.map(([x, src, url]) => [x, src, url]), ...facts.map((f) => [f.text, f.source, f.url])].map(([x, src, url]) => `${esc(x)} <span class="muted">· <a href="${esc(url)}" rel="noopener">${esc(src)}</a></span>`)) + (special.length + t.area.rules.length ? `<p class="muted">Rules checked ${esc(dateLong(RULES_CHECKED))}. They change, so read the agency's page before you fish.</p>` : ""))}
${section("Fly shops", s.length ? list(s.map(who("shops"))) : "")}
${section("Guides", g.length ? list(g.map(who("guides"))) : "")}
${section("Nearby", list([`<a href="${areaPath(t.area)}">${esc(t.area.title)}</a>`, ...TOWNS.filter((x) => x !== town).map((x) => ({ x, m: miles(t, spots.get(x)) })).filter((o) => o.m < 70).sort((a, b) => a.m - b.m).slice(0, 4).map(({ x }) => `<a href="${townPath(x)}">Trout fishing near ${esc(x.name)}</a>`)]))}`;
  return PAGE({ base, path: townPath(t), title: `Trout fishing near ${t.name}: stocking, flies | ${BRAND}`, description: `${waters.length} stocked trout ${waters.length === 1 ? "water" : "waters"} within about ${WITHIN} miles of ${t.city}${rivers.length ? `, near the ${and(rivers.slice(0, 2).map((r) => r.river.name))}` : ""}. Next stocking dates, flies for ${month}, rules and fly shops.`, h1, about: t.name, faq,
    trail: [["Fishing by area", "/fishing"], [t.area.name, areaPath(t.area)], [t.name, townPath(t)]], body });
}
