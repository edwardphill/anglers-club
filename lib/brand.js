// One place for the product name and the words the home page, the public pages and the app all use,
// so a rename or a rewording is a one-file change. Used by lib/pages.js, lib/landing.js and scripts/build.mjs.
export const BRAND = "Tennessee Valley Angler";
export const HOME_TITLE = "Trout fishing in Tennessee, North Carolina and Georgia | Tennessee Valley Angler";
export const HOME_DESC = "Trout and fly fishing in Tennessee, western North Carolina and North Georgia: stocking maps and dates, flies for your river, fly shops, guides and a forum.";
// The name shares a valley, and three initials, with a federal agency, so every page says whose site this isn't,
// and the site never calls itself by the initials alone.
export const INDEPENDENT = "Not affiliated with the Tennessee Valley Authority. Tennessee Valley Angler is an independent site.";
// Where shops, guides and anyone else can write to the people who run the site.
export const CONTACT = "edward@tvangler.com";
export const TAGLINE = "Hub for all things you need as a Southern Appalachian angler";
// The words at the top of the home page, and the first links under the map: what people here are asking and catching.
export const HERO = `<section class="hero"><h2>${TAGLINE}</h2><a class="hero-us" href="#away">Plus a few things for fly anglers all over the US</a><p>Ask a question, answer one, or pin a photo of your fish. A hub for water, stocking, guides, shops, flies and news, with links to the major thinkers and doers in Southern fly fishing.</p></section>`;
// The app fills the lists (latestHtml in src/club.html); the headings and buttons are in the page from the start, so nothing moves.
export const TALK = `<section class="talk" data-area="home_talk" aria-label="From the forum and the Fly Board"><div class="talk-f"><div class="talk-h"><h2 class="home-h">On the forum</h2><a href="/forum">All threads</a></div><div class="talk-list" id="talk-list"></div><a class="btn primary" href="/forum?new=1">Ask a question</a></div><div class="talk-b"><div class="talk-h"><h2 class="home-h">On the Fly Board</h2><a href="/fly-board">See the board</a></div><div class="talk-pins" id="talk-pins"></div><a class="btn ghost" href="/fly-board">Pin a photo</a></div></section>`;
// The yearly challenge (lib/challenge.js): its year, its page, and the strip that points to it on the home page and the
// Fly Board. `prize` is a line about what the first to finish wins besides the gold badge; blank means the badge and the name on the page.
export const CHALLENGE = { year: 2027, path: "/three-state-trout", name: "Three-State Trout Challenge", prize: "" };
export const STRIP = `<a class="ts-strip" data-area="challenge_strip" href="${CHALLENGE.path}"><img src="/challenge/badge-${CHALLENGE.year}.svg" width="64" height="64" alt=""><span><b>${CHALLENGE.name} ${CHALLENGE.year}</b><span>Catch a trout in TN, NC and GA, pin all three on the Fly Board and get the badge.</span></span></a>`;
export const STRIP_CSS = `.ts-strip{display:flex;align-items:center;gap:14px;background:#0F3D2E;color:#fff;border-radius:12px;padding:10px 16px 10px 12px;margin:0 0 16px;text-decoration:none;line-height:1.35}.ts-strip img{flex:none;width:64px;height:64px}.ts-strip b,.ts-strip span span{display:block}.ts-strip b{font-weight:600;text-wrap:balance;font-size:1.08rem}.ts-strip span span{font-size:.94rem}.ts-strip:hover b{text-decoration:underline;text-underline-offset:3px}.ts-strip:focus-visible{outline:3px solid #DB7B32;outline-offset:2px}`;
export const challengeStrip = (day) => (day <= `${CHALLENGE.year}-12-31` ? `<style>${STRIP_CSS}</style>${STRIP}` : "");
export const LANDING_UPDATED = "2026-12-31"; // bump when a product page changes: it is the sitemap lastmod

// The tools, in the order the home page and the footers list them. `path` is a public page; `app` marks a tool that
// lives inside a club in the app and has no page of its own. `quiet` keeps its page but leaves it out of the footers.
export const PRODUCTS = [
  { name: "Fly Picker", short: "Fly Picker", path: "/picker", text: "Ranks flies for your river and date using hatch charts and local reports." },
  { name: "Trip Planner", quiet: true, short: "Trip Planner", path: "/trip-planner", text: "Ask where and when to fish. It checks hatches, stocking, dam schedules, weather and recent reports, and shows you where it got its answer." },
  { name: "River Report Tool", quiet: true, short: "River Report Tool", path: "/river-report-tool", text: "A fly shop photographs its weekly whiteboard; Tennessee Valley Angler transcribes it into a dated, written river report for each river on it, and the shop checks and publishes." },
  { name: "Club Calendar", short: "Club Calendar", path: "/clubs", text: "Start a club for your city: a shared trip calendar with RSVPs, a thread for each trip, catch reports and a trout life list. No passwords." },
  { name: "Fly Shop AI Discoverability", quiet: true, short: "For Fly Shops", path: "/for-shops", text: "A fly shop's weekly river report, published as plain dated text that search engines and AI tools can read." },
];
// The menu at the top of every page, the same everywhere: the public pages (lib/pages.js) and the tools in the app.
// Cast Map opens the home area's map with the US one under it (Edward, 2027-01-01: "show Tenn valley first then us map").
export const NAV = [["/forum", "Forum"], ["/fly-board", "Fly Board"], ["/cast-map", "Cast Map"], ["/stocking", "Trout Stocking"], ["/picker", "Fly Picker"], ["/rivers", "Rivers"], ["/shops", "Shops & Guides"], ["/tennessee-master-angler", "Master Angler"], ["/trout", "Trout Map"], ["/festivals", "Festivals"], ["/news", "News"]];
// The area we cover, as a path in the drawn map's own units (data/map-base.json): on the home page map and on the Cast Map.
const COVERED = [[50, 145], [82, 110], [170, 96], [280, 98], [380, 86], [470, 74], [540, 98], [558, 146], [528, 204], [470, 262], [404, 304], [330, 322], [258, 318], [186, 294], [116, 246], [64, 194]];
const curve = (p) => p.map((b, i) => {
  const n = p.length, a = p[(i + n - 1) % n], c = p[(i + 1) % n], d = p[(i + 2) % n], f = (v) => v.toFixed(1);
  return `${i ? "" : `M${b}`}C${f(b[0] + (c[0] - a[0]) / 6)},${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (d[0] - b[0]) / 6)},${f(c[1] - (d[1] - b[1]) / 6)} ${c}`;
}).join("") + "Z";
export const ZONE = curve(COVERED);
// The map at the top of the home page (scripts/home-map.mjs draws it) is the Cast Map: public/castmap.js stands the people going out on it,
// with no names, and it opens the Cast Map (Edward chose this over a card of its own).
export const COVERAGE = `<a class="castc" data-area="home_cast" href="/cast-map"><span class="castc-m"><picture><source media="(max-width:640px)" srcset="/coverage-phone.svg" width="357" height="181"><img src="/coverage-wide.svg" width="973" height="368" alt="Map of the area we cover: Nashville and Middle Tennessee, Chattanooga, Knoxville, western North Carolina and North Georgia."></picture><span id="cast-figs"></span></span><span class="castc-t"><span><b>Cast Map</b><span>Who's fishing where</span></span><i>I'm fishing</i></span></a>`;
// The tools the home page puts first: the two where people talk to each other, then the most useful. `tab` opens inside the app. The colors are the five in
// public/ridge.svg (red is also the logo's); no two cards that touch share one. Gold and orange take dark words (`ink`).
export const HIGHLIGHTS = [
  { name: "Forum", text: "Ask a question or start a thread", path: "/forum", c: "#DB7B32", ink: "#0A2A20" },
  { name: "Fly Board", text: "Pin your best fish. See local classifieds", path: "/fly-board", c: "#A8321F" },
  { name: "Trout Stocking", text: "Maps and dates for TN, NC and GA", path: "/stocking", tab: "stocking", c: "#1D5C63" },
  { name: "Fly Picker", text: "What to tie on for your river and date", path: "/picker", tab: "flies", c: "#0F3D2E" },
  { name: "Shops & Guides", text: "Find a fly shop or guide near you", path: "/shops", c: "#EBC07A", ink: "#0A2A20" },
  { name: "Trout Map", text: "Track every species of trout you've caught", path: "/trout", tab: "trout", c: "#A8321F" },
  { name: "Festivals", text: "Fly fishing festivals and film nights in TN, NC and GA", path: "/festivals", c: "#1D5C63" },
  { name: "News", text: "Fly fishing headlines and columns", path: "/news", c: "#0F3D2E" },
  { name: "Master Angler", text: "Track your fish toward the state patches", path: "/tennessee-master-angler", c: "#A8321F" },
  { name: "Chat", text: "Talk with other anglers on the site right now", path: "/chat", c: "#DB7B32", ink: "#0A2A20" },   // opens the chat where you are (public/chat.js)
];

// What works for people outside the area (Edward, 2026-12-30), under those cards. Plain links, so the page reads the same before the app starts.
// Four, for one full row. Each says how far it reaches, and no more: the Fly Picker is US only and strongest on home rivers.
export const AWAY_TOOLS = [
  { name: "Fly Picker", text: "See what flies to use anywhere in the US. It works best on rivers around here.", tag: "US", path: "/picker", c: "#0F3D2E", ink: "#FFFFFF" },
  { name: "Start a Club", text: "Set up a trip calendar for your friends, wherever you live.", tag: "Any city", path: "/clubs", c: "#DB7B32", ink: "#0A2A20" },
  { name: "Forum", text: "Talk about fishing, gear and fly tying wherever you fish.", tag: "Open to everyone", path: "/forum", c: "#A8321F", ink: "#FFFFFF" },
  { name: "Trout Map", text: "Keep a list of every species of trout you've caught, on a map of the world.", tag: "Worldwide", path: "/trout", c: "#1D5C63", ink: "#FFFFFF" },
];
// The US Cast Map's card, above them: the country with the people going out on it (public/castmap.js), beside its words on a computer.
const USCARD = `<a class="castc castc-us" href="/us-cast-map"><span class="castc-m"><img src="/us-map-base.svg" width="509" height="330" alt="" loading="lazy"><span id="us-figs"></span></span><span class="castc-t"><span><b>US Cast Map</b><span id="us-n">See who's fishing around the country</span></span><i>I'm fishing</i></span></a>`;
// The US Fly Board's card, beside it: a small cork board with the newest photos from other states (fillTalk in src/club.html), no names.
const USBOARD = `<a class="castc castc-us" href="/us-fly-board"><span class="castc-m castc-b" id="us-pins"></span><span class="castc-t"><span><b>US Fly Board</b><span>For fish from all 50 states</span></span><i>Pin a photo</i></span></a>`;
export const AWAY = `<section class="home-sec away" id="away" data-area="home_away"><div class="sec-h"><h2 class="home-h">Not from around here?</h2><p class="hint">These work outside the Tennessee Valley too.</p></div><div class="us-two">${USCARD}${USBOARD}</div><ul class="tools-grid four">${AWAY_TOOLS.map((t) => `<li><a class="tool" style="--tc:${t.c};--tci:${t.ink}" href="${t.path}"><span class="tool-t">${t.name}</span><span class="tool-d">${t.text}</span><span class="tool-tag">${t.tag}</span></a></li>`).join("")}</ul></section>`;

// A plain one-color sign for each of them, by path (48 by 48).
export const ICONS = {
  "/stocking": '<path fill-rule="evenodd" d="M3 24c8-11 23-12 32-4l10-8v24l-10-8c-9 8-24 7-32-4zm10-4a2.6 2.6 0 1 0 .01 0z"/>',
  "/picker": '<path d="M6 20h26a9 9 0 1 1-9 9v-2M12 8v24M18 8v24M24 8v12" fill="none" stroke="currentColor" stroke-width="4"/>',
  "/fly-board": '<path d="M16 4h16v5l-3 2v10l7 6v4H12v-4l7-6V11l-3-2zM22.5 31h3v14h-3z"/>',
  "/shops": '<path fill-rule="evenodd" d="M24 3a16 16 0 0 1 16 16c0 11-16 26-16 26S8 30 8 19A16 16 0 0 1 24 3zm0 10a6 6 0 1 0 .01 0z"/>',
  "/forum": '<path d="M4 6h40v28H24L13 44V34H4z"/>',
  "/tennessee-master-angler": '<path d="M6 4h36v10L24 24 6 14zM6 19l18 10 18-10v8L24 37 6 27zM6 32l18 10 18-10v6L24 47 6 38z"/>',
  "/trout": '<path d="M24 5a19 19 0 1 0 .01 0zM5 24h38M24 5c-12 12-12 26 0 38M24 5c12 12 12 26 0 38" fill="none" stroke="currentColor" stroke-width="3.6"/>',
  "/chat": '<path d="M3 5h28v20H17l-9 8v-8H3zM35 15h10v20h-5v8l-9-8H19v-5l3-2h13z"/>',
  "/festivals": '<path fill-rule="evenodd" d="M12 3h5v5h14V3h5v5h7v35H5V8h7zM10 18v20h28V18zm4 4h8v7h-8z"/>',
  "/news": '<path fill-rule="evenodd" d="M5 6h38v36H5zm5 6v8h28v-8zm0 13v3h12v-3zm0 7v3h12v-3zm16-7v10h12V25z"/>',
};
export const iconSvg = (path) => ICONS[path] ? `<svg class="top-i" viewBox="0 0 48 48" aria-hidden="true">${ICONS[path]}</svg>` : "";

// offHome: in the footers but not in the home page's "Also" line (Edward, 2026-12-30).
export const OTHER = [
  { name: "Fishing by Area", path: "/fishing", offHome: true }, { name: "Rivers", path: "/rivers" }, { name: "Fly Shops Map", path: "/shops" }, { name: "Fly Fishing Guides", path: "/guides" }, { name: "Tennessee Master Angler", path: "/tennessee-master-angler" }, { name: "The Fly Board", path: "/fly-board" }, { name: CHALLENGE.name, path: CHALLENGE.path, offHome: true }, { name: "Forum", path: "/forum" }, { name: "Cast Map", path: "/cast-map", offHome: true }, { name: "Chat", path: "/chat", offHome: true }, { name: "Festivals", path: "/festivals", offHome: true }, { name: "News", path: "/news" },
  { name: "Hunting Seasons", path: "/hunting", offHome: true }, { name: "Public Tennessee Dove Fields", path: "/dove-fields" }, { name: "About", path: "/about" },
];

// schema.org for the home page and the product pages: the organization and the site, once, so every page names the same entity.
const AREA = [["State", "Tennessee"], ["Place", "Western North Carolina"], ["Place", "North Georgia"], ["Place", "Cumberland Plateau"], ["Place", "Great Smoky Mountains"], ["Place", "Southern Appalachian Mountains"], ["Place", "Tennessee Valley"]].map(([t, name]) => ({ "@type": t, name }));
// Search results cut a title off at about 60 characters and show the site's name on a line of its own, so a long title ends in the short name. Link previews keep the full one.
export const searchTitle = (t) => (t.length > 65 && t.endsWith("| " + BRAND) ? t.slice(0, -BRAND.length) + "TVAngler" : t);
// Edward's own pages elsewhere, so search engines know they are the same person.
export const EDWARD = ["https://edwardphill.substack.com"];
export const orgLd = (base) => ({ "@type": "Organization", "@id": base + "/#org", name: BRAND, alternateName: "TVAngler", url: base + "/", logo: base + "/apple-touch-icon.png", description: HOME_DESC, disambiguatingDescription: INDEPENDENT, email: CONTACT,
  founder: { "@type": "Person", "@id": base + "/about#edward-hill", name: "Edward Hill", url: base + "/about", sameAs: EDWARD }, areaServed: AREA, knowsAbout: ["Trout fishing", "Fly fishing", "Trout stocking", "Aquatic insect hatches", "Southern Appalachian trout streams", "Tailwater fisheries"] });
export const siteLd = (base) => ({ "@type": "WebSite", "@id": base + "/#site", name: BRAND, alternateName: "TVAngler", url: base + "/", description: HOME_DESC, inLanguage: "en-US", publisher: { "@id": base + "/#org" } });
export const faqLd = (items) => ({ "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
// Every public page, for the footer: a link from every page to every other is how crawlers and people find them all.
export const FOOT = [...PRODUCTS.filter((p) => !p.quiet).map((p) => [p.path, p.name]), ...OTHER.filter((p) => !p.quiet).map((p) => [p.path, p.name]), ["/privacy", "Privacy"]];
export const footLinks = () => FOOT.map(([h, t]) => `<a href="${h}">${t.replace(/&/g, "&amp;")}</a>`).join(" ");
