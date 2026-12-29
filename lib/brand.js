// One place for the product name and the words the home page, the public pages and the app all use,
// so a rename or a rewording is a one-file change. Used by lib/pages.js, lib/landing.js and scripts/build.mjs.
export const BRAND = "Tennessee Valley Angler";
export const HOME_TITLE = "Tennessee Valley Angler: trout stocking maps, fly picker, fly shops and guides";
export const HOME_DESC = "Trout stocking maps for Tennessee, North Carolina and Georgia, a fly picker for your river and date, and a map of Southeast fly shops and guides.";
// The name shares a valley, and three initials, with a federal agency, so every page says whose site this isn't.
export const INDEPENDENT = "Tennessee Valley Angler is an independent site. It isn't part of, or endorsed by, the Tennessee Valley Authority.";
// Where shop claims go: an alias in Edward's Google Workspace.
export const CONTACT = "edward@tvangler.com";
export const TAGLINE = "Tools for Southern Appalachian anglers";
export const LANDING_UPDATED = "2026-12-28"; // bump when a product page changes: it is the sitemap lastmod

// The tools, in the order the home page and the footers list them. `path` is a public page; `app` marks a tool that
// lives inside a club in the app and has no page of its own. `quiet` keeps its page but leaves it out of the footers.
export const PRODUCTS = [
  { name: "Fly Picker", short: "Fly Picker", path: "/picker", text: "Ranks flies for your river and date using hatch charts and local reports." },
  { name: "Trip planner", quiet: true, short: "Trip planner", path: "/trip-planner", text: "Ask where and when to fish. Answers use hatches, stocking, dam generation, weather and recent reports, and link to their sources." },
  { name: "River report tool", quiet: true, short: "River report tool", path: "/river-report-tool", text: "A fly shop photographs its weekly whiteboard; Tennessee Valley Angler transcribes it into a dated, written river report for each river on it, and the shop checks and publishes." },
  { name: "Club calendar", short: "Club calendar", path: "/clubs", text: "Start a club for your city: a shared trip calendar with RSVPs, a thread for each trip, catch reports and a trout life list. No passwords." },
  { name: "Fly shop AI discoverability", quiet: true, short: "For fly shops", path: "/for-shops", text: "A fly shop's weekly river report, published as plain dated text that search engines and AI tools can read." },
];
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
  { name: "Trout map", text: "Your life list of every native trout", path: "/trout", tab: "trout", c: "#2B4C86" },
  { name: "News", text: "Fly fishing headlines and columns", path: "/news", c: "#4A5A2A" },
];

export const OTHER = [
  { name: "River reports", quiet: true, path: "/rivers" }, { name: "Fly shops map", path: "/shops" }, { name: "Fly fishing guides", path: "/guides" }, { name: "Tennessee Master Angler", path: "/tennessee-master-angler" }, { name: "The Fly Board", path: "/fly-board" }, { name: "Forum", path: "/forum" }, { name: "News", path: "/news" },
  { name: "Public Tennessee dove fields", path: "/dove-fields" },
];

// schema.org for the home page and the product pages: the organization and the site, once, so every page names the same entity.
export const orgLd = (base) => ({ "@type": "Organization", "@id": base + "/#org", name: BRAND, url: base + "/", logo: base + "/apple-touch-icon.png" });
export const siteLd = (base) => ({ "@type": "WebSite", "@id": base + "/#site", name: BRAND, url: base + "/", description: HOME_DESC, inLanguage: "en-US", publisher: { "@id": base + "/#org" } });
export const faqLd = (items) => ({ "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
