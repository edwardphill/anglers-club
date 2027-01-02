// The product pages (AI fly fishing picker, trip planner, river report tool, fly shop discoverability), the home page's search metadata, and the
// site-wide discoverability files. These pages need no database. Run: node tests/landing.test.mjs
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = (await import("../api/page.js")).default;
const { robots, llms, sitemap, NAV } = await import("../lib/pages.js");
const { BRAND, PRODUCTS, HOME_DESC, HOME_TITLE, searchTitle } = await import("../lib/brand.js");

const call = (query) => new Promise((resolve) => {
  const headers = {};
  const res = { statusCode: 200, setHeader(k, v) { headers[k.toLowerCase()] = v; }, end(body) { resolve({ status: this.statusCode, body, headers }); } };
  page({ method: "GET", query, headers: { host: "test.example", "x-forwarded-proto": "https" } }, res);
});
const base = "https://test.example";
const ld = (html) => JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
let n = 0; const ok = (label) => { n++; console.log("ok", n, label); };

const pages = [["tripplanner", "/trip-planner", "Trip Planner"], ["rivertool", "/river-report-tool", "River Report Tool"], ["forshops", "/for-shops", "Fly Shop AI Discoverability"]];
for (const [kind, path, h1] of pages) {
  const r = await call({ kind }); assert.equal(r.status, 200, kind);
  const h = r.body;
  assert.ok(h.includes(`<h1>${h1}</h1>`), "h1 names the product in the words people search");
  assert.equal((h.match(/<h1>/g) || []).length, 1, "one h1");
  assert.ok(h.includes(`<link rel="canonical" href="${base}${path}">`));
  assert.ok(h.includes("index,follow"));
  assert.match(h, /<title>[^<]{14,58}\| (Tennessee Valley Angler|TVAngler)<\/title>/);
  const d = /<meta name="description" content="([^"]+)"/.exec(h)[1]; assert.ok(d.length >= 90 && d.length <= 175, `description length ${d.length}`);
  assert.equal((h.match(/<meta name="description"/g) || []).length, 1);
  assert.ok(h.includes(`<meta property="og:image" content="${base}/og.png">`) && h.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(h.includes('<link rel="icon" href="/favicon.svg"'));
  const g = ld(h)["@graph"]; const types = g.map((x) => x["@type"]);
  assert.ok(types.includes("Organization") && types.includes("WebSite") && types.includes("WebPage") && types.includes("FAQPage"), types.join());
  const faq = g.find((x) => x["@type"] === "FAQPage"); assert.ok(faq.mainEntity.length >= 4);
  for (const q of faq.mainEntity) assert.ok(h.includes(`<h3>${q.name.replace(/&/g, "&amp;").replace(/'/g, "&#39;")}</h3>`), "every FAQ in the JSON-LD is on the page as text: " + q.name);
  assert.ok(!/<[a-z]/i.test(faq.mainEntity.map((q) => q.acceptedAnswer.text).join("")), "FAQ answers in JSON-LD are plain text");
  assert.ok(!/\bundefined\b|\[object/.test(h), "no template leftovers");
  assert.ok(PRODUCTS.filter((p) => !p.quiet).every((p) => h.includes(`href="${p.path}"`)), "every product page links to every product page (footer)");
}
ok("each product page has one h1 in the searched words, a canonical, a title and description of sane length, Open Graph and Twitter cards, a favicon, and Organization, WebSite, WebPage and FAQPage data that matches the text");

let h = (await call({ kind: "tripplanner" })).body;
assert.ok(/Tennessee stocking comes from the state.s dated schedule/.test(h.replace(/&#39;/g, "'")) && /Dam generation covers Tennessee only/.test(h) && /Yes\. Check flows/.test(h), "states its limits");
assert.ok(h.includes('href="/guides"') && h.includes('href="/picker"'));
assert.ok(!/Claude|Anthropic|OpenAI|GPT/.test(h), "doesn't name a model vendor");
ok("the trip planner page states its limits (stocking in Tennessee and Georgia, generation in Tennessee, can be wrong), links guides and the picker, and names no model vendor");

// The way into the tool comes first: a launch card right under each explainer page's title.
for (const [kind, href] of [["tripplanner", "/plan"], ["rivertool", "/my-shop"], ["clubs", "/#start"], ["forshops", "/my-shop"]]) {
  const hh = (await call({ kind })).body;
  assert.ok(new RegExp(`</h1>\\s*<p class="lede">[^<]*</p>\\s*<div class="launch"><a class="cta" href="${href.replace(/[/#]/g, (c) => "\\" + c)}">Open|</h1>\\s*<p class="lede">[^<]*</p>\\s*<div class="launch"><a class="cta" href="${href.replace(/[/#]/g, (c) => "\\" + c)}">Start`).test(hh), kind + " has the launch card right under the title and its one sentence, for " + href);
}
ok("every explainer page opens with a launch card that goes to the tool itself (the picker, the planner, the shop panel, a new club)");

h = (await call({ kind: "rivertool" })).body;
assert.ok(/photograph/i.test(h) && /read writing in a photo/.test(h) && /up to six/.test(h) && /checks every report before it goes live/.test(h), "says what it does, why words matter and who checks");
assert.ok(/misread a number/.test(h) && /Is this your shop/.test(h) && h.includes("10 days"), "states its limits");
assert.ok(!h.includes("Rivers it covers") && !h.includes("Androscoggin"), "no list of rivers");
assert.ok(h.includes('href="/for-shops"') && h.includes('href="/shops"'));
assert.ok(ld(h)["@graph"].some((x) => x["@type"] === "SoftwareApplication" && x.featureList.length >= 4));
assert.ok(!/Claude|Anthropic|OpenAI|GPT/.test(h), "names no model vendor");
ok("the river report tool page says what the tool does and why the photo is turned into words, says the shop checks every report and that it can misread a number, and links the shop pages");

h = (await call({ kind: "forshops" })).body;
assert.ok(h.includes('href="/river-report-tool"'), "the discoverability page links to the tool");
assert.ok(/guarantee/i.test(h) && /Is this your shop\?/i.test(h) && h.includes('href="/llms.txt"') && h.includes('href="/shops"'));
assert.ok(h.includes("10 days"), "the 10-day window matches LIVE_DAYS");
assert.ok(ld(h)["@graph"].some((x) => x["@type"] === "Service"));
ok("the shop page promises no AI recommendations, says shops join Is this your shop, states the 10-day window, and carries Service data");

// ---- site-wide files ----
const rb = robots(base);
for (const bot of ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "PerplexityBot", "Google-Extended", "Googlebot"]) assert.ok(rb.includes(`User-agent: ${bot}\nAllow: /\nDisallow: /api/`), bot);
assert.ok(rb.includes("User-agent: *\nAllow: /\nDisallow: /api/") && rb.includes(`Sitemap: ${base}/sitemap.xml`));
ok("robots.txt names the search and AI crawlers, each with the /api/ rule repeated (a named group ignores the * group), and points at the sitemap");

const sm = sitemap({ base, shops: [], guides: [], riverDates: {} });
for (const p of ["/", "/picker", "/trip-planner", "/river-report-tool", "/for-shops"]) assert.ok(sm.includes(`<loc>${base}${p}</loc>`), p);
assert.ok(/<loc>https:\/\/test\.example\/picker<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sm));
ok("the sitemap lists the home page and the product pages with a lastmod");

const lt = llms({ base, latest: {}, shops: [], guides: [] });
assert.ok(lt.startsWith("# Tennessee Valley Angler\n\n> ") && lt.includes(HOME_DESC));
for (const p of PRODUCTS) assert.ok(lt.includes(`[${p.name}](${base}${p.path})`), p.name);
assert.ok(/The fly picker is a rules engine/.test(lt) && /Nothing on this site is a guarantee/.test(lt));
assert.ok(lt.includes("## Fishing tools") && lt.includes("## Hunting") && /transcribes it into a written report for each river/.test(lt));
ok("llms.txt leads with the one-line description, lists the products with links under fishing and hunting, and says what is and isn't a language model");

assert.deepEqual(NAV.slice(0, 4).map((x) => x[0]), ["/forum", "/fly-board", "/cast-map", "/stocking"]);   // the header opens the tools themselves
ok("the site header leads with the places people meet, then stocking");

// ---- the About page ----
h = (await call({ kind: "about" })).body;
assert.ok(h.includes("<h1>About Edward Hill</h1>") && h.includes(`<link rel="canonical" href="${base}/about">`) && h.includes("mailto:edward@tvangler.com") && !/@gmail/.test(h));
assert.ok(h.includes("<h2>From Edward’s first column in the Chattanooga Times Free Press</h2>") && !/Thank you for your time|It is a privilege/.test(h), "a header says what the text is");
assert.ok(/Boatsetter/.test(h) && !/guided-trips/.test(h) && /timesfreepress\.com/.test(h), "names the day job, doesn't call Edward a guide, and links the column");
for (const p of (await import("../lib/about.js")).WORDS) assert.ok(h.includes(`<p>${p.replace(/"/g, "&quot;").replace(/'/g, "&#39;")}</p>`), p.slice(0, 40));
const ag = ld(h)["@graph"], who = ag.find((x) => x["@type"] === "Person"); assert.equal(who.name, "Edward Hill"); assert.equal(ag.find((x) => x["@type"] === "Organization").founder["@id"], who["@id"]);
assert.ok(sm.includes(`<loc>${base}/about</loc>`) && lt.includes(`(${base}/about)`) && h.includes('<a href="/about">About</a>'));
ok("the About page names who runs the site, discloses the day job, gives the site's own address, and is in the footer, sitemap and llms.txt");

// ---- the home page ----
const homeHtml = readFileSync(new URL("../public/index.html", import.meta.url), "utf8"), appJs = readFileSync(new URL("../public/app.js", import.meta.url), "utf8"), home = homeHtml + appJs;
assert.ok(home.includes(`<title>${searchTitle(HOME_TITLE)}</title>`));
assert.equal(searchTitle(HOME_TITLE), "Trout fishing in Tennessee, North Carolina and Georgia | TVAngler"); assert.equal(searchTitle("Fly shops | " + BRAND), "Fly shops | " + BRAND);
// The app and the Fly Picker are files of their own, so the page itself stays small.
assert.ok(homeHtml.length < 120000, "index.html is " + homeHtml.length + " bytes"); assert.ok(!homeHtml.includes("const DATA = ") && !appJs.includes("const DATA = "), "the Fly Picker loads when it is opened");
for (const f of ["app", "fp"]) { const src = readFileSync(new URL(`../public/${f}.js`, import.meta.url)), v = createHash("sha256").update(src).digest("hex").slice(0, 10); assert.ok(home.includes(`"/${f}.js?v=${v}"`), `${f}.js is the file the page asks for: run npm run build`); }
assert.equal((home.match(/<meta name="description"/g) || []).length, 1, "one description");
assert.equal((home.match(/rel="canonical"/g) || []).length, 1);
assert.ok(/<link rel="canonical" href="https:\/\/[^"]+\/">/.test(home));
assert.ok(home.includes('<meta property="og:image" content="https://') && home.includes('rel="apple-touch-icon"'));
const hg = ld(home)["@graph"]; assert.ok(hg.some((x) => x["@type"] === "WebApplication" && x.featureList.includes("Fly Picker")));
assert.ok(home.includes('<section id="seo-static"') && PRODUCTS.filter((p) => !p.quiet).every((p) => home.includes(`<a class="tool" href="${p.path}">`)), "crawlable copy of the home page, with links to each product page");
assert.ok(home.includes('$("#seo-static")') && home.includes("s.remove()"), "the app removes the static copy once it has drawn");
assert.ok(!/SEO_HEAD|SEO_STATIC|Cinzel|Garamond/.test(home));
ok("the home page has the title, one description, a canonical, Open Graph image, WebApplication data, and a crawlable list of the products that the app removes on boot");

const TOOLS_SRC = /const TOOLS = \[(.*?)\n\];/s.exec(home)[1];
const toolGroup = (name) => (new RegExp(`\\{ group: "(\\w+)", name: "${name}"`).exec(TOOLS_SRC) || [])[1];
assert.equal(toolGroup("Public TN Dove Fields"), "hunting"); assert.equal(toolGroup("TN Grouse Map"), "hunting");
for (const n of ["Fly Picker", "Trip Planner", "Trout Map", "Fly Shops and Guides"]) assert.equal(toolGroup(n), "fishing", n);
assert.equal(toolGroup("River Reports"), "soon");
assert.equal(toolGroup("River Report Tool"), "shops"); assert.ok(!/logbook/i.test(TOOLS_SRC));
assert.ok(home.includes('[["fishing", "community", "shops", "soon"], "More tools"'), "one row of four, and what isn't ready goes last in it");
{
  const top = await import("../lib/brand.js"), listed = new Set(top.HIGHLIGHTS.map((h) => h.name));
  const lone = ["Trip Planner", "Club Calendar", "River Report Tool", "River Reports"];
  assert.ok(lone.every((n) => toolGroup(n) && !listed.has(n)), "the four cards of that row are the ones the top of the page doesn't show");
}
assert.ok(home.includes('"Tennessee hunting"') && /\.tool:hover\{background:var\(--tc\)/.test(home), "two sections, and a selected card fills with its own color");
assert.equal(toolGroup("Forum"), "community"); assert.equal(toolGroup("Club Calendar"), "community");
assert.ok(!/group: "clubs"/.test(TOOLS_SRC) && home.indexOf('"Find your club"') < home.indexOf('sections("hunting")') && home.indexOf('], "More tools"') < home.indexOf('], "Tennessee hunting"'), "clubs come before hunting");
assert.ok(JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).redirects.some((r) => r.source === "/fly-picker" && r.destination === "/picker"));
assert.ok(JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")).redirects.some((r) => r.source === "/ai-fly-guide" && r.destination === "/trip-planner" && r.permanent), "the old trip planner address redirects for good");
ok("the home page splits the tools into fishing and hunting (dove and grouse under hunting), puts everything else in one row under More tools, and fills a selected card with its own color");

const { HIGHLIGHTS } = await import("../lib/brand.js");
assert.deepEqual(HIGHLIGHTS.map((x) => x.name), ["Forum", "Fly Board", "Trout Stocking", "Fly Picker", "Shops & Guides", "Trout Map", "Festivals", "News", "Master Angler", "Chat"]);
assert.ok(HIGHLIGHTS.every((x) => home.includes(`href="${x.path}"><span class="top-t">${x.name.replace("&", "&amp;")}<`)) && home.includes("const TOP = [{"), "the static copy and the app both lead with the most useful tools: run npm run build");
ok("the home page leads with the six most useful tools");
assert.ok(HIGHLIGHTS.length % 2 === 0 && home.includes(".top-grid{grid-template-columns:1fr 1fr;gap:9px}.top{"), "and whole rows of two on a phone, with no card stretched or left alone");
assert.ok(HIGHLIGHTS.length % 5 === 0 && home.includes("grid-template-columns:repeat(5,1fr)"), "the home page cards fill whole rows on a computer: after adding or removing one, change .top-grid's columns in src/club.html");
for (const across of [5, 2]) HIGHLIGHTS.forEach((x, i) => { for (const j of [(i + 1) % across ? i + 1 : -1, i + across]) if (HIGHLIGHTS[j]) assert.notEqual(x.c, HIGHLIGHTS[j].c, `${x.name} and ${HIGHLIGHTS[j].name} touch and share a color, ${across} across`); });
ok("the cards fill whole rows, and no two that touch share a color");
{
  const { AWAY, AWAY_TOOLS } = await import("../lib/brand.js");
  assert.deepEqual(AWAY_TOOLS.map((t) => t.path), ["/picker", "/clubs", "/forum", "/trout"], "four, so the row is full");
  assert.ok(home.includes(AWAY) && home.includes("topTools() + AWAY"), "in the page from the start and in the app: run npm run build");
  assert.ok(AWAY.includes('href="/us-cast-map"'), "the US Cast Map is there too");
  assert.ok(AWAY.includes('href="/us-fly-board"') && home.includes("us.innerHTML = (r.us"), "and the US Fly Board, with its newest photos");
  assert.ok(/anywhere in the US/.test(AWAY_TOOLS[0].text) && !/\bTVA\b/.test(AWAY), "the Fly Picker claims the US and no more");
  ok("people outside the area get a row of the four tools that work where they are");
}
assert.ok(home.includes('src="/ridge.svg"') && readFileSync(new URL("../public/ridge.svg", import.meta.url), "utf8").startsWith("<svg"));
ok("the home page has the Le Conte skyline under the logo");
assert.equal((home.match(/<svg class="r\d"/g) || []).length, 5, "the rising mountain has the ridge's five bands");
assert.ok(home.includes('<div class="rise" aria-hidden="true">') && home.indexOf('class="rise"') > home.indexOf("</main>"), "it comes after the page's content and screen readers skip it");
assert.ok(home.includes("prefers-reduced-motion:no-preference){\n.rise{view-timeline"), "it only moves for people who haven't asked for less motion");
assert.match(readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8"), /<\/header>\n<img class="ridge" src="\/ridge\.svg"/);
ok("the other pages carry the skyline under their header too");

{
  const rise = readFileSync(new URL("../public/rise.js", import.meta.url), "utf8");
  assert.ok(/src="\/rise\.js[^"]*" defer/.test(home), "the home page has the trout by its title");
  assert.match(readFileSync(new URL("../public/privacy.html", import.meta.url), "utf8"), /src="\/rise\.js/, "and so do the other pages");
  assert.ok(rise.includes('setAttribute("aria-hidden", "true")') && rise.includes('ORDER = ["brook",') && /turn = atHome\(\) \? 0/.test(rise), "screen readers skip it, and the native brook trout is first on the home page");
  assert.ok(rise.indexOf("prefers-reduced-motion:reduce") < rise.indexOf("requestAnimationFrame"), "nothing moves for people who ask for less motion");
  ok("a trout rises beside the home page title");
}

const png = readFileSync(new URL("../public/og.png", import.meta.url));
assert.equal(png.readUInt32BE(16), 1200); assert.equal(png.readUInt32BE(20), 630);
assert.ok(readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8").includes("<svg"));
ok("the share image is 1200 by 630 and the favicon is there");

console.log(`\nAll ${n} checks passed.`);
