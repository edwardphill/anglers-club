// The hunting seasons (data/hunting.json), loaded once, with what each one is doing today. The pages (lib/hunting-pages.js),
// the home page cards, the MCP tool, the data file, the feed, the sitemap and llms.txt all read them from here.
import { createRequire } from "node:module";

export const HUNT = createRequire(import.meta.url)("../data/hunting.json");
export const BIRDS = HUNT.birds;
export const birdBySlug = (slug) => BIRDS.find((b) => b.slug === String(slug || "").toLowerCase()) || null;
export const birdPath = (b) => "/hunting/" + b.slug;
export const source = (key) => HUNT.sources[key];
// The season is the state's, so its days are Central ones.
export const today = (now = Date.now()) => new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthDay = (d) => `${MONTHS[d.slice(5, 7) - 1]} ${+d.slice(8)}`;
export const longDay = (d) => `${monthDay(d)}, ${d.slice(0, 4)}`;
export const spanText = ([a, b]) => (a === b ? longDay(a) : a.slice(0, 4) === b.slice(0, 4) ? `${monthDay(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? +b.slice(8) : monthDay(b)}, ${b.slice(0, 4)}` : `${longDay(a)} to ${longDay(b)}`);

// Every stretch the bird itself is open statewide, in order. A row marked `side` (youth days, early teal) and the crane's
// second zone don't decide it.
export const openSpans = (b) => (b.slug === "sandhill-crane" ? [b.seasons[0]] : b.seasons.filter((s) => !s.side)).flatMap((s) => s.spans).sort((x, y) => x[0].localeCompare(y[0]));
export function status(b, day) {
  const spans = openSpans(b), on = spans.find(([a, z]) => a <= day && day <= z), next = spans.find(([a]) => a > day), last = spans[spans.length - 1][1];
  if (on) return { open: true, until: on[1], text: `Open today, through ${longDay(on[1])}.` };
  if (next) return { open: false, opens: next[0], text: `Closed today. Opens ${longDay(next[0])}.` };
  return { open: false, over: true, text: `Closed. The ${HUNT.season} season ended ${longDay(last)}.` };
}
// Whether the draw is taking applications today, in one or two plain sentences.
export function applying(b, day) {
  const w = b.windows; if (!w) return "";
  const on = w.list.find(([a, z]) => a <= day && day <= z), next = w.list.find(([a]) => a > day), last = w.list[w.list.length - 1][1];
  return [on ? `${w.what} are open through ${longDay(on[1])}.` : next ? `${w.what} open ${longDay(next[0])}.` : `${w.what} closed ${longDay(last)}.`, w.event && day <= w.event[0] ? w.event[1] : "", on || next ? "" : w.closed].filter(Boolean).join(" ");
}
// The home page's hunting cards for birds with no other page of their own to open; src/club.html draws them.
export const homeCards = () => BIRDS.filter((b) => b.card).map((b) => ({ group: "hunting", name: b.card.name, text: b.card.text, href: birdPath(b), bird: b.slug, tag: "Season dates", c: b.card.c, ink: b.card.ink }));
export const cardSpans = () => Object.fromEntries(BIRDS.map((b) => [b.slug, openSpans(b)]));

// One bird as plain facts, for the MCP tool and /data/hunting-seasons.json.
export function facts(b, day) {
  const src = (k) => ({ source: source(k)[0], source_url: source(k)[1] });
  return { bird: b.name, status_on: day, status: status(b, day).text, ...(b.windows ? { applications: applying(b, day) } : {}), season_year: HUNT.season, answer: b.lede,
    seasons: b.seasons.map((s) => ({ season: s.name, dates: s.spans.map(([from, to]) => ({ from, to })), limit: s.bag, ...src(s.src) })),
    ...(b.steps ? { [b.steps.title.toLowerCase().replace(/ /g, "_")]: b.steps.list.map(([step, text, url]) => ({ step, text, ...(url ? { url } : {}) })) } : {}),
    ...(b.extra ? { more: b.extra.map((x) => ({ about: x.title, note: [x.text, x.after].filter(Boolean).join(" "), rows: x.rows.map((r) => Object.fromEntries(r.map((v, i) => [x.head[i].toLowerCase().replace(/ /g, "_"), v]))), ...src(x.src) })) } : {}),
    licenses: b.licenses.map(([license, who, price]) => ({ license, who, price })), license_note: b.licenseNote,
    rules: b.rules.map(([rule, k]) => ({ rule, ...src(k) })), where: b.where.map(([text, k]) => ({ text, ...src(k) })),
    checked_on: HUNT.checked, page: birdPath(b) };
}
