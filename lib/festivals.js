// The festivals page (/festivals): fly fishing festivals and shows first, film nights under them, soonest first. The list
// is `festivals` and `films` in data/news.json (lib/events.js reads it), and each one comes off the day after it ends.
// public/festivals.js filters it by size and by distance, on the visitor's own device (public/zips/ says where a ZIP code is). Without it the whole list shows.
import { layout, esc, dateLong } from "./pages.js";
import { coming, eventLabel, eventsLd, EVENTS_CHECKED } from "./events.js";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dates = ({ from, to }) => {
  const [m, d] = [MON[from.slice(5, 7) - 1], +from.slice(8)], end = to === from ? "" : "\u2013" + (to.slice(0, 7) === from.slice(0, 7) ? "" : MON[to.slice(5, 7) - 1] + " ") + +to.slice(8);
  return `<time datetime="${from}"><span>${m}</span> ${d}${end}</time>`;
};
// The whole row is the link. Analytics sends the event's name, town and first day, since a film night leads with its town.
const row = (x, head, under) => `<li><a href="${esc(x.url)}" rel="noopener" data-fest="${esc(eventLabel(x))}" data-kind="${x.kind}" data-size="${x.size}"${x.at ? ` data-at="${x.at}"` : ""}>${dates(x)}<span class="fe-t"><b>${esc(head)}</b><span>${esc(under)}</span><span>${esc(x.hours)}</span><span class="fe-mi" hidden></span></span></a></li>`;
const SHOW = [["", "All"], ["show", "Big shows"], ["town", "Town festivals"], ["film", "Film nights"]];
const filters = `<div class="ff"><div class="ff-k" role="group" aria-label="Kind of event">${SHOW.map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${!k}">${t}</button>`).join("")}</div>
<div class="ff-d"><button type="button" id="ff-me" aria-pressed="false">Near me</button><input id="ff-zip" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="5" placeholder="ZIP code" aria-label="Your ZIP code, to list the closest first"><select id="ff-mi" aria-label="How far" hidden><option value="">Any distance</option>${[50, 100, 150, 200].map((n) => `<option value="${n}">Within ${n} mi</option>`).join("")}</select></div>
<p class="muted" id="ff-say" role="status"></p></div><noscript><style>.ff{display:none}</style></noscript>`;
const list = (l) => `<ul class="fe">${l.join("")}</ul>`;

export function festivalsPage({ base, now = Date.now() }) {
  const fests = coming(now, "festival"), films = coming(now, "film"), url = base + "/festivals";
  const title = "Fly fishing festivals in TN, NC and North Georgia | TVAngler", description = "Fly fishing festivals, shows and film nights in Tennessee, North Carolina and North Georgia, with dates, hours, towns and links to each event.";
  const body = `<h1>Fly Fishing Festivals</h1>
<p class="lede">Festivals, shows and film nights in Tennessee, North Carolina and North Georgia.</p>
${coming(now).length > 1 ? filters : ""}
<section>${fests.length ? list(fests.map((x) => row(x, x.name, `${x.town}, ${x.place}`))) : `<p>No festivals have dates posted right now.</p>`}</section>
${films.length ? `<section><h2>Film nights</h2>${list(films.map((x) => row(x, x.town, `${x.name}, ${x.place}`)))}</section>` : ""}
<p class="muted">Dates checked ${dateLong(EVENTS_CHECKED)}. Check with the event before you drive. Know of one that isn't here? <a href="/fly-board">Post it on the Fly Board</a>.</p>
<p class="muted">Some ZIP code locations come from <a href="https://www.geonames.org/" rel="noopener">GeoNames</a>.</p>`;
  const css = `<style>.fe{list-style:none;margin:16px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:12px}.fe li{display:flex}
.fe a{display:flex;gap:14px;align-items:center;width:100%;padding:12px;background:var(--paper);border:1px solid var(--hair);border-radius:12px;color:var(--ink);text-decoration:none;line-height:1.4}.fe a:hover{border-color:#8DA096}.fe a:hover b{text-decoration:underline;text-underline-offset:3px}.fe a:focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}
.fe time{flex:none;width:70px;height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0F3D2E;color:#fff;border-radius:8px;font:700 1.12rem/1.2 var(--sans);white-space:nowrap}.fe time span{font-size:.85rem;font-weight:500;color:#EBC07A}
.fe-t b,.fe-t span{display:block}.fe-t b{font-weight:600}.fe-t span{color:var(--muted);font-size:.92rem}main>.muted{margin-top:22px}main>.muted+.muted{margin-top:8px}.fe-t .fe-mi{color:var(--green);font-weight:500}.fe [hidden],.fe li[hidden],.ff [hidden]{display:none}
.ff{margin:16px 0 0}.ff-k,.ff-d{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}.ff button,.ff select,.ff input{font:500 .92rem/1 var(--sans);color:var(--ink);background:var(--paper);border:1px solid #B9C7BF;border-radius:8px;min-height:44px;padding:0 13px;cursor:pointer}.ff select,.ff input{font-size:1rem}.ff input{width:7.2em;cursor:text}.ff [aria-pressed=true],.ff .on{background:var(--green-wash);border-color:var(--green);color:var(--deep)}.ff :focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}.ff p{margin:0;min-height:1.6em}@media(max-width:420px){.ff-k{gap:5px}.ff-k button{padding:0 7px;font-size:.88rem}.ff-d button{padding:0 10px}.ff-d input{width:6.2em}.ff-d select{padding:0 6px}}</style><script src="/festivals.js" defer></script>`;
  return layout({ base, path: "/festivals", title, description, body, head: css,
    ld: { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url, inLanguage: "en-US", ...(coming(now).length ? { mainEntity: eventsLd(coming(now)) } : {}) },
    note: "Each event runs its own show. Tennessee Valley Angler isn't affiliated with them." });
}
