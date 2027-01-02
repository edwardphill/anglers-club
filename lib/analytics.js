// The tag every page carries. flyTrack sends an event to Analytics (flyq) and its name alone to the site's own count (flyC, public/visit.js).
// The tag every page carries. The measurement ID lives only in public/analytics.js (see src/analytics.js).
export const ANALYTICS_TAG = `<script>window.flyq=window.flyq||[];function flyTrack(n,p){if(n==="view")window.flyPage?flyPage(p.path):window.flyAt=p.path;else(window.flyC=window.flyC||[]).push(n);window.flyq.push([n,p||{},1])}</script><script src="/errors.js" defer></script><script src="/analytics.js" defer></script><script src="/visit.js" defer></script><script src="/chat.js" defer></script><script src="/live.js" defer></script><script src="/tap.js" defer></script>`;

// The site's typefaces, from the site itself: asking Google for them held every page back while a phone made two more connections.
// Source Sans 3 for text, set 6% larger so it reads at the size the pages were laid out for; Fraunces (one soft weight) for headings.
const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF";
const face = (file, range) => `@font-face{font-family:"Source Sans";font-style:normal;font-weight:400 700;font-display:swap;size-adjust:106%;src:url(/fonts/${file}.woff2) format("woff2");unicode-range:${range}}`;
export const FONT_TAGS = `<link rel="preload" href="/fonts/source-sans-latin.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/fraunces-head.woff2" as="font" type="font/woff2" crossorigin><style>${face("source-sans-latin-ext", LATIN_EXT)}${face("source-sans-latin", LATIN)}@font-face{font-family:Fraunces;font-weight:500 800;font-display:swap;src:url(/fonts/fraunces-head.woff2) format("woff2")}</style>`;

// A script's address carries the deploy it came with, so a browser can keep it and never has to ask whether it changed (the
// long-lived rule for ?v= in vercel.json). Without a deploy, as on a computer at home, addresses stay plain.
const DEPLOY = String(process.env.VERCEL_GIT_COMMIT_SHA || "").replace(/[^a-z0-9]/gi, "").slice(0, 10);
export const stamp = (html, v = DEPLOY) => (v ? html.replace(/(<script\b[^>]*? src="\/[\w-]+\.js)"/g, (m, a) => `${a}?v=${v}"`) : html);
