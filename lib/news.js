// The news page (/news): one page of headlines and links, in the plain style of an old news aggregator. Headlines an
// admin adds go on top; the rest come from the feeds in data/news.json. Only titles and links are shown, never article text.
import { readFileSync } from "node:fs";
import { layout, esc } from "./pages.js";
import { ADMIN_CSS } from "./outfitters.js";
import { stampOf } from "./news-votes.js";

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

// Off until public/news.js is ready for it. Its number is the one place the page shows upvotes; they don't change the order.
const upvote = (x, n = 0) => `<button type="button" class="up" aria-pressed="false" disabled aria-label="Upvote: ${esc(x.title)}${n ? ` (${n} so far)` : ""}" data-url="${esc(x.url)}" data-title="${esc(x.title)}" data-source="${esc(x.source || "")}" data-stamp="${stampOf(x)}"><svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M8 1.5 14.5 10.5h-13z"/></svg><b>${n || ""}</b></button>`;

export function newsPage({ base, added = [], feed = [], votes = {}, now = Date.now() }) {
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
  const li = (x, by = x.source ? x.source + (x.at && !x.near ? ", " + (x.month ? day(x.at).split(" ")[0] : day(x.at)) : "") : "") => `<li${x.pin ? ` data-listing="${esc(x.title)}"` : ""}>${a(x.url, x.title)}${by ? ` <span class="muted">${esc(by)}</span>` : ""}${upvote(x, votes[x.url])}</li>`;
  const title = "Fly fishing news for the Southeast | Tennessee Valley Angler", description = "Fly fishing in national news, politics and essays, headlines from the Southeast, and the blogs, guides, YouTube channels and podcasts worth following.";
  const body = `<h1 class="nw-h">Southeast fly fishing news</h1>
<p class="nw-top"${top.pin ? ` data-listing="${esc(top.title)}"` : ""}>${a(top.url, top.title)}${top.source ? `<span class="muted">${esc(top.source)}</span>` : ""}${upvote(top, votes[top.url])}</p>
<div class="nw">
${wide.length ? `<section><h2>Fly fishing in the wider news</h2><ul>${wide.map((x) => li(x)).join("")}</ul></section>` : ""}
${older.length ? `<section><h2>Edward Hill in the Times Free Press</h2><ul>${older.map((x) => li(x, day(x.at))).join("")}</ul></section>` : ""}
${near.length ? `<section><h2>Tennessee, Carolina and Georgia</h2><ul>${near.map((x) => li(x)).join("")}</ul></section>` : ""}
${far.length ? `<section><h2>Fly fishing</h2><ul>${far.map((x) => li(x)).join("")}</ul></section>` : ""}
${Object.entries(NEWS.links).map(([h, rows]) => `<section><h2>${esc(h)}</h2><ul>${rows.map(([n, u, about]) => `<li>${a(u, n)}${about ? ` <span class="muted">${esc(about)}</span>` : ""}</li>`).join("")}</ul></section>`).join("\n")}
</div>`;
  const css = `<style>.nw-h{font-size:1.15rem;text-align:center;font-weight:600;margin:20px 0 22px}.nw-top{text-align:center;max-width:760px;margin:0 auto 30px;font:700 clamp(1.7rem,5.4vw,2.7rem)/1.15 var(--sans);letter-spacing:-.02em;text-wrap:balance}.nw-top a{color:var(--ink)}.nw-top .muted{display:block;font:400 .92rem/1.5 var(--sans);letter-spacing:0;margin-top:8px}
.nw{columns:2 300px;column-gap:44px;border-top:1px solid var(--ink);padding-top:16px}.nw section{break-inside:avoid;margin:0 0 24px}.nw h2{font-size:1rem;margin:0 0 4px}.nw ul{list-style:none;margin:0;padding:0}.nw li{padding:8px 0;line-height:1.4}.nw li a{font-weight:600;color:var(--ink)}.nw li .muted{font-size:.88rem}
.nw li:has(>.up){position:relative;padding-right:46px;min-height:44px;box-sizing:border-box}
.up{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:44px;height:44px;padding:0;border:0;background:none;color:var(--green);font:600 .88rem/1 var(--sans);font-variant-numeric:tabular-nums;cursor:pointer;border-radius:8px}.nw .up{position:absolute;top:0;right:-12px;flex-direction:column}.up b{font-weight:600}.up b:empty{display:none}.up:disabled{cursor:default}
.up path{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round}.up[aria-pressed=true] path{fill:currentColor}@media(hover:hover){.up:not(:disabled):hover{background:var(--green-wash)}}.up:focus-visible{outline:3px solid #1F5F8B;outline-offset:-2px}
.nw-top .up{display:flex;margin:4px auto 0;letter-spacing:0;padding:0 12px}.up-n{margin:4px 0 0;font:400 .88rem/1.45 var(--sans);letter-spacing:0;color:var(--muted)}.up-n button{font:inherit;font-weight:600;color:var(--green);background:none;border:0;padding:8px 0;text-decoration:underline;cursor:pointer}</style>`;
  return layout({ base, path: "/news", title, description, body, head: css + ADMIN_CSS + `<script src="/listings.js" defer data-kind="news"></script><script src="/news.js" defer></script>`,
    ld: { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: base + "/news", inLanguage: "en-US" },
    note: "Headlines link to the sites that published them. Tennessee Valley Angler isn't affiliated with them." });
}
