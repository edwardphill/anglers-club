// The news page (/news): one page of headlines and links, in the plain style of an old news aggregator. Headlines an
// admin adds go on top; the rest come from the feeds in data/news.json. Only titles and links are shown, never article text.
import { readFileSync } from "node:fs";
import { layout, esc } from "./pages.js";
import { ADMIN_CSS } from "./outfitters.js";

export const NEWS = JSON.parse(readFileSync(new URL("../data/news.json", import.meta.url), "utf8"));
const DAY = 86400e3, MAX_AGE = 35 * DAY, LEAD_AGE = 60 * DAY, PER_FEED = 5, TTL = 3600e3;
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => { try { return e[0] === "#" ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m; } catch { return ""; } })
  .replace(/\s+/g, " ").trim();
export function parseFeed(xml, source, now = Date.now(), want = null) {
  const out = [];
  for (const [, it] of String(xml).matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/g)) {
    const tag = (t) => (new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`).exec(it) || [])[1];
    const title = plain(tag("title")).slice(0, 160), at = Date.parse(plain(tag("pubDate") || tag("published") || tag("updated")));
    let url = plain(tag("link") || (/<link\b[^>]*href="([^"]+)"/.exec(it) || [])[1]);
    try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) continue; for (const k of [...u.searchParams.keys()]) if (/^utm_/.test(k)) u.searchParams.delete(k); url = u.href; } catch { continue; }
    if (title && !REPORT.test(title) && (!want || want.test(title)) && at && at <= now + DAY && now - at <= MAX_AGE) out.push({ title, url, at, source });
    if (out.length >= PER_FEED) break;
  }
  return out;
}
// River and fishing reports aren't news here, nor are a regional paper's monthly forecasts ("Destin, January 2027").
const REPORT = /\b(fishing|river|stream|stocking) (report|forecast)s?\b|\b(january|february|march|april|may|june|july|august|september|october|november|december),? 20\d\d$/i;
let cache = { at: 0, rows: [] };
export async function headlines(now = Date.now(), get = fetch) {
  if (now - cache.at < TTL) return cache.rows;
  const got = await Promise.all(NEWS.feeds.map(async ([source, url, where, words]) => {
    const want = words ? new RegExp(words, "i") : null;
    try {
      const r = await get(url, { signal: AbortSignal.timeout(4000), headers: { "User-Agent": "TennesseeValleyAngler-news/1.0 (+https://tvangler.com/news)", Accept: "application/rss+xml, application/xml, text/xml" } });
      return r.ok ? parseFeed((await r.text()).slice(0, 3e6), source, now, want).map((x) => ({ ...x, local: where === "local", press: where === "press" })) : [];
    } catch { return []; }   // a feed that is down is left out
  }));
  cache = { at: now, rows: got.flat().sort((a, b) => b.at - a.at) };
  return cache.rows;
}
const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
const a = (url, text) => `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>`;

// The calendar: what hasn't ended yet, soonest first. Days are Central, so a festival stays up through its last evening.
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const coming = (rows, now = Date.now()) => {
  const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  return rows.map(([name, url, from, to, town, place, hours]) => ({ name, url, from, to, town, place, hours })).filter((x) => x.to >= today).sort((p, q) => p.from.localeCompare(q.from));
};
const dates = ({ from, to }) => {
  const [m, d] = [MON[from.slice(5, 7) - 1], +from.slice(8)], end = to === from ? "" : "\u2013" + (to.slice(0, 7) === from.slice(0, 7) ? "" : MON[to.slice(5, 7) - 1] + " ") + +to.slice(8);
  return `<time datetime="${from}"><span>${m}</span> ${d}${end}</time>`;
};
// Analytics sends the event's name, town and first day, since a film night's link text is only its town.
const fest = (x, text, kind) => `<a href="${esc(x.url)}" rel="noopener" data-fest="${esc(`${x.name}, ${x.town}, ${x.from}`)}" data-kind="${kind}">${esc(text)}</a>`;
function calendar(now) {
  const fests = coming(NEWS.festivals, now);
  if (!fests.length) return "";
  return `<section class="nw-cal" id="festivals"><h2>Festival calendar</h2>
<ul>${fests.map((x) => `<li>${dates(x)}<div>${fest(x, x.name, "festival")}<span class="muted">${esc(x.town)}, ${esc(x.place)}</span><span class="muted">${esc(x.hours)}</span></div></li>`).join("")}</ul>
<p class="muted">Check with the event before you drive. Know of one that isn't here? <a href="/fly-board">Post it on the Fly Board</a>.</p></section>`;
}

export function newsPage({ base, added = [], feed = [], now = Date.now() }) {
  const columns = NEWS.columns.map(([title, url, d]) => ({ title, url, at: Date.parse(d + "T18:00:00Z"), source: "Edward Hill, Times Free Press" }));
  const pins = added.map((x) => ({ title: x.name, url: x.website, pin: true }));
  const story = ([title, url, source, d]) => ({ title, url, source, at: Date.parse((d.length < 8 ? d + "-09" : d) + "T18:00:00Z"), month: d.length < 8 });
  const fresh = (x) => now - x.at < MAX_AGE, cross = NEWS.crossover.map(story).filter(fresh).sort((a, b) => b.at - a.at), lead = story(NEWS.top);
  const top = pins[0] || (now - lead.at < LEAD_AGE ? lead : cross[0] || columns[0]);
  const picks = NEWS.stories.map((s) => ({ ...story(s), local: true, near: true })).filter(fresh);
  const seen = new Set([top.url]), rest = [...pins, ...[...feed, ...picks].sort((a, b) => b.at - a.at)].filter((x) => !seen.has(x.url) && seen.add(x.url));
  // No more than two from any one place, so a busy site doesn't fill the page.
  const some = (rows, n) => { const by = {}; return rows.filter((x) => x.pin || (by[x.source] = (by[x.source] || 0) + 1) <= 2).slice(0, n); };
  // His newest column is the first story; the rest are in his own section after the national news.
  const mine = columns.filter((x) => x.url !== top.url), older = mine.slice(1);
  const wide = [...mine.slice(0, 1), ...pins.slice(1), ...some([...(top.pin && fresh(lead) ? [lead] : []), ...cross, ...rest.filter((x) => x.press)].filter((x) => x.url !== top.url).sort((a, b) => b.at - a.at), 6)];
  const shown = new Set(wide.map((x) => x.url)), more = rest.filter((x) => !x.pin && !x.press && !shown.has(x.url)), near = some(more.filter((x) => x.local), 4), far = some(more.filter((x) => !x.local), 5);
  const li = (x) => `<li${x.pin ? ` data-listing="${esc(x.title)}"` : ""}>${a(x.url, x.title)}${x.source ? ` <span class="muted">${esc(x.source)}${x.at && !x.near ? ", " + (x.month ? day(x.at).split(" ")[0] : day(x.at)) : ""}</span>` : ""}</li>`;
  const films = coming(NEWS.films, now);
  const title = "Fly fishing news for the Southeast | Tennessee Valley Angler", description = "Fly fishing in national news, politics and essays, headlines from the Southeast, a festival calendar, and the blogs, guides, YouTube channels and podcasts worth following.";
  const body = `<h1 class="nw-h">Southeast fly fishing news</h1>
<p class="nw-top"${top.pin ? ` data-listing="${esc(top.title)}"` : ""}>${a(top.url, top.title)}${top.source ? `<span class="muted">${esc(top.source)}</span>` : ""}</p>
${calendar(now)}
<div class="nw">
${wide.length ? `<section><h2>Fly fishing in the wider news</h2><ul>${wide.map(li).join("")}</ul></section>` : ""}
${older.length ? `<section><h2>Edward Hill in the Times Free Press</h2><ul>${older.map((x) => li({ ...x, source: day(x.at), at: 0 })).join("")}</ul></section>` : ""}
${films.length ? `<section><h2>Film nights</h2><ul>${films.map((x) => `<li>${dates(x)} ${fest(x, x.town, "film")} <span class="muted">${esc(x.name)}, ${esc(x.place)}, <span class="nw-t">${esc(x.hours)} p.m.</span></span></li>`).join("")}</ul></section>` : ""}
${near.length ? `<section><h2>Tennessee, Carolina and Georgia</h2><ul>${near.map(li).join("")}</ul></section>` : ""}
${far.length ? `<section><h2>Fly fishing</h2><ul>${far.map(li).join("")}</ul></section>` : ""}
${Object.entries(NEWS.links).map(([h, rows]) => `<section><h2>${esc(h)}</h2><ul>${rows.map(([n, u, about]) => `<li>${a(u, n)}${about ? ` <span class="muted">${esc(about)}</span>` : ""}</li>`).join("")}</ul></section>`).join("\n")}
</div>`;
  const css = `<style>.nw-h{font-size:1.15rem;text-align:center;font-weight:600;margin:20px 0 22px}.nw-top{text-align:center;max-width:760px;margin:0 auto 30px;font:700 clamp(1.7rem,5.4vw,2.7rem)/1.15 var(--sans);letter-spacing:-.02em;text-wrap:balance}.nw-top a{color:var(--ink)}.nw-top .muted{display:block;font:400 .92rem/1.5 var(--sans);letter-spacing:0;margin-top:8px}
.nw{columns:2 300px;column-gap:44px;border-top:1px solid var(--ink);padding-top:16px}.nw section{break-inside:avoid;margin:0 0 24px}.nw h2{font-size:1rem;margin:0 0 4px}.nw ul{list-style:none;margin:0;padding:0}.nw li{padding:8px 0;line-height:1.4}.nw li a{font-weight:600;color:var(--ink)}.nw li .muted{font-size:.88rem}
.nw-cal{border-top:1px solid var(--ink);padding:16px 0 22px}.nw-cal h2{font-size:1rem;margin:0 0 10px}.nw-cal ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:14px 32px}.nw-cal li{display:flex;gap:14px;line-height:1.4}.nw-cal li a{font-weight:600;color:var(--ink)}.nw-cal li .muted{display:block;font-size:.88rem}.nw-cal>p{font-size:.88rem;margin:18px 0 0}
.nw-cal time{flex:none;width:68px;height:62px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0F3D2E;color:#fff;border-radius:8px;font:700 1.12rem/1.2 var(--sans);white-space:nowrap}.nw-cal time span{font-size:.8rem;font-weight:500;color:#EBC07A}.nw li time{display:inline-block;min-width:3.6em}.nw-t{white-space:nowrap}</style>`;
  return layout({ base, path: "/news", title, description, body, head: css + ADMIN_CSS + `<script src="/listings.js" defer data-kind="news"></script>`,
    ld: { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: base + "/news", inLanguage: "en-US" },
    note: "Headlines link to the sites that published them. Tennessee Valley Angler isn't affiliated with them." });
}
