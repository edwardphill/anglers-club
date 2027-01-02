// Assembles public/index.html from src/club.html, the embedded Fly Picker and the Trout Map
// checklist; writes the files the tabs load later (coastlines, stocking schedules); and copies the
// Fly Picker's data and engine where the trip planner's server code can use them.
// Run after editing anything under src/: npm run build
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { homeMaps, usMap } from "./home-map.mjs";
import { applyLocal } from "./fp-local.mjs";
import { mountainRise } from "./mountain-rise.mjs";
import { toolPages } from "./tool-pages.mjs";
import { ANALYTICS_TAG, FONT_TAGS, stamp } from "../lib/analytics.js";
import { homeCards, cardSpans, ASK } from "../lib/hunting.js";
import { BRAND, HOME_TITLE, HOME_DESC, PRODUCTS, OTHER, HIGHLIGHTS, COVERAGE, HERO, TALK, AWAY, STRIP, STRIP_CSS, iconSvg, NAV, INDEPENDENT, orgLd, siteLd, searchTitle } from "../lib/brand.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

// The embedded Fly Picker is generated from its own repo; our additions (data/fp-local.json) are
// applied here so a resync does not drop them. Everything below uses the patched text.
const FP = applyLocal({ scripts: read("src/flypicker/scripts.html"), template: read("src/flypicker/template.html") });

for (const [from, to] of [['"Demo · hatch-chart rules"', '"Hatch charts and reports"'], ["Report links cover Tennessee tailwaters and Maine so far, so this water has none yet.", "We have no dated reports for this water yet."], ["This demo runs the hatch-chart rules in your browser: ", "Picks come from hatch charts and dated reports: "]]) {
  if (FP.scripts.split(from).length !== 2) throw new Error("Fly Picker text changed: " + from);
  FP.scripts = FP.scripts.replace(from, () => to);
}

const trout = {};
new Function("window", read("src/trout-species.js"))(trout);
let page = read("src/club.html");
const swap = (marker, text) => {
  if (page.split(marker).length !== 2) throw new Error(`Expected exactly one ${marker} in src/club.html`);
  page = page.replace(marker, () => text);
};

// The home page's search and share metadata, structured data, and a crawlable copy of what the app shows (crawlers that
// don't run JavaScript see only this; the app removes it once it has drawn the home page). Where the site lives: SITE_URL,
// else Vercel's production address, else the known address, so a preview deploy still points search engines at production.
const E = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SITE = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : "https://angler-club.vercel.app")).replace(/\/+$/, "");
const homeLd = { "@context": "https://schema.org", "@graph": [orgLd(SITE), siteLd(SITE),
  { "@type": "WebApplication", "@id": SITE + "/#app", name: BRAND, url: SITE + "/", description: HOME_DESC, applicationCategory: "SportsApplication", operatingSystem: "Any (web browser)",
    featureList: [...PRODUCTS.map((p) => p.name), "Trip calendars for fishing and hunting clubs", "Trout stocking schedule map", "Trout species life list", "Public Tennessee dove field map", "Tennessee bird hunting seasons", "Fishing forum", "Fly Board: catch photos, gear for sale and events"], publisher: { "@id": SITE + "/#org" } }] };
const seoHeadFor = (path, title, desc, data) => `<meta name="description" content="${E(desc)}">
<link rel="canonical" href="${E(SITE + path)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="alternate" type="application/atom+xml" title="${E(BRAND)}" href="/feed.xml">${path === "/" ? '<link rel="service-doc" href="/mcp">' : path === "/stocking" ? '<link rel="alternate" type="application/json" href="/data/trout-stocking.json"><link rel="alternate" type="text/csv" href="/data/trout-stocking.csv">' : ""}
<meta property="og:type" content="website"><meta property="og:site_name" content="${E(BRAND)}"><meta property="og:locale" content="en_US"><meta property="og:title" content="${E(title)}"><meta property="og:description" content="${E(desc)}"><meta property="og:url" content="${E(SITE + path)}">
<meta property="og:image" content="${E(SITE)}/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${E(BRAND)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${E(title)}"><meta name="twitter:description" content="${E(desc)}">
<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
const seoHead = seoHeadFor("/", HOME_TITLE, HOME_DESC, homeLd);
const seoStatic = `<section id="seo-static" class="home">
    ${HERO}
    ${COVERAGE}
    ${TALK}
    ${STRIP}
    <ul class="top-grid">${HIGHLIGHTS.map((h) => `<li><a class="top" style="--tc:${h.c}${h.ink ? ";--ti:" + h.ink : ""}" href="${h.path}"><span class="top-t">${E(h.name)}</span><span class="top-d">${E(h.text)}</span>${iconSvg(h.path)}</a></li>`).join("")}</ul>
    ${AWAY}
    <section class="home-sec"><h2 class="home-h">More about the tools</h2>
      <ul class="tools-grid">${PRODUCTS.filter((p) => !p.quiet).map((p, i) => `<li><a class="tool" href="${p.path}"><span class="tool-n">${String(i + 1).padStart(2, "0")}</span><span class="tool-t">${E(p.name)}</span><span class="tool-d">${E(p.text)}</span></a></li>`).join("")}</ul>
      <p class="hint">Also: ${OTHER.filter((o) => !o.quiet && !o.offHome).map((o) => `<a href="${o.path}">${E(o.name)}</a>`).join(" · ")}</p>
    </section>
  </section>`;
swap("/*HIGHLIGHTS*/[]", JSON.stringify(HIGHLIGHTS.map((h) => ({ ...h, icon: iconSvg(h.path) }))));
swap("/*COVERAGE*/\"\"", JSON.stringify(COVERAGE));
swap("/*HUNT_CARDS*/", homeCards().map((c) => "  " + JSON.stringify(c) + ",").join("\n"));
swap("/*HUNT_ASK*/\"\"", JSON.stringify(ASK));
swap("/*HUNT_SPANS*/{ birds: {}, gaps: {}, year: [] }", JSON.stringify(cardSpans()));
swap("/*HERO*/\"\"", JSON.stringify(HERO));
swap("/*TALK*/\"\"", JSON.stringify(TALK));
swap("/*AWAY*/\"\"", JSON.stringify(AWAY));
swap("/*STRIP*/\"\"", JSON.stringify(STRIP));
swap("/*STRIP_CSS*/", STRIP_CSS);
swap("<!--SEO_HEAD-->", seoHead);
swap("<!--FONT_TAGS-->", FONT_TAGS);
swap("<!--NAV-->", NAV.map(([h, t]) => `<a href="${h}">${E(t)}</a>`).join(" "));
swap("<!--INDEPENDENT-->", E(INDEPENDENT));
swap("<!--SEO_STATIC-->", seoStatic);
swap("<!--RISE-->", mountainRise(read("public/ridge.svg")));
// The Fly Picker goes in a file of its own that loads the first time it is opened, so the pages that don't use it don't carry it.
// A file's address ends in a hash of its contents: browsers can keep it, and fetch it again only when it changes.
const vsrc = (name, text) => { writeFileSync(join(root, "public", name), text); return `/${name}?v=${createHash("sha256").update(text).digest("hex").slice(0, 10)}`; };
const inner = (html, tag) => { const all = [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1].trim()); if (!all.length) throw new Error(`No <${tag}> in the Fly Picker`); return all; };
const fpData = JSON.parse(/^const DATA = (.*?);?\s*$/m.exec(FP.scripts)[1]);
mkdirSync(join(root, "public"), { recursive: true });
const fpSrc = vsrc("fp.js", "// The Fly Picker. Generated by npm run build from src/flypicker/ and data/fp-local.json.\n" + inner(FP.scripts, "script").join("\n") +
  "\nwindow.FP_TEMPLATE = " + JSON.stringify(inner(FP.template, "template")[0]) + ";\n");
swap("/*FP_RIVERS*/{}", JSON.stringify(Object.fromEntries(Object.entries(fpData.rivers).map(([k, r]) => [k, { name: r.name, region: r.region }]))));
swap("/*FP_SRC*/", fpSrc);
// Species illustrations: trout-art/<species-id>.png (or .jpg, .webp, .svg) replaces the generic
// trout on that species' card. Files are copied to public/trout-art/.
const artDir = join(root, "trout-art"), art = {};
if (existsSync(artDir)) {
  mkdirSync(join(root, "public/trout-art"), { recursive: true });
  for (const f of readdirSync(artDir).sort()) {
    const m = /^([a-z0-9-]+)\.(png|jpe?g|webp|svg)$/i.exec(f);
    if (!m) continue;
    copyFileSync(join(artDir, f), join(root, "public/trout-art", f));
    art[m[1].toLowerCase()] = "/trout-art/" + f;
  }
}
// Dam generation schedules (data/generation.json) are linked from trips, the Stocking tab and the
// trip planner.
swap("/*PAN_ZOOM*/", read("src/pan-zoom.js").trimEnd());
swap("/*STOCKING_GA*/", read("src/stocking-ga.js").trimEnd());
swap("/*SHOPS_UI*/", read("src/shops-ui.js").trimEnd());
swap("/*WAITLIST_UI*/", read("src/waitlist-ui.js").trimEnd());
swap("/*TROUT_CHAT*/", read("src/trout-chat.js").trimEnd());
const APP_START = "<script>\n" + read("src/trout-species.js").slice(0, 60);
swap("<!--TROUT_SPECIES-->", "<script>\n" + read("src/trout-species.js").trimEnd() +
  "\nwindow.TROUT_ART = " + JSON.stringify(art) + ";\nwindow.GENERATION = " +
  JSON.stringify(JSON.parse(read("data/generation.json"))) + ";\n</script>");

// Everything through the first </style> belongs in <head>; the rest is the body.
const cut = page.indexOf("</style>") + "</style>".length;
const head = page.slice(0, cut);
let body = page.slice(cut).trim();
// The app's own script (with the trout checklist it reads) is a file too, run from the same spot, so a page is mostly its words.
const at = body.indexOf(APP_START);
if (at < 0 || !body.endsWith("</script>")) throw new Error("Couldn't find the app's script at the end of src/club.html");
const appSrc = vsrc("app.js", "// The app. Generated by npm run build from src/club.html and the files it names.\n" + inner(body.slice(at), "script").join("\n") + "\n");
body = body.slice(0, at) + `<script src="${appSrc}"></script>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#F6F8F6">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}[hidden]{display:none!important}img{max-width:100%}</style>
<link rel="preload" href="${appSrc}" as="script">
${ANALYTICS_TAG}
${head.trim()}
</head>
<body>
${body}
</body>
</html>
`;

mkdirSync(join(root, "public"), { recursive: true });
writeFileSync(join(root, "public/index.html"), stamp(html));
// /stocking, /picker and /trout are the same app, but each is its own page to a search engine: its own title, description,
// canonical address and structured data, and its own words for a reader that doesn't run JavaScript. vercel.json sends each
// address to its file. They are built on every deploy and not kept in git.
for (const t of toolPages({ E, SITE, species: trout.TROUT_SPECIES })) {
  let h = html;
  for (const [from, to] of [[`<title>${E(searchTitle(HOME_TITLE))}</title>`, `<title>${E(searchTitle(t.title))}</title>`], [seoHead, seoHeadFor(t.path, t.title, t.desc, t.ld)], [seoStatic, t.html]]) {
    if (h.split(from).length !== 2) throw new Error(`Couldn't make ${t.path}: expected one ${from.slice(0, 40)}`);
    h = h.replace(from, () => to);
  }
  // The Fly Picker's own page has it ready before the app draws, so nothing jumps.
  if (t.path === "/picker") h = h.replace('<link rel="preload"', () => `<link rel="preload" href="${fpSrc}" as="script">\n<link rel="preload"`).replace(`<script src="${appSrc}">`, () => `<script src="${fpSrc}"></script>\n<script src="${appSrc}">`);
  writeFileSync(join(root, `public${t.path}.html`), stamp(h));
}
// Google Analytics: only a production build carries the measurement ID, so previews and local runs don't count as visits.
const gaId = process.env.VERCEL_ENV === "production" ? String(process.env.GA_MEASUREMENT_ID || "").trim() : "";
if (gaId && !/^G-[A-Z0-9]+$/.test(gaId)) throw new Error("GA_MEASUREMENT_ID should look like G-XXXXXXXXXX");
writeFileSync(join(root, "public/analytics.js"), read("src/analytics.js").replace("__GA_ID__", () => gaId));
// The Trout Map's coastlines load with that tab, not with the page.
copyFileSync(join(root, "src/trout-land.js"), join(root, "public/trout-land.js"));
// The drawn map: its own file, because the shops page uses it too and the app only needs it on the Stocking tab.
const cover = homeMaps(JSON.parse(read("data/map-base.json")), readFileSync(join(root, "public/fonts/libre-caslon-text.woff2")).toString("base64"));
for (const k in cover) writeFileSync(join(root, k === "cast" ? "public/cast-map-base.svg" : `public/coverage-${k}.svg`), cover[k]);
writeFileSync(join(root, "public/drawn-map.js"), "// Generated by npm run build from src/pan-zoom.js, src/drawn-map.js and data/map-base.json.\n" +
  `window.DrawnMap = (() => {\n${read("src/pan-zoom.js")}const MAP_BASE = ${read("data/map-base.json").trim()};\n${read("src/drawn-map.js")}return DrawnMap;\n})();\n`);
// The US Cast Map's country.
writeFileSync(join(root, "public/us-map.js"), "// Generated by npm run build from src/us-map.js, lib/us-proj.js and data/us-map.json.\n" +
  `window.USMap = (() => {\n${read("lib/us-proj.js").replace("export function", "function")}const US_BASE = ${read("data/us-map.json").trim()};\n${read("src/us-map.js")}return USMap;\n})();\n`);
writeFileSync(join(root, "public/us-map-base.svg"), usMap(JSON.parse(read("data/us-map.json"))));
// The Stocking tab's schedule loads with that tab too. data/stocking-tn.json is the source; the
// trip planner reads the same file on the server.
writeFileSync(join(root, "public/stocking-tn.js"),
  "// Tennessee trout stocking schedule (TWRA). Generated from data/stocking-tn.json by npm run build.\n" +
  "window.STOCKING = " + read("data/stocking-tn.json").trim() + ";\n");
// North Carolina's Delayed Harvest dates load when that switch is first used.
writeFileSync(join(root, "public/stocking-nc.js"),
  "// North Carolina Delayed Harvest stocking dates (NCWRC). Generated from data/stocking-nc.json by npm run build.\n" +
  "window.STOCKING_NC = " + JSON.stringify(JSON.parse(read("data/stocking-nc.json"))) + ";\n");
// Georgia's frequency sheet loads when the Georgia switch is first used.
writeFileSync(join(root, "public/stocking-ga.js"),
  "// Georgia trout stocking frequencies (Georgia WRD). Generated from data/stocking-ga.json by npm run build.\n" +
  "window.STOCKING_GA = " + JSON.stringify(JSON.parse(read("data/stocking-ga.json"))) + ";\n");

// The Trout Map's leaderboard counts species on the server, so it needs to know which ones are on the checklist and which count.
const ids = (rows) => "new Set(" + JSON.stringify(rows.map((r) => r[0])) + ")";
writeFileSync(join(root, "lib/trout-ids.js"), "// Generated by npm run build from src/trout-species.js. SPECIES is every entry; COUNTED leaves out forms and optional ones; LIST is [id, name, scientific name, range].\n" +
  `export const SPECIES = ${ids(trout.TROUT_SPECIES)};\nexport const COUNTED = ${ids(trout.TROUT_SPECIES.filter((r) => !r[8]))};\n` +
  `export const LIST = ${JSON.stringify(trout.TROUT_SPECIES.map((r) => [r[0], r[1] + (r[8] === "f" ? " (form)" : ""), r[2], r[3]]))};\n`);

// The trip planner runs the Fly Picker's engine on the server: copy its data and engine out of
// the embedded Fly Picker so the two never drift apart.
const fp = FP.scripts;
const dataLine = fp.split("\n").find((l) => l.startsWith("const DATA = "));
if (!dataLine) throw new Error("Fly Picker data not found in src/flypicker/scripts.html");
writeFileSync(join(root, "data/flypicker.json"), dataLine.slice("const DATA = ".length).replace(/;\s*$/, "") + "\n");
const e0 = fp.indexOf("const FP = (() => {"), e1 = fp.indexOf("module.exports = FP;");
if (e0 < 0 || e1 < 0) throw new Error("Fly Picker engine not found in src/flypicker/scripts.html");
writeFileSync(join(root, "lib/fp-engine.cjs"),
  "// The Fly Picker's engine, copied from src/flypicker/scripts.html by npm run build. Do not edit.\n" +
  "/* eslint-disable */\nconst DATA = require(\"../data/flypicker.json\");\n" + fp.slice(e0, e1) + "module.exports = FP;\n");
// The privacy page and the "page not found" page wear the same header and footer as the rest of the site.
const { layout } = await import("../lib/pages.js");
writeFileSync(join(root, "public/privacy.html"), layout({ base: SITE, path: "/privacy", title: "Privacy | Tennessee Valley Angler", description: "What Tennessee Valley Angler, Roadkill and Tremor collect, why, and how to have it deleted.",
  body: read("src/privacy.html"), note: "", head: "<style>main li{margin:0 0 10px}</style>" }));
writeFileSync(join(root, "public/404.html"), layout({ base: SITE, path: "/", noindex: true, title: "Page not found | Tennessee Valley Angler", description: "That page isn't here.", note: "",
  body: `<h1>That page isn't here</h1><p class="muted">The link may be old, or the post may have been taken down.</p><p><a class="cta" href="/">Go to the home page</a></p>` }));
console.log(`public/index.html: ${(html.length / 1024).toFixed(0)} KB`);
