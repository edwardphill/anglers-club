// The festivals page (/festivals): fly fishing festivals and shows first, film nights under them, soonest first. The list
// is `festivals` and `films` in data/news.json (lib/events.js reads it), and each one comes off the day after it ends.
import { layout, esc, dateLong } from "./pages.js";
import { coming, eventLabel, eventsLd, EVENTS_CHECKED } from "./events.js";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dates = ({ from, to }) => {
  const [m, d] = [MON[from.slice(5, 7) - 1], +from.slice(8)], end = to === from ? "" : "\u2013" + (to.slice(0, 7) === from.slice(0, 7) ? "" : MON[to.slice(5, 7) - 1] + " ") + +to.slice(8);
  return `<time datetime="${from}"><span>${m}</span> ${d}${end}</time>`;
};
// The whole row is the link. Analytics sends the event's name, town and first day, since a film night leads with its town.
const row = (x, head, under) => `<li><a href="${esc(x.url)}" rel="noopener" data-fest="${esc(eventLabel(x))}" data-kind="${x.kind}">${dates(x)}<span class="fe-t"><b>${esc(head)}</b><span>${esc(under)}</span><span>${esc(x.hours)}</span></span></a></li>`;
const list = (l) => `<ul class="fe">${l.join("")}</ul>`;

export function festivalsPage({ base, now = Date.now() }) {
  const fests = coming(now, "festival"), films = coming(now, "film"), url = base + "/festivals";
  const title = "Fly fishing festivals in TN, NC and North Georgia | TVAngler", description = "Fly fishing festivals, shows and film nights in Tennessee, North Carolina and North Georgia, with dates, hours, towns and links to each event.";
  const body = `<h1>Fly Fishing Festivals</h1>
<p class="lede">Festivals, shows and film nights in Tennessee, North Carolina and North Georgia.</p>
${fests.length ? list(fests.map((x) => row(x, x.name, `${x.town}, ${x.place}`))) : `<p>No festivals have dates posted right now.</p>`}
${films.length ? `<h2>Film nights</h2>${list(films.map((x) => row(x, x.town, `${x.name}, ${x.place}`)))}` : ""}
<p class="muted">Dates checked ${dateLong(EVENTS_CHECKED)}. Check with the event before you drive. Know of one that isn't here? <a href="/fly-board">Post it on the Fly Board</a>.</p>`;
  const css = `<style>.fe{list-style:none;margin:16px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:12px}.fe li{display:flex}
.fe a{display:flex;gap:14px;align-items:center;width:100%;padding:12px;background:var(--paper);border:1px solid var(--hair);border-radius:12px;color:var(--ink);text-decoration:none;line-height:1.4}.fe a:hover{border-color:#8DA096}.fe a:hover b{text-decoration:underline;text-underline-offset:3px}.fe a:focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}
.fe time{flex:none;width:70px;height:64px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0F3D2E;color:#fff;border-radius:8px;font:700 1.12rem/1.2 var(--sans);white-space:nowrap}.fe time span{font-size:.85rem;font-weight:500;color:#EBC07A}
.fe-t b,.fe-t span{display:block}.fe-t b{font-weight:600}.fe-t span{color:var(--muted);font-size:.92rem}main>.muted{margin-top:22px}</style>`;
  return layout({ base, path: "/festivals", title, description, body, head: css,
    ld: { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url, inLanguage: "en-US", ...(coming(now).length ? { mainEntity: eventsLd(coming(now)) } : {}) },
    note: "Each event runs its own show. Tennessee Valley Angler isn't affiliated with them." });
}
