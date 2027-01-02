// Public pages for search engines and AI answers: one page per river and per shop, a directory of each,
// a sitemap, robots.txt and llms.txt. Plain HTML with the report text, dates and photo descriptions in
// it (a photo alone can't be read or cited), and schema.org data. Pure functions: api/page.js fetches the data.
import { createRequire } from "node:module";
import { RIVERS, LIVE_DAYS, ageDays } from "./shops.js";
import { DOVE } from "./dovedata.js";
import { tripNames, igUrl, signals } from "./guides.js";
import { CATEGORIES as FORUM_CATS, threadPath } from "./forumkeys.js";
import { STOCKING_STATES } from "./stocking-pages.js";
import { isAway } from "./us-states.js";
import { AREAS, TOWNS, townPath } from "./areas.js";
import { HUNT, BIRDS, birdPath } from "./hunting.js";
import { ANALYTICS_TAG, FONT_TAGS, stamp } from "./analytics.js";
import { BRAND, HOME_DESC, CHALLENGE, PRODUCTS, OTHER, LANDING_UPDATED, INDEPENDENT, NAV, CONTACT, orgLd, siteLd, searchTitle } from "./brand.js";

// Public river URLs use hyphens (/rivers/south-holston); the Fly Picker's ids use underscores.
export const riverSlug = (k) => String(k).replace(/_/g, "-");
export const riverKey = (slug) => { const k = String(slug || "").toLowerCase().replace(/-/g, "_"); return Object.hasOwn(RIVERS, k) ? k : ""; };

const FP = createRequire(import.meta.url)("../data/flypicker.json");
import { coming, EVENTS_CHECKED } from "./events.js";
// The news page's list of shops that post reports on their own sites; the fourth item is the rivers each one covers.
const NEWS_LINKS = createRequire(import.meta.url)("../data/news.json").links["Shop and guide reports"];

export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const dateLong = (s) => { const [y, m, d] = s.split("-").map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const ageText = (d) => (d <= 0 ? "today" : d === 1 ? "yesterday" : d + " days ago");
const where = (s) => [s.city, s.state].filter(Boolean).join(", ");
export const trim = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };
export const ld = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const tel = (p) => `<a href="tel:+1${p.replace(/\D/g, "")}">${esc(p)}</a>`;
const flyName = (id) => (FP.flies[id] ? FP.flies[id].name : id);

const CSS = `:root{color-scheme:light;--ground:#F6F8F6;--paper:#FFFFFF;--ink:#0C1A14;--muted:#55655C;--hair:#DCE4DF;--brass:#8DA096;--green:#0F6B4F;--green-wash:#E8F3EE;--deep:#0F3D2E;--mint:#3DDC97;--sans:"Source Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;--head:Fraunces,Georgia,serif;--label:var(--sans)}
*{box-sizing:border-box}body{margin:0;overflow-x:clip;background:var(--ground);color:var(--ink);font:16px/1.6 var(--sans);-webkit-font-smoothing:antialiased}
main,footer{max-width:760px;margin:0 auto;padding:0 18px}
header.site{display:flex;justify-content:space-between;flex-wrap:wrap;align-items:center;gap:6px 24px;max-width:1000px;margin:0 auto;padding:18px 18px 14px;border-bottom:1px solid var(--hair)}
header.site a{font:500 .85rem/1.4 var(--sans);color:var(--muted);text-decoration:none}header.site a:hover,header.site a[aria-current]{color:var(--ink)}header.site a[aria-current]{text-decoration:underline;text-decoration-color:var(--green);text-decoration-thickness:2px;text-underline-offset:6px}
@font-face{font-family:"Anton TV";src:url(/fonts/anton-tv.woff2) format("woff2");font-display:swap}
/* The logo: two lines set to the same width. Never the three initials; those are the agency's mark. */
header.site>a{display:grid;gap:.1em;font:400 1rem/1 "Anton TV",Impact,sans-serif;text-transform:uppercase;color:#A8321F}header.site>a b{font-weight:400;font-size:2.5em;line-height:.92}header.site>a b,header.site>a span{letter-spacing:.04em;margin-right:-.04em;white-space:nowrap}
header.site nav{display:flex;flex-wrap:wrap;gap:4px 16px;order:3;width:100%}@media(max-width:899px){header.site nav{flex-wrap:nowrap;gap:0 13px;overflow-x:auto;scrollbar-width:none;width:calc(100% + 36px);margin:-6px -18px;padding:0 28px 0 18px;-webkit-mask-image:linear-gradient(90deg,transparent 4px,#000 16px,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,transparent 4px,#000 16px,#000 calc(100% - 28px),transparent)}header.site nav::-webkit-scrollbar{display:none}header.site nav a{padding:12px 0;white-space:nowrap;flex:none;font-size:.95rem}}@media(max-width:640px){header.site{padding-top:12px}footer nav a{padding:9px 0;display:inline-block}a.cta,button.cta,summary.cta,a.pill{min-height:44px;box-sizing:border-box;padding-top:13px;padding-bottom:12px}}
/* The header is as wide as the home page's, so the menu is the same on every page. From here up its links fill one row, edge to edge, with room for two or three more. */
@media(min-width:900px){header.site nav{gap:4px 14px;justify-content:space-between}header.site nav a{font-size:.88rem}}
header.site:has(+.ridge){border-bottom:0;padding-bottom:6px}.ridge{display:block;width:100%;height:clamp(40px,4.4vw,64px);object-fit:fill}
header.site .me{font:500 .88rem/1 var(--sans);color:var(--ink);background:var(--paper);border:1px solid #B9C7BF;border-radius:8px;min-height:40px;padding:0 14px;cursor:pointer;max-width:50vw;overflow:hidden;white-space:nowrap}header.site .me span{display:block;overflow:hidden;text-overflow:ellipsis;line-height:1.3}header.site .me.pic{display:flex;align-items:center;gap:8px;padding:0 12px 0 5px;border-radius:999px}header.site .me img{display:block;width:30px;height:30px;border-radius:50%;object-fit:cover;flex:none}
dialog.si{border:0;border-radius:14px;padding:0;width:min(400px,100vw - 24px);color:var(--ink);background:var(--ground)}dialog.si::backdrop{background:rgba(10,20,15,.55)}.si-in{padding:20px}.si h2{margin:0;outline:0}.si-g{min-height:44px;margin:14px 0 18px}.si form{display:grid;gap:10px;margin-top:14px}.si label{display:grid;gap:6px;font-weight:500;font-size:.92rem}.si input{font:400 1rem var(--sans);border:1px solid #B9C7BF;border-radius:8px;min-height:46px;padding:0 11px;background:#fff;color:var(--ink);width:100%}.si .cta{border:0;cursor:pointer;min-height:46px;margin:0;font-size:1rem}.si .cta.ghost{border:1px solid #B9C7BF}.si-err{color:#9A2D1F;margin:8px 0 0}.si-err:empty{display:none}.si-row{display:flex;gap:20px;margin-top:8px}.si-x{background:none;border:0;padding:10px 0;font:inherit;color:var(--green);text-decoration:underline;cursor:pointer}.si :focus-visible,.me:focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}
h1,h2,h3{line-height:1.2;margin:0}h1,h2{font-family:var(--head);font-weight:600;color:var(--deep);letter-spacing:-.015em;text-wrap:balance}h1{font-size:clamp(2.1rem,1.6rem + 2.4vw,2.9rem);line-height:1.08;margin:26px 0 8px}h2{font-size:1.6rem;line-height:1.14;margin:36px 0 10px}h3{font-size:1.05rem;font-weight:600}
/* The page's title stands on a dark green band that grows out of the ridge above it. The band is a border image, so it runs to both edges of the screen
   while the words stay in the column. A page whose first thing isn't its title (the bird pages, the picture of a pin) has none. */
.band,.ridge+main>h1:first-child,.ridge+main>div:first-child:not(.band)>h1:first-child,.ridge+main>.fx-crumb:first-child,.fx-crumb:first-child+h1,.mb:first-child+h1{background:var(--deep);border-image:conic-gradient(#0F3D2E 0 0) fill 0//0 100vw;color:#fff;margin:-1px 0 18px;padding:22px 0 24px}
.ridge+main>.fx-crumb:first-child{margin-bottom:0;padding:20px 0 0;color:#DCE7E1}.fx-crumb:first-child a,.band a{color:#EBC07A}.ridge+main>.fx-crumb:first-child+h1{margin-top:-1px;padding-top:10px}.mb:first-child+h1{padding-top:12px}
.band h1,.band h2{color:#fff;margin:0}
/* The sentence under the title stands on the band too. */
:is(.ridge+main>h1:first-child,.ridge+main>div:first-child:not(.band)>h1:first-child,.ridge+main>.fx-crumb:first-child+h1,.mb:first-child+h1):has(+.lede),.band:has(+.lede){margin-bottom:0;padding-bottom:6px}:is(.ridge+main>h1:first-child,.ridge+main>div:first-child:not(.band)>h1:first-child,.ridge+main>.fx-crumb:first-child+h1,.mb:first-child+h1)+.lede,.band+.lede{background:var(--deep);border-image:conic-gradient(#0F3D2E 0 0) fill 0//0 100vw;color:#DCE7E1;margin:-1px 0 20px;padding:3px 0 24px;text-wrap:pretty}:is(.ridge+main>h1:first-child,.ridge+main>div:first-child:not(.band)>h1:first-child,.ridge+main>.fx-crumb:first-child+h1,.mb:first-child+h1)+.lede a{color:#EBC07A}
/* A heading sits closer to its own text than to what came before it. */
main>h3{margin:22px 0 4px}main>h2+h3{margin-top:0}main>h3+p{margin-top:4px}main ul:not([class]){margin:10px 0}
.mo{margin:0}.mo summary{padding:9px 0;cursor:pointer}.faq{margin:30px 0 0}.faq h2{font-size:1.45rem;margin:0 0 8px}.faq details{border-top:1px solid var(--hair);margin:0;padding:0}.faq details:last-child{border-bottom:1px solid var(--hair)}.faq summary{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:48px;padding:6px 0;box-sizing:border-box;cursor:pointer;list-style:none}.faq summary::-webkit-details-marker{display:none}.faq summary::after{content:"";flex:none;width:8px;height:8px;margin:0 4px 4px 0;border:solid var(--muted);border-width:0 2px 2px 0;transform:rotate(45deg)}.faq [open]>summary::after{transform:rotate(225deg);margin-bottom:-4px}.faq summary:focus-visible{outline:3px solid #DB7B32;outline-offset:2px}.faq h3{font-family:inherit;font-weight:500;font-size:.95rem;line-height:1.35;letter-spacing:0;margin:0}.faq details p{margin:0 0 14px;font-size:.95rem}
a{color:var(--green)}a.ph{color:inherit;text-decoration:none}p{margin:8px 0}.meta,.muted{color:var(--muted);font-size:.92rem}
.rep{border:1px solid var(--hair);background:var(--paper);border-radius:10px;padding:16px 18px;margin:14px 0}.rep figure{margin:10px 0}.rep img{max-width:100%;height:auto;max-height:420px;border:1px solid var(--hair);border-radius:6px}
dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 14px;margin:10px 0}dt{color:var(--muted)}dd{margin:0}
.tag{display:inline-block;font:500 .66rem/1 var(--label);letter-spacing:.06em;text-transform:uppercase;border:1px solid var(--hair);border-radius:4px;padding:4px 7px;color:var(--muted);background:var(--paper)}
.cta{display:inline-block;background:var(--deep);color:#fff;border-radius:8px;padding:10px 16px;text-decoration:none;font:500 .88rem/1 var(--sans);margin:8px 0}
.cta:hover{background:#0A2A20}
ul.plain,ol.plain{padding-left:22px;margin:10px 0}ul.plain li,ol.plain li{margin:6px 0}.lede{font-size:1.1rem;color:var(--muted);margin:6px 0 14px}.cta.ghost{background:transparent;color:var(--ink);border:1px solid #CAD6CF}.launch{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;background:var(--green-wash);border:1px solid #C6E0D4;border-radius:12px;padding:18px;margin:14px 0 18px}.launch:has(.ghost){gap:10px}.launch:has(.ghost) .cta{padding-left:18px;padding-right:18px}.launch:has(.ghost) .cta.ghost{padding-left:14px;padding-right:14px}.launch:has(.ghost) p{order:1;flex-basis:100%}.launch .cta{margin:0;font-size:1.02rem;padding:14px 22px}.launch p{margin:0;flex:1 1 220px;color:var(--ink);font-size:.95rem}.launch .cta.ghost{margin:0;padding:12px 16px}.cta.ghost:hover{background:var(--paper)}footer nav{margin-top:14px;font-size:.88rem;line-height:1.9}footer nav a{color:var(--muted);margin-right:14px;white-space:nowrap}details{margin:8px 0}.tx{margin:12px 0 4px;padding-top:10px;border-top:1px solid var(--hair)}.tx h4{margin:0 0 4px;font:500 .82rem/1.4 var(--sans);color:var(--muted)}.tx p{margin:0;white-space:pre-line;font-size:.95rem}footer{padding-top:30px;padding-bottom:40px;color:var(--muted);font-size:.88rem}`;

// The public pages' header links, in order.
// Fly Picker and Trip planner open the tools themselves; the explainer pages (/fly-picker, /trip-planner) are in the footer and the sitemap.
export { NAV };
// Every public page, for the footer: a link from every page to every other is how crawlers and people find them all.
const FOOT = [...PRODUCTS.filter((p) => !p.quiet).map((p) => [p.path, p.name]), ...OTHER.filter((p) => !p.quiet).map((p) => [p.path, p.name]), ["/privacy", "Privacy"]];

// Questions and answers, small and closed until tapped (Edward's choice). The answers stay in the page, so search and AI tools read them. `items` are HTML.
export const faqHtml = (items, title = "Questions", id = "questions") => `<section class="faq" id="${id}"><h2>${title}</h2>
${items.map(([q, a]) => `<details><summary><h3>${q}</h3></summary><p>${a}</p></details>`).join("\n")}</section>`;

export function layout({ base, path, title, description, image, ld: data, body, noindex, head = "", foot = "", header = "", footer = "", note = "Shop reports are written by the shops and posted by them each week. Tennessee Valley Angler doesn't verify conditions; check flows and regulations before you go." }) {
  const url = base + path;
  return stamp(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(searchTitle(title))}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(url)}">
<meta name="robots" content="${noindex ? "noindex,follow" : "index,follow,max-image-preview:large"}">
<link rel="alternate" type="application/atom+xml" title="Tennessee Valley Angler" href="/feed.xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="Tennessee Valley Angler"><meta property="og:locale" content="en_US"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image || base + "/og.png")}">${image ? "" : `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Tennessee Valley Angler">`}<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#F6F8F6">
${FONT_TAGS}
<style>${CSS}</style>
${ANALYTICS_TAG}
<script src="/signin.js" defer></script><script src="/rise.js" defer></script>
${head}
${data ? `<script type="application/ld+json">${ld(data)}</script>` : ""}
</head><body>
${header || `<header class="site"><a href="/"><span>Tennessee Valley</span> <b>Angler</b></a><nav>${NAV.map(([h, t]) => `<a href="${h}"${path === h || path.startsWith(h + "/") || (h === "/shops" && path.startsWith("/guides")) || (h === "/cast-map" && path === "/us-cast-map") ? ' aria-current="page"' : ""}>${esc(t)}</a>`).join(" ")}</nav><button type="button" class="me" id="fly-me" hidden>Join or sign in</button></header>
<img class="ridge" src="/ridge.svg" width="2400" height="260" alt="">`}
<main>${body}</main>
${foot}
${footer || `<footer>${esc(note)}<nav aria-label="Tennessee Valley Angler pages">${FOOT.map(([h, t]) => `<a href="${h}">${esc(t)}</a>`).join(" ")}</nav><p>${esc(INDEPENDENT)}</p></footer>`}
</body></html>`);
}

// The page for an address that isn't here, or that broke. data-oops tells public/errors.js to report it to the admin page.
export function errorPage({ base, missing = true, what = "That page", back = null }) {
  const title = missing ? "Page not found" : "Something went wrong";
  const cta = (href, text, ghost) => `<a class="cta${ghost ? " ghost" : ""}" href="${esc(href)}">${esc(text)}</a>`;
  const body = missing
    ? `<h1>${esc(what)} isn't here</h1><p class="muted">The link may be old, or what it pointed to may have been taken down. Everything on the site is in the menu above.</p><p class="oops">${back ? cta(back[0], back[1]) + " " : ""}${cta("/", "Go to the home page", !!back)}</p>`
    : `<h1>This page didn't load</h1><p class="muted">Something went wrong on our end, and we've been told about it. It often works on a second try.</p><p class="oops">${cta("", "Try again")} ${cta("/", "Go to the home page", true)}</p>`;
  return layout({ base, path: "/", noindex: true, title: title + " | Tennessee Valley Angler", description: missing ? "That page isn't here." : "This page didn't load.", note: "", head: "<style>.oops{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 0}.oops .cta{margin:0}</style>", body: `<div data-oops="${missing ? "missing" : "server"}">${body}</div>` });
}

// The dialogs of public/listings.js and public/claim.js, and the "Is this your shop?" link that opens the second one.
export const DIALOG_CSS = `.ad-d{border:0;border-radius:14px;padding:20px;width:min(420px,calc(100vw - 24px));color:var(--ink);background:var(--ground)}.ad-d::backdrop{background:rgba(10,20,15,.55)}.ad-d h2{margin:0 0 10px;font-size:1.25rem}.ad-d label{display:block;font-weight:500;font-size:.94rem;margin:0 0 12px}.ad-d input,.ad-d select{display:block;width:100%;box-sizing:border-box;margin-top:4px;font:400 1rem/1.3 var(--sans);color:var(--ink);background:#fff;border:1px solid #8DA096;border-radius:8px;min-height:46px;padding:8px 12px}.ad-d h2:focus{outline:0}.ad-c{display:flex;flex-wrap:wrap;gap:8px;border:0;padding:0;margin:0 0 12px}.ad-c legend{font-weight:500;font-size:.94rem;padding:0;margin:0 0 6px}.ad-d .ad-c label{margin:0;position:relative}.ad-d .ad-c input{position:absolute;inset:0;opacity:0;min-height:0;margin:0}.ad-c span{display:grid;place-items:center;min-height:44px;padding:0 15px;border:1px solid #8DA096;border-radius:22px;background:#fff}.ad-c :checked+span{background:var(--deep);border-color:var(--deep);color:#fff}.ad-c :focus-visible+span{outline:3px solid #DB7B32;outline-offset:2px}.ad-e{color:#8B2323;margin:0 0 8px}.ad-r{display:flex;gap:10px;position:sticky;bottom:-20px;margin:0 -20px -20px;padding:12px 20px 20px;background:var(--ground)}form>.muted+.ad-r{margin-top:0}.ad-r+.muted{margin:20px 0 0}.ad-r .cta{min-height:46px;border:0;cursor:pointer}.ad-r .ghost{border:1px solid #CAD6CF}
.cl{display:block;font:400 .9rem/1.3 var(--sans);color:var(--muted);text-decoration:underline;text-underline-offset:3px;background:none;border:0;padding:8px 0;min-height:44px;cursor:pointer}.cl:hover{color:var(--ink)}`;
export const claimBtn = (kind, name, page = "") => `<button type="button" class="cl" data-claim="${esc(name)}" data-kind="${kind}"${page ? ` data-page="${esc(page)}"` : ""}>Is this your ${kind === "guide" ? "listing" : "shop"}?</button>`;
export const CLAIM_SCRIPT = `<script src="/claim.js" data-mail="${CONTACT}" defer></script>`;

// ---------- reports ----------

const photoUrl = (base, r) => (r.photo ? base + r.photo : "");
// The photo in words: what the shop's photo shows (written by Tennessee Valley Angler, checked by the shop), or a plain fallback for older reports.
const photoAlt = (r) => r.photoAlt || ((r.shop ? r.shop.name + " " : "") + "fishing report for the " + r.riverName + ", " + dateLong(r.reportedOn));

function reportHtml(base, r, { showShop = true, showRiver = false } = {}) {
  const live = r.age <= LIVE_DAYS;
  const rows = [
    ["Flow", r.flow], ["Clarity", r.clarity], ["Water temperature", r.tempF != null ? r.tempF + "°F" : ""],
    ["Hatches", (r.hatches || []).join(", ")],
    ["Flies working", (r.flies || []).map((f) => f.name + (f.size ? " " + f.size : "") + (f.note ? " (" + f.note + ")" : "")).join(", ")],
  ].filter(([, v]) => v);
  return `<article class="rep" id="r-${esc(r.id)}">
<h3>${esc(r.title)}</h3>
<p class="meta">${showShop && r.shop ? `<a href="/shops/${esc(r.shop.slug)}">${esc(r.shop.name)}</a>${r.shop.city ? ", " + esc(where(r.shop)) : ""} · ` : ""}${showRiver ? `<a href="/rivers/${esc(riverSlug(r.river))}">${esc(r.riverName)}</a> · ` : ""}<time datetime="${esc(r.reportedOn)}">${esc(dateLong(r.reportedOn))}</time> (${esc(ageText(r.age))}) ${live ? "" : `<span class="tag">Archived</span>`}</p>
${r.photo ? `<figure><img src="${esc(r.photo)}" alt="${esc(photoAlt(r))}" loading="lazy"></figure>` : ""}
<p>${esc(r.summary)}</p>
${rows.length ? `<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
${r.tactics ? `<p><strong>Where and how:</strong> ${esc(r.tactics)}</p>` : ""}
${r.transcript ? `<div class="tx"><h4>${r.photo ? "What the shop's report says, as written" : "As written"}</h4><p>${esc(r.transcript)}</p></div>` : ""}
</article>`;
}

function articleLd(base, r, parent, riverId) {
  return {
    "@type": "Article", "@id": `${parent}#r-${r.id}`, headline: r.title, datePublished: r.reportedOn, dateModified: r.reportedOn,
    inLanguage: "en-US", articleBody: r.summary, isPartOf: { "@id": parent },
    ...(r.shop ? { author: { "@type": "Organization", name: r.shop.name, url: `${base}/shops/${r.shop.slug}` } } : {}),
    ...(riverId ? { about: { "@id": riverId } } : {}),
    ...(r.photo ? { image: { "@type": "ImageObject", url: photoUrl(base, r), contentUrl: photoUrl(base, r), description: photoAlt(r) } } : {}),
  };
}

// ---------- the Fly Picker's side of a river page ----------

const srcLink = (s) => `<a href="${esc(s.url)}" rel="noopener">${esc(s.site || s.source)}</a>`;
function monthHtml(r, month, max) {
  const plan = (r.plan || []).find((p) => p.months.includes(month));
  const notes = (r.hatch_notes || []).filter((n) => n.months.includes(month)).slice(0, max);
  if (!plan && !notes.length) return "";
  return `${plan ? `<ul class="plain">${plan.picks.map((p) => `<li><strong>${esc(flyName(p.fly))}</strong> ${esc(p.size || "")}: ${esc(p.why)}</li>`).join("")}</ul>
<p>${esc(plan.dries_text || "")}</p>${plan.src && plan.src.length ? `<p class="muted">Sources: ${plan.src.map(srcLink).join(", ")}</p>` : ""}` : ""}
${notes.length ? `<h3>What's hatching</h3><ul class="plain">${notes.map((n) => `<li>${esc(n.text)} <span class="muted">· <a href="${esc(n.url)}" rel="noopener">${esc(n.source)}</a></span></li>`).join("")}</ul>` : ""}`;
}
// This month first, then the other eleven in the order they come, each folded under its name. All of it is in the page's HTML.
function flyPickerSection(key, month) {
  const r = FP.rivers[key];
  if (!r) return "";
  const now = monthHtml(r, month, 4);
  const rest = Array.from({ length: 11 }, (_, i) => ((month + i) % 12) + 1).map((m) => [m, monthHtml(r, m, 6)]).filter(([, h]) => h);
  if (!now && !rest.length) return "";
  return `${now ? `<h2>What to fish on the ${esc(r.name)} in ${MONTHS[month - 1]}</h2>
${now}` : ""}
${rest.length ? `<h2>The ${esc(r.name)} month by month</h2>
${rest.map(([m, h]) => `<details class="mo"><summary><strong>${MONTHS[m - 1]}</strong></summary>${h}</details>`).join("\n")}` : ""}
<p class="muted">From the <a href="/picker">Fly Picker</a>, which ranks flies from hatch charts and published reports. It does not use the shop reports on this page.</p>`;
}
// Access, regulations and stocking notes, each with the page it came from.
const factsSection = (key) => { const r = FP.rivers[key], f = (r && r.facts) || []; return f.length ? `<h2>Before you go to the ${esc(r.name)}</h2>
<ul class="plain">${f.map((x) => `<li>${esc(x.text)} <span class="muted">· ${srcLink(x)}</span></li>`).join("")}</ul>` : ""; };

// ---------- pages ----------

// "Caney Fork (Center Hill Dam tailwater), TN" -> "Center Hill Dam tailwater, TN"
const PLACE = (key) => { const m = /\(([^)]+)\)(,.*)?$/.exec((FP.rivers[key] || {}).place || ""); return m ? m[1] + (m[2] || "") : ""; };

export const crumbs = (base, ...rows) => ({ "@type": "BreadcrumbList", itemListElement: rows.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: base + path })) });
// When the state stocks this river: the next dates where it gives dates, the months where it gives months, in the schedule's own terms.
const spanOf = (names) => { const at = names.map((m) => MONTHS.indexOf(m)), runs = []; for (const i of at) { const last = runs.at(-1); if (last && i === last[1] + 1) last[1] = i; else runs.push([i, i]); } return runs.map(([a, b]) => (a === b ? MONTHS[a] : `${MONTHS[a]} to ${MONTHS[b]}`)).join(" and "); };
function stockingSection(key, waters) {
  const river = RIVERS[key], x = STOCKING_STATES.find((s) => s.code === river.state);
  if (!x || !waters.length) return "";
  const line = (w) => {
    const next = (w.scheduled || []).slice(0, 3), more = (w.scheduled || []).length - next.length, name = waters.length > 1 ? `<strong>${esc(w.water)}</strong>: ` : "";
    if (next.length) return `<p>${name}Next on the state's schedule:</p><ul class="plain">${next.map((d) => `<li>${d.week_of ? "Week of " : ""}${dateLong(d.date)}${d.program ? ` <span class="muted">· ${esc(d.program)}</span>` : ""}</li>`).join("")}</ul>${more > 0 ? `<p>${more} more ${more === 1 ? "date" : "dates"} after that.</p>` : ""}`;
    if (w.months_stocked) return `<p>${name}The state lists stocking in ${spanOf(w.months_stocked)}. It doesn't give days for this water.</p>`;
    return w.how_often ? `<p>${name}${esc(w.how_often)}</p>` : "";
  };
  return `<h2>${esc(river.name)} stocking dates</h2>
${waters.map(line).join("\n")}
<p class="muted">From the <a href="${esc(x.D.source)}" rel="noopener">${esc(x.D.agencyLong || "Tennessee Wildlife Resources Agency")}</a> schedule, copied ${dateLong(x.D.compiled)}. Dates can move with weather and water. <a href="/stocking/${x.slug}">All ${esc(x.name)} stocking dates</a></p>`;
}
export function riverPage({ base, key, reports, archive, shops, guides = [], stocking = [], now = Date.now() }) {
  const river = RIVERS[key], month = new Date(now).getUTCMonth() + 1, year = new Date(now).getUTCFullYear();
  const path = "/rivers/" + riverSlug(key), riverId = base + path + "#river";
  const elsewhere = NEWS_LINKS.filter((x) => (x[3] || []).includes(key));
  const latest = reports[0];
  // A page with no shop report on it doesn't call itself one.
  const h1 = `${river.name} ${latest || archive.length ? "fishing report" : "flies, hatches and stocking"}`;
  const title = `${h1}${latest || archive.length ? ` and what to fish, ${MONTHS[month - 1]} ${year}` : " dates"} | Tennessee Valley Angler`;
  const description = latest
    ? trim(`Shop report from ${latest.shop.name}, ${dateLong(latest.reportedOn)}: ${latest.summary}`, 158)
    : trim(`When the ${river.name} is stocked, what's hatching and which flies to fish in ${MONTHS[month - 1]}, with sources.`, 158);
  const body = `<h1>${esc(h1)}</h1>
<p class="lede">${esc([PLACE(key), "Hatches and flies for every month, with sources, and any reports local fly shops have posted here."].filter(Boolean).join(". "))}</p>
${stockingSection(key, stocking)}
${reports.length ? "" : flyPickerSection(key, month)}
<h2>Shop reports, last ${LIVE_DAYS} days</h2>
${reports.length ? reports.map((r) => reportHtml(base, r)).join("") : `<p>No shop has posted a report for the ${esc(river.name)} in the last ${LIVE_DAYS} days.${shops.length ? " These shops cover it:" : ""}</p>`}
${!reports.length && shops.length ? `<ul class="plain">${shops.map((s) => `<li><a href="/shops/${esc(s.slug)}">${esc(s.name)}</a>${s.city ? ", " + esc(where(s)) : ""}</li>`).join("")}</ul>` : ""}
${elsewhere.length ? `<p>Shops that post their own reports for this river:</p><ul class="plain">${elsewhere.map(([n, u, about]) => `<li><a href="${esc(u)}" rel="noopener">${esc(n)}</a>${about ? ` <span class="muted">${esc(about)}</span>` : ""}</li>`).join("")}</ul>` : ""}
<p><a class="cta" href="/shops">Find a fly shop to call</a></p>
${guides.length ? `<h2>Guides on the ${esc(river.name)}</h2>
<ul class="plain">${guides.map((g) => `<li><a href="/guides/${esc(g.slug)}">${esc(g.name)}</a>${g.city ? ", " + esc(where(g)) : ""}${tripNames(g.trips).length ? ` <span class="muted">· ${esc(tripNames(g.trips).join(", "))}</span>` : ""}${g.instagrams.length ? ` <span class="muted">· <a href="${esc(igUrl(g.instagrams[0]))}" rel="nofollow noopener">@${esc(g.instagrams[0])}</a></span>` : ""}</li>`).join("")}</ul>
<p class="muted">Guides list themselves and are not verified by Tennessee Valley Angler. <a href="/guides">All guides</a></p>` : ""}
${reports.length ? flyPickerSection(key, month) : ""}
<p data-area="fished_lately">Fished the ${esc(river.name)} lately? <a href="/forum?new=1&amp;cat=rivers&amp;title=${encodeURIComponent(river.name)}">Tell people how it was</a></p>
${factsSection(key)}
${AREAS.some((a) => a.rivers.includes(key)) ? `<p>More water nearby: ${AREAS.filter((a) => a.rivers.includes(key)).map((a) => `<a href="/fishing/${a.slug}">${esc(a.title)}</a>`).join(", ")}.</p>` : ""}
${archive.length ? `<h2>Earlier reports</h2>${archive.map((r) => reportHtml(base, r)).join("")}` : ""}`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "RiverBodyOfWater", "@id": riverId, name: river.name, url: base + path, geo: { "@type": "GeoCoordinates", latitude: river.lat, longitude: river.lon } },
      { "@type": "CollectionPage", "@id": base + path, url: base + path, name: title, description, about: { "@id": riverId }, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, breadcrumb: crumbs(base, ["Trout rivers", "/rivers"], [river.name, path]) },
      orgLd(base), siteLd(base),
      ...[...reports, ...archive].map((r) => articleLd(base, r, base + path, riverId)),
    ],
  };
  return layout({ base, path, title, description, image: latest ? photoUrl(base, latest) : "", ld: data, body });
}

export function shopPage({ base, shop, reports, guides = [] }) {
  const path = "/shops/" + shop.slug, shopId = base + path + "#shop";
  const live = reports.filter((r) => r.age <= LIVE_DAYS), old = reports.filter((r) => r.age > LIVE_DAYS);
  const names = shop.rivers.map((k) => RIVERS[k]).filter(Boolean);
  const title = `${shop.name}${shop.city ? ", " + where(shop) : ""}: weekly river reports | Tennessee Valley Angler`;
  const description = trim(reports[0]
    ? `${shop.name} fishing report, ${dateLong(reports[0].reportedOn)}: ${reports[0].summary}`
    : `${shop.name}${shop.city ? " in " + where(shop) : ""}${names.length ? " reports on " + names.map((r) => r.name).join(", ") : ""}.`, 158);
  const body = `<h1>${esc(shop.name)}</h1>
<p class="meta">${esc(where(shop))}${shop.website ? ` · <a href="${esc(shop.website)}" rel="nofollow noopener">${esc(shop.website.replace(/^https?:\/\//, ""))}</a>` : ""}${shop.instagram ? ` · <a href="https://www.instagram.com/${esc(shop.instagram)}/" rel="nofollow noopener">@${esc(shop.instagram)}</a>` : ""}</p>
${shop.address || shop.phone ? `<p class="meta">${[shop.address && esc(shop.address), shop.phone && tel(shop.phone)].filter(Boolean).join(" · ")}</p>` : ""}
${shop.about ? `<p>${esc(shop.about)}</p>` : ""}
${names.length ? `<p>Reports on ${names.map((r) => `<a href="/rivers/${esc(riverSlug(r.key))}">${esc(r.name)}</a>`).join(", ")}.</p>` : ""}
<p><a class="cta" href="/#message-shop-${esc(shop.slug)}">Message ${esc(shop.name)}</a></p>
${shop.managed ? claimBtn("shop", shop.name, shop.slug) : ""}
${guides.length ? `<p>Guides who list ${esc(shop.name)}: ${guides.map((g) => `<a href="/guides/${esc(g.slug)}">${esc(g.name)}</a>`).join(", ")}. <span class="muted">Guides list themselves; the shop hasn't confirmed this.</span></p>` : ""}
<h2>Latest reports</h2>
${live.length ? live.map((r) => reportHtml(base, r, { showShop: false, showRiver: true })).join("") : `<p>No report in the last ${LIVE_DAYS} days.</p>`}
${old.length ? `<h2>Earlier reports</h2>${old.map((r) => reportHtml(base, r, { showShop: false, showRiver: true })).join("")}` : ""}`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "LocalBusiness", "@id": shopId, name: shop.name, url: base + path, ...(shop.about ? { description: shop.about } : {}),
        ...(shop.phone ? { telephone: "+1-" + shop.phone } : {}),
        address: { "@type": "PostalAddress", ...(shop.address ? { streetAddress: shop.address } : {}), ...(shop.city ? { addressLocality: shop.city } : {}), ...(shop.state ? { addressRegion: shop.state } : {}), addressCountry: "US" },
        ...(shop.lat != null && shop.lon != null ? { geo: { "@type": "GeoCoordinates", latitude: shop.lat, longitude: shop.lon } } : {}),
        sameAs: [shop.website, shop.instagram ? `https://www.instagram.com/${shop.instagram}/` : ""].filter(Boolean) },
      { "@type": "CollectionPage", "@id": base + path, url: base + path, name: title, description, about: { "@id": shopId }, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, breadcrumb: crumbs(base, ["Fly shops", "/shops"], [shop.name, path]) },
      orgLd(base), siteLd(base),
      ...reports.map((r) => articleLd(base, { ...r, shop }, base + path, `${base}/rivers/${riverSlug(r.river)}#river`)),
    ],
  };
  return layout({ base, path, title, description, image: reports[0] ? photoUrl(base, reports[0]) : "", ld: data, body, head: shop.managed ? `<style>${DIALOG_CSS}</style>${CLAIM_SCRIPT}` : "" });
}

const homeRivers = () => Object.values(RIVERS).filter((r) => r.state !== "ME").sort((a, b) => a.name.localeCompare(b.name));
export function riversIndex({ base, latest }) {
  // The list is this site's own country. Rivers elsewhere keep their pages, and the Fly Picker still knows them.
  const rows = homeRivers();
  const body = `<h1>Trout Rivers</h1>
<p class="lede">What's hatching and which flies to fish on each river, for every month of the year, with any reports local fly shops have posted.</p>
<ul class="plain">${rows.map((r) => { const l = latest[r.key]; return `<li><a href="/rivers/${esc(riverSlug(r.key))}">${esc(r.name)}</a>${PLACE(r.key) ? ` <span class="muted">${esc(PLACE(r.key))}</span>` : ""}${l ? ` <span class="muted">· ${esc(l.shop.name)}, ${esc(dateLong(l.reportedOn))}</span>` : ""}</li>`; }).join("")}</ul>`;
  const title = "Trout rivers: hatches and flies by month | Tennessee Valley Angler", description = "Hatches and flies for every month on the Caney Fork, Elk, Hiwassee, South Holston, Watauga, Clinch, Tellico, Toccoa and other trout rivers, plus shop reports.";
  const data = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: base + "/rivers",
    mainEntity: { "@type": "ItemList", itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${base}/rivers/${riverSlug(r.key)}`, name: r.name })) } };
  return layout({ base, path: "/rivers", title, description, ld: data, body });
}

// The shops and guides that run their own page here, listed above the directory (lib/outfitters.js).
export const ownShops = (shops) => (shops.length ? `<h2>Shops with a page here</h2><ul class="own">${shops.map((s) => `<li data-listing="${esc(s.name)}" data-page="${esc(s.slug)}"><h3><a href="/shops/${esc(s.slug)}">${esc(s.name)}</a></h3><p>${s.city ? esc(where(s)) : ""}${s.lastReport ? ` <span class="muted">· last report ${esc(dateLong(s.lastReport))}</span>` : ""}</p>${s.phone ? `<p>${tel(s.phone)}</p>` : ""}${s.managed ? claimBtn("shop", s.name, s.slug) : ""}</li>`).join("")}</ul>` : "");
export const ownGuides = (guides) => (guides.length ? `<h2>Guides with a page here</h2><ul class="own">${guides.map((g) => `<li data-listing="${esc(g.name)}" data-page="${esc(g.slug)}"><h3><a href="/guides/${esc(g.slug)}">${esc(g.name)}</a></h3>
<p>${esc(where(g))}${g.instagrams.length ? ` · <a href="${esc(igUrl(g.instagrams[0]))}" rel="nofollow noopener">@${esc(g.instagrams[0])}</a>` : ""}</p>
${g.about ? `<p>${esc(trim(g.about, 220))}</p>
` : ""}${g.phone ? `<p>${tel(g.phone)}</p>
` : ""}<p class="muted">${esc([riverLinks(g).map((r) => r.name).join(", "), g.waters, tripNames(g.trips).join(", ")].filter(Boolean).join(" · "))}</p></li>`).join("")}</ul>` : "");

// ---------- guides ----------

const riverLinks = (g) => (g.rivers || []).map((k) => RIVERS[k]).filter(Boolean);

export function guidePage({ base, guide: g }) {
  const path = "/guides/" + g.slug, id = base + path + "#guide";
  const rivs = riverLinks(g), trips = tripNames(g.trips), sig = signals(g);
  const places = [...rivs.map((r) => r.name), ...(g.waters ? [g.waters] : [])];
  const title = `${g.name}${g.city ? ", " + where(g) : ""}: fly fishing guide${rivs[0] ? " on the " + rivs[0].name : ""} | Tennessee Valley Angler`;
  const description = trim(`${g.name}${g.city ? " in " + where(g) : ""} guides${places.length ? " on " + places.join(", ") : ""}. ${g.about}`, 158);
  const igs = (g.instagrams || []).map((h) => `<a href="${esc(igUrl(h))}" rel="nofollow noopener">@${esc(h)}</a>`);
  const body = `<h1>${esc(g.name)}</h1>
<p class="meta">Fly fishing guide${g.city ? " · " + esc(where(g)) : ""}${g.website ? ` · <a href="${esc(g.website)}" rel="nofollow noopener">${esc(g.website.replace(/^https?:\/\//, ""))}</a>` : ""}${igs.length ? " · Instagram " + igs.join(", ") : ""}</p>
${g.phone ? `<p class="meta">${tel(g.phone)}</p>
` : ""}${g.about ? `<p>${esc(g.about)}</p>
` : ""}<p><a class="cta" href="/#message-guide-${esc(g.slug)}">Message ${esc(g.name)}</a></p>
${places.length ? `<h2>Where ${esc(g.name)} guides</h2><ul class="plain">${rivs.map((r) => `<li><a href="/rivers/${esc(riverSlug(r.key))}">${esc(r.name)}</a></li>`).join("")}${g.waters ? `<li>${esc(g.waters)}</li>` : ""}</ul>` : ""}
${trips.length ? `<h2>Trips</h2><ul class="plain">${trips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
${sig.length || (g.shops || []).length ? `<h2>Credentials and ties</h2>
<ul class="plain">${igs.length ? `<li>Instagram: ${igs.join(", ")}</li>` : ""}${g.years ? `<li>${g.years} year${g.years === 1 ? "" : "s"} guiding <span class="muted">(self-reported)</span></li>` : ""}${g.credentials ? `<li>${esc(g.credentials)} <span class="muted">(self-reported)</span></li>` : ""}
${(g.shops || []).map((s) => `<li>Works with ${s.listed ? `<a href="/shops/${esc(s.slug)}">${esc(s.name)}</a>` : esc(s.name) + ` <span class="muted">(not on Tennessee Valley Angler)</span>`}${s.instagram ? ` · <a href="${esc(igUrl(s.instagram))}" rel="nofollow noopener">@${esc(s.instagram)}</a>` : ""}</li>`).join("")}</ul>
<p class="muted">Tennessee Valley Angler doesn't verify these. An Instagram account and the shops a guide names are things you can check yourself.</p>` : ""}`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "LocalBusiness", "@id": id, name: g.name, url: base + path, ...(g.about ? { description: g.about } : {}), ...(g.phone ? { telephone: "+1-" + g.phone } : {}), additionalType: "https://schema.org/SportsActivityLocation",
        address: { "@type": "PostalAddress", ...(g.city ? { addressLocality: g.city } : {}), ...(g.state ? { addressRegion: g.state } : {}), addressCountry: "US" },
        sameAs: [g.website, ...(g.instagrams || []).map(igUrl)].filter(Boolean),
        ...(places.length ? { areaServed: places.map((n) => ({ "@type": "Place", name: n })) } : {}),
        knowsAbout: ["Fly fishing", ...rivs.map((r) => r.name)],
        ...(trips.length ? { makesOffer: trips.map((t) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: t } })) } : {}) },
      { "@type": "WebPage", "@id": base + path, url: base + path, name: title, description, about: { "@id": id }, inLanguage: "en-US" },
    ],
  };
  return layout({ base, path, title, description, ld: data, body, note: "Guide profiles are written by the guides themselves. Tennessee Valley Angler doesn't verify credentials, licenses or availability; ask before you book." });
}

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sitemap({ base, shops, guides = [], threads = [], pins = [], riverDates }) {
  const urls = [
    { loc: base + "/", lastmod: LANDING_UPDATED }, ...PRODUCTS.map((p) => ({ loc: base + p.path, lastmod: LANDING_UPDATED })), { loc: base + "/stocking", lastmod: LANDING_UPDATED }, ...STOCKING_STATES.map((x) => ({ loc: `${base}/stocking/${x.slug}`, lastmod: x.D.compiled })), { loc: base + "/stocking/calendar" }, { loc: base + "/stocking/box" }, { loc: base + "/chat", lastmod: LANDING_UPDATED }, { loc: base + "/cast-map", lastmod: LANDING_UPDATED }, { loc: base + "/us-cast-map", lastmod: LANDING_UPDATED }, { loc: base + "/trout", lastmod: LANDING_UPDATED }, { loc: base + "/fishing" }, ...AREAS.map((a) => ({ loc: `${base}/fishing/${a.slug}` })), ...TOWNS.map((t) => ({ loc: base + townPath(t) })), { loc: base + "/rivers" }, { loc: base + "/shops" }, { loc: base + "/festivals", lastmod: EVENTS_CHECKED }, { loc: base + "/news" }, { loc: base + "/about" }, { loc: base + "/mcp", lastmod: LANDING_UPDATED }, { loc: base + "/guides" }, { loc: base + "/tennessee-master-angler" }, { loc: base + "/fly-board" }, ...(pins.some(isAway) ? [{ loc: base + "/us-fly-board" }] : []), { loc: base + CHALLENGE.path }, { loc: base + "/forum" }, ...FORUM_CATS.filter((c) => threads.some((t) => t.category === c.key)).map((c) => ({ loc: `${base}/forum/c/${c.key}` })), { loc: base + "/dove-fields", lastmod: DOVE.checked }, { loc: base + "/hunting", lastmod: HUNT.checked },
    ...BIRDS.map((b) => ({ loc: base + birdPath(b), lastmod: HUNT.checked })),
    ...DOVE.fields.map((f) => ({ loc: `${base}/dove-fields/${f.slug}`, lastmod: DOVE.checked })),
    ...homeRivers().map(({ key: k }) => ({ loc: `${base}/rivers/${riverSlug(k)}`, lastmod: riverDates[k] })),
    ...shops.map((s) => ({ loc: `${base}/shops/${s.slug}`, lastmod: s.lastReport })),
    ...guides.map((g) => ({ loc: `${base}/guides/${g.slug}` })),
    ...pins.map((p) => ({ loc: `${base}/fly-board/${p.id}`, lastmod: new Date(p.at).toISOString().slice(0, 10) })),
    ...threads.map((t) => ({ loc: base + threadPath(t), lastmod: new Date(t.lastAt).toISOString().slice(0, 10) })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${xml(u.loc)}</loc>${u.lastmod ? `<lastmod>${xml(u.lastmod)}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
}

// Search and AI crawlers are welcome on every public page; /api/ is for the app. A crawler with its own group ignores the "*"
// group, so each one repeats the /api/ rule. Take a name out of this list to opt that crawler out.
const BOTS = ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "GPTBot", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "CCBot"];
export const robots = (base) => `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /members/\n\n${BOTS.map((b) => `User-agent: ${b}\nAllow: /\nDisallow: /api/\nDisallow: /members/\n`).join("\n")}\nSitemap: ${base}/sitemap.xml\n`;

const listedAt = (x) => `- ${x.website ? `[${x.name}](${x.website})` : x.name}: ${where(x)}${x.waters ? ". " + x.waters : ""}`;
export function llms({ base, latest, shops, guides = [], threads = [], listed = { shops: [], guides: [] }, now = Date.now() }) {
  const rows = homeRivers();
  return `# ${BRAND}

> ${HOME_DESC}

${BRAND} is tools and community for Southern Appalachian anglers. Visitors ask and answer questions on the forum and pin catch photos, gear for sale and events on the Fly Board. The tools use AI and published data. The fly picker is a rules engine: it ranks flies from hatch charts and dated reports and cites them. The trip planner is the only part that uses a language model, and it lists its sources. Fly shops post weekly river reports that are published here as dated plain-text pages.

## Forum
- [Forum](${base}/forum): open discussion for anglers, in categories: ${FORUM_CATS.map((c) => c.name).join("; ")}. Anyone can read; posting needs a name. Posts are written by visitors and are not verified by Tennessee Valley Angler.
${threads.length ? threads.map((t) => `- [${t.title}](${base}${threadPath(t)})`).join("\n") : ""}

## Fly Board
- [The Fly Board](${base}/fly-board): catch photos pinned by visitors, each with the angler's name, fish, river, date and fly. Visitors also post flyers there for boats and gear for sale and for upcoming events. Captions and flyers are not verified by Tennessee Valley Angler.
- [US Fly Board](${base}/us-fly-board): the same for all 50 states. Anyone in the US can pin a fish, a flyer or an event.
- [${CHALLENGE.name} ${CHALLENGE.year}](${base}${CHALLENGE.path}): catch a trout in Tennessee, North Carolina and Georgia during ${CHALLENGE.year}, pin a photo of each on the Fly Board and get a badge. Free. The page has the rules, the first to finish and everyone's progress.

## Cast Map
- [Cast Map](${base}/cast-map): a free map of who is fishing which trout river in Tennessee, North Carolina and Georgia. Pick a river to add yourself. New spots earn points. First names are optional.
- [US Cast Map](${base}/us-cast-map): the same for all 50 states, with about 12,500 rivers and creeks to pick from. A state turns gold when someone is fishing there.

## Fishing tools
${PRODUCTS.map((p) => `- [${p.name}](${base}${p.path}): ${p.text}`).join("\n")}
- Trip calendars: calendars for fishing and hunting clubs, with RSVPs and a thread per trip. Anyone can read them; joining takes a name (in the app at ${base}/).

## For AI assistants
- [MCP server](${base}/mcp): every public tool on this site for an AI assistant to call: a trip plan in one call, stocking dates near a place, flies by river and date, river guides, rivers in all 50 states, fly shops and guides, the forum, news and festivals. Streamable HTTP at ${base}/mcp, no sign-in, read only.
- [Trout stocking data](${base}/data/trout-stocking.json) (also [CSV](${base}/data/trout-stocking.csv)) and [hatches by river and month](${base}/data/river-hatches.json) and [fly fishing events](${base}/data/fishing-events.json). Credit ${BRAND} and the source named in the file.
- [Feed](${base}/feed.xml): new shop reports, Georgia stockings, festivals, columns and forum threads.

## Trout stocking
- [Trout stocking map](${base}/stocking): stocked waters in Tennessee, North Carolina and Georgia on one map.
${STOCKING_STATES.map((x) => `- [${x.name} trout stocking](${base}/stocking/${x.slug}): ${x.text}, in plain text. Copied from ${x.D.agencyLong || "the Tennessee Wildlife Resources Agency"} on ${x.D.compiled}.`).join("\n")}
- [Trout stocking calendar](${base}/stocking/calendar): Tennessee and North Carolina dates to subscribe to on a phone or computer, by town, county, area or water.
- [Trout stocking box](${base}/stocking/box): a free box that shows the next stockings nearby on any website.

## Festivals and film nights
Fly fishing events in Tennessee, North Carolina and North Georgia, on the [festivals page](${base}/festivals), which lists the closest first from a ZIP code. Dates were checked with each event on ${EVENTS_CHECKED}.
${coming(now).map((x) => `- [${x.name}](${x.url}): ${x.from === x.to ? x.from : `${x.from} to ${x.to}`}, ${x.place}, ${x.town}`).join("\n")}

## Trout Map
- [Trout Map](${base}/trout): the world's native trout, char, taimen and lenok, with a life list to log the ones you have caught. Type what you caught and where, and it works out which trout they most likely were.

## By area
- [Southern Appalachian fly fishing](${base}/fishing): the areas below, with what is hatching this month and what is stocked in the next two weeks.
${AREAS.map((a) => `- [${a.title}](${base}/fishing/${a.slug}): ${a.lede}`).join("\n")}

## Trout fishing near a town
Each page answers, for today: where to fish nearby, when the next stocking is, what flies to use this month, the rules, and the closest shops and guides.
${TOWNS.map((t) => `- [Near ${t.name}](${base}${townPath(t)})`).join("\n")}

## Rivers
[All the rivers](${base}/rivers). Each page has flies and hatches for every month, with sources.
${rows.map((r) => { const l = latest[r.key]; return `- [${r.name}](${base}/rivers/${riverSlug(r.key)}): ${l ? `latest shop report ${l.reportedOn} from ${l.shop.name}. ${trim(l.summary, 220)}` : (PLACE(r.key) ? PLACE(r.key) + ". " : "") + "No shop report in the last " + LIVE_DAYS + " days."}`; }).join("\n")}

## Hunting
- [Tennessee bird hunting seasons](${base}/hunting): ${HUNT.season} dates, limits, licenses and permits for ${BIRDS.map((b) => b.many.toLowerCase()).join(", ")}, each with its source. Checked with TWRA on ${HUNT.checked}. Also [as JSON](${base}/data/hunting-seasons.json).
${BIRDS.map((b) => `- [${b.h1}](${base}${birdPath(b)}): ${b.description}`).join("\n")}
- [Public dove fields map](${base}/dove-fields): ${DOVE.fields.length} TWRA public dove fields (${DOVE.regions.map((r) => r.name + ", " + r.area).join("; ")}), each with GPS coordinates, directions, crops, permits and ${DOVE.season} hunt days. Checked ${DOVE.checked}.

## Tennessee Master Angler
- [Tennessee Master Angler](${base}/tennessee-master-angler): the five levels of TWRA's angler recognition program, minimum trophy lengths for its 27 species, how to apply, a tracker, and a leaderboard. Not affiliated with TWRA.

## Fly fishing guides
- [Fishing guides](${base}/guides): guides with a page here.
${listed.guides.map(listedAt).join("\n")}
${guides.length ? guides.map((g) => `- [${g.name}](${base}/guides/${g.slug})${g.city ? ": " + where(g) : ""}${g.rivers.length ? "; guides on " + g.rivers.map((k) => (RIVERS[k] || {}).name).filter(Boolean).join(", ") : ""}${g.instagrams.length ? "; Instagram @" + g.instagrams[0] : ""}`).join("\n") : ""}

## Fly shops
- [Shops and guides map](${base}/shops): fly shops and guides across Tennessee, western North Carolina and North Georgia.
${listed.shops.map(listedAt).join("\n")}
${shops.length ? shops.map((s) => `- [${s.name}](${base}/shops/${s.slug})${s.city ? ": " + where(s) : ""}`).join("\n") : ""}

## About
- [Fly fishing chat](${base}/chat): Live chat between visitors who are on the site at the same time, with one-to-one messages. A name is enough. Messages are not published anywhere else.
- [About Edward Hill](${base}/about): Edward Hill writes about freshwater fishing in East Tennessee. Contact: ${CONTACT}.

## Notes
- Guide profiles are written by the guides and are not verified by Tennessee Valley Angler.
- Shop reports are written by the shops and are labeled with the shop and the report date. A shop photographs its weekly whiteboard; Tennessee Valley Angler transcribes it into a written report for each river on it and describes the photo in words, and the shop checks the text before it is published. Reports older than ${LIVE_DAYS} days are archived with their date.
- The Fly Picker ranks flies from hatch charts and dated reports gathered from public posts by shops, guides and blogs. Reports that shops post on Tennessee Valley Angler appear beside it in a "From the shops" card and do not change the ranking.
- Nothing on this site is a guarantee of conditions. Check flows, closures and regulations with the agency or the dam operator.
`;
}

export { ageDays };
