// The news page (/news): one page of headlines and links, in the plain style of an old news aggregator. Headlines an
// admin adds go on top; the rest come from the feeds in data/news.json. Only titles and links are shown, never article text.
import { readFileSync } from "node:fs";
import { layout, esc } from "./pages.js";
import { ADMIN_CSS } from "./outfitters.js";

export const NEWS = JSON.parse(readFileSync(new URL("../data/news.json", import.meta.url), "utf8"));
const DAY = 86400e3, MAX_AGE = 120 * DAY, PER_FEED = 5, TTL = 3600e3;
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (s) => String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]*>/g, " ")
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => { try { return e[0] === "#" ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m; } catch { return ""; } })
  .replace(/\s+/g, " ").trim();
export function parseFeed(xml, source, now = Date.now()) {
  const out = [];
  for (const [, it] of String(xml).matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/g)) {
    const tag = (t) => (new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`).exec(it) || [])[1];
    const title = plain(tag("title")).slice(0, 160), at = Date.parse(plain(tag("pubDate") || tag("published") || tag("updated")));
    let url = plain(tag("link") || (/<link\b[^>]*href="([^"]+)"/.exec(it) || [])[1]);
    try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) continue; for (const k of [...u.searchParams.keys()]) if (/^utm_/.test(k)) u.searchParams.delete(k); url = u.href; } catch { continue; }
    if (title && at && at <= now + DAY && now - at <= MAX_AGE) out.push({ title, url, at, source });
    if (out.length >= PER_FEED) break;
  }
  return out;
}
let cache = { at: 0, rows: [] };
export async function headlines(now = Date.now(), get = fetch) {
  if (now - cache.at < TTL) return cache.rows;
  const got = await Promise.all(NEWS.feeds.map(async ([source, url]) => {
    try {
      const r = await get(url, { signal: AbortSignal.timeout(4000), headers: { "User-Agent": "FlyAI-news/1.0 (+https://www.flyfisher.ai/news)", Accept: "application/rss+xml, application/xml, text/xml" } });
      return r.ok ? parseFeed((await r.text()).slice(0, 3e6), source, now) : [];
    } catch { return []; }   // a feed that is down is left out
  }));
  cache = { at: now, rows: got.flat().sort((a, b) => b.at - a.at).slice(0, 14) };
  return cache.rows;
}
const day = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
const a = (url, text) => `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>`;

export function newsPage({ base, added = [], feed = [] }) {
  const columns = NEWS.columns.map(([title, url, d]) => ({ title, url, at: Date.parse(d + "T18:00:00Z"), source: "Edward Hill, Times Free Press" }));
  const pins = added.map((x) => ({ title: x.name, url: x.website, pin: true }));
  const top = pins[0] || columns[0];
  const seen = new Set([top.url]), rest = [...pins, ...feed].filter((x) => !seen.has(x.url) && seen.add(x.url));
  const li = (x) => `<li${x.pin ? ` data-listing="${esc(x.title)}"` : ""}>${a(x.url, x.title)}${x.source ? ` <span class="muted">${esc(x.source)}${x.at ? ", " + day(x.at) : ""}</span>` : ""}</li>`;
  const title = "Fly fishing news for the Southeast | Tennessee Valley Angler", description = "Fly fishing headlines for the Southeast, and the blogs, guides, YouTube channels and podcasts worth following.";
  const body = `<h1 class="nw-h">Southeast fly fishing news</h1>
<p class="nw-top"${top.pin ? ` data-listing="${esc(top.title)}"` : ""}>${a(top.url, top.title)}${top.source ? `<span class="muted">${esc(top.source)}</span>` : ""}</p>
<div class="nw">
${rest.length ? `<section><h2>Headlines</h2><ul>${rest.map(li).join("")}</ul></section>` : ""}
<section><h2>Edward Hill in the Times Free Press</h2><ul>${columns.map((x) => li({ ...x, source: day(x.at), at: 0 })).join("")}</ul></section>
${Object.entries(NEWS.links).map(([h, rows]) => `<section><h2>${esc(h)}</h2><ul>${rows.map(([n, u]) => `<li>${a(u, n)}</li>`).join("")}</ul></section>`).join("\n")}
</div>`;
  const css = `<style>.nw-h{font-size:1.15rem;text-align:center;font-weight:600;margin:8px 0 22px}.nw-top{text-align:center;max-width:760px;margin:0 auto 30px;font:700 clamp(1.7rem,5.4vw,2.7rem)/1.15 var(--sans);letter-spacing:-.02em;text-wrap:balance}.nw-top a{color:var(--ink)}.nw-top .muted{display:block;font:400 .92rem/1.5 var(--sans);letter-spacing:0;margin-top:8px}
.nw{columns:2 300px;column-gap:44px;border-top:1px solid var(--ink);padding-top:16px}.nw section{break-inside:avoid;margin:0 0 24px}.nw h2{font-size:1rem;margin:0 0 4px}.nw ul{list-style:none;margin:0;padding:0}.nw li{padding:8px 0;line-height:1.4}.nw li a{font-weight:600;color:var(--ink)}.nw li .muted{font-size:.88rem}</style>`;
  return layout({ base, path: "/news", title, description, body, head: css + ADMIN_CSS + `<script src="/listings.js" defer data-kind="news"></script>`,
    ld: { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: base + "/news", inLanguage: "en-US" },
    note: "Headlines link to the sites that published them. Tennessee Valley Angler isn't affiliated with them." });
}
