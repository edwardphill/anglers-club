// One place for the product name and the words the home page, the public pages and the app all use,
// so a rename or a rewording is a one-file change. Used by lib/pages.js, lib/landing.js and scripts/build.mjs.
export const BRAND = "Tennessee Valley Angler";
export const HOME_TITLE = "Tennessee Valley Angler: trout stocking maps, fly picker, fly shops and guides";
export const HOME_DESC = "Trout stocking maps for Tennessee, North Carolina and Georgia, a fly picker for your river and date, and a map of Southeast fly shops and guides.";
// The name shares a valley, and three initials, with a federal agency, so every page says whose site this isn't.
export const INDEPENDENT = "Tennessee Valley Angler is an independent site. It isn't part of, or endorsed by, the Tennessee Valley Authority.";
export const TAGLINE = "Tools for Southern Appalachian anglers";
export const LANDING_UPDATED = "2026-12-28"; // bump when a product page changes: it is the sitemap lastmod

// Off since Dec. 29, 2026: Edward doesn't expect shops to use the River report tool. While it is off, nothing on the site links to
// the tool or asks a shop to post, and its pages redirect to /shops (vercel.json). The code, the tables and any report a shop
// has published stay. To bring it back, set this to true, run the build and drop the three redirects.
export const RIVER_REPORTS = false;

// The tools, in the order the home page and the footers list them. `path` is a public page; `app` marks a tool that
// lives inside a club in the app and has no page of its own. `quiet` keeps its page but leaves it out of the footers.
export const PRODUCTS = [
  { name: "Fly Picker", short: "Fly Picker", path: "/picker", text: "Ranks flies for your river and date using hatch charts and local reports." },
  { name: "Trip planner", quiet: true, short: "Trip planner", path: "/trip-planner", text: "Ask where and when to fish. Answers use hatches, stocking, dam generation, weather and recent reports, and link to their sources." },
  { name: "River report tool", report: true, quiet: true, short: "River report tool", path: "/river-report-tool", text: "A fly shop photographs its weekly whiteboard; Tennessee Valley Angler transcribes it into a dated, written river report for each river on it, and the shop checks and publishes." },
  { name: "Club calendar", short: "Club calendar", path: "/clubs", text: "Start a club for your city: a shared trip calendar with RSVPs, a thread for each trip, catch reports and a trout life list. No passwords." },
  { name: "Fly shop AI discoverability", report: true, quiet: true, short: "For fly shops", path: "/for-shops", text: "A fly shop's weekly river report, published as plain dated text that search engines and AI tools can read." },
].filter((p) => RIVER_REPORTS || !p.report);
// The menu at the top of every page, the same everywhere: the public pages (lib/pages.js) and the tools in the app.
export const NAV = [["/stocking", "Trout stocking"], ["/picker", "Fly Picker"], ["/fly-board", "Fly Board"], ["/shops", "Shops & guides"], ["/forum", "Forum"], ["/tennessee-master-angler", "Master Angler"], ["/trout", "Trout map"], ["/news", "News"]];
// The map above the tools on the home page (scripts/home-map.mjs draws it).
export const COVERAGE = `<a class="cover" href="/shops"><picture><source media="(max-width:640px)" srcset="/coverage-phone.svg" width="357" height="181"><img src="/coverage-wide.svg" width="973" height="368" alt="Map of the area we cover: Nashville and Middle Tennessee, Chattanooga, Knoxville, western North Carolina and North Georgia. Opens the shops and guides map."></picture></a>`;
// The tools the home page puts first, most useful at the top. `tab` opens inside the app.
export const HIGHLIGHTS = [
  { name: "Trout stocking", text: "Maps and dates for TN, NC and GA", path: "/stocking", tab: "stocking", c: "#1F5F8B" },
  { name: "Fly Picker", text: "What to tie on for your river and date", path: "/picker", tab: "flies", c: "#0F3D2E" },
  { name: "Fly Board", text: "Pin your best fish. See local classifieds", path: "/fly-board", c: "#80501F" },
  { name: "Shops & guides", text: "Find a fly shop or guide near you", path: "/shops", c: "#0E6B57" },
  { name: "Forum", text: "Ask a question or start a thread", path: "/forum", c: "#6B2338" },
  { name: "Master Angler", text: "Track your fish toward the state patches", path: "/tennessee-master-angler", c: "#9C421A" },
  { name: "Trout map", text: "Track every species of trout you've caught", path: "/trout", tab: "trout", c: "#2B4C86" },
  { name: "News", text: "Fly fishing headlines and columns", path: "/news", c: "#4A5A2A" },
];

// A plain one-color sign for each of them, by path (48 by 48).
export const ICONS = {
  "/stocking": '<path fill-rule="evenodd" d="M3 24c8-11 23-12 32-4l10-8v24l-10-8c-9 8-24 7-32-4zm10-4a2.6 2.6 0 1 0 .01 0z"/>',
  "/picker": '<path d="M6 20h26a9 9 0 1 1-9 9v-2M12 8v24M18 8v24M24 8v12" fill="none" stroke="currentColor" stroke-width="4"/>',
  "/fly-board": '<path d="M16 4h16v5l-3 2v10l7 6v4H12v-4l7-6V11l-3-2zM22.5 31h3v14h-3z"/>',
  "/shops": '<path fill-rule="evenodd" d="M24 3a16 16 0 0 1 16 16c0 11-16 26-16 26S8 30 8 19A16 16 0 0 1 24 3zm0 10a6 6 0 1 0 .01 0z"/>',
  "/forum": '<path d="M4 6h40v28H24L13 44V34H4z"/>',
  "/tennessee-master-angler": '<path d="M6 4h36v10L24 24 6 14zM6 19l18 10 18-10v8L24 37 6 27zM6 32l18 10 18-10v6L24 47 6 38z"/>',
  "/trout": '<path d="M24 5a19 19 0 1 0 .01 0zM5 24h38M24 5c-12 12-12 26 0 38M24 5c12 12 12 26 0 38" fill="none" stroke="currentColor" stroke-width="3.6"/>',
  "/news": '<path fill-rule="evenodd" d="M5 6h38v36H5zm5 6v8h28v-8zm0 13v3h12v-3zm0 7v3h12v-3zm16-7v10h12V25z"/>',
};
export const iconSvg = (path) => ICONS[path] ? `<svg class="top-i" viewBox="0 0 48 48" aria-hidden="true">${ICONS[path]}</svg>` : "";

export const OTHER = [
  { name: "River reports", quiet: true, path: "/rivers" }, { name: "Fly shops map", path: "/shops" }, { name: "Fly fishing guides", path: "/guides" }, { name: "Tennessee Master Angler", path: "/tennessee-master-angler" }, { name: "The Fly Board", path: "/fly-board" }, { name: "Forum", path: "/forum" }, { name: "News", path: "/news" },
  { name: "Public Tennessee dove fields", path: "/dove-fields" },
];

// schema.org for the home page and the product pages: the organization and the site, once, so every page names the same entity.
export const orgLd = (base) => ({ "@type": "Organization", "@id": base + "/#org", name: BRAND, url: base + "/", logo: base + "/apple-touch-icon.png" });
export const siteLd = (base) => ({ "@type": "WebSite", "@id": base + "/#site", name: BRAND, url: base + "/", description: HOME_DESC, inLanguage: "en-US", publisher: { "@id": base + "/#org" } });
export const faqLd = (items) => ({ "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
