// Tells Bing (and the other search engines that share IndexNow: Yandex, Seznam, Naver) that a page changed, so they come
// back for it instead of waiting for their next visit. Google doesn't take these; it reads the sitemap. The key isn't a
// secret: the same text sits in public/<key>.txt to show the notice came from this site. Only the live site sends anything.
import { createHash } from "node:crypto";
import { q, ensureSchema } from "./db.js";
import { RIVERS } from "./shops.js";
import { riverPage, riverSlug, riversIndex, sitemap } from "./pages.js";
import { tripPlannerPage, riverReportToolPage, clubsPage, forShopsPage } from "./landing.js";
import { recentThreads } from "./forum.js";
import { recentPins } from "./board.js";
import { riverStocking, todayAt } from "./facts.js";
import { STOCKING_STATES, stockingPage } from "./stocking-pages.js";
import { AREAS, TOWNS, townPath } from "./areas.js";
import { areaPage, areasIndex } from "./area-pages.js";
import { townPage } from "./town-pages.js";
import { LANDING_UPDATED, HERO, TALK, HIGHLIGHTS, CASTCARD, CHALLENGE } from "./brand.js";
import { readEvents } from "./gastock.js";
import { BIRDS, birdPath, HUNT } from "./hunting.js";
import { coming } from "./events.js";
import { challengePage, phase } from "./challenge.js";

export const KEY = "69c807704d7c35749d6dfea7e6848ce1";
const live = () => process.env.VERCEL_ENV === "production" && /^https:/.test(process.env.SITE_URL || "");

// Sends the paths. True when they were taken; never throws, because a page must save whether or not Bing hears of it.
export async function announce(paths) {
  if (!live() || !paths.length) return false;
  const base = process.env.SITE_URL.replace(/\/+$/, "");
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ host: new URL(base).host, key: KEY, urlList: [...new Set(paths)].map((p) => base + p) }),
    });
    if (!res.ok) console.error("IndexNow said " + res.status);
    return res.ok;
  } catch (e) { console.error("IndexNow: " + e.message); return false; }
}

// The pages made from files in this project, with what each says today. A shop's report is announced when it is posted.
function pagesNow(now, events) {
  const base = "https://x", hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 24);
  return [
    ["/", hash(LANDING_UPDATED + HERO + TALK + JSON.stringify(HIGHLIGHTS) + CASTCARD)],   // the home page's own words, so a second change in one day is announced too
    ...["/stocking", "/picker", "/trout", "/chat", "/cast-map"].map((p) => [p, LANDING_UPDATED]),
    ["/news", hash(JSON.stringify(coming(now)))],   // its festivals; the headlines change all day
    [CHALLENGE.path, hash(challengePage({ base, rows: [], flies: [], now: phase(new Date(now - 8 * 3600e3).toISOString().slice(0, 10)) }))],   // its first and last day change it
    ...[tripPlannerPage, riverReportToolPage, clubsPage, forShopsPage].map((page) => { const h = page({ base }); return [new URL(/<link rel="canonical" href="([^"]+)"/.exec(h)[1]).pathname, hash(h)]; }),
    ["/rivers", hash(riversIndex({ base, latest: {} }))],
    ["/fishing", hash(areasIndex({ base, now }))], ...AREAS.map((area) => ["/fishing/" + area.slug, hash(areaPage({ base, area, events, now }))]), ...TOWNS.map((town) => [townPath(town), hash(townPage({ base, town, events, now }))]),
    // The seasons by their own data, not the page, whose "open today" line changes with the calendar.
    ["/hunting", hash(JSON.stringify(HUNT))], ...BIRDS.map((b) => [birdPath(b), hash(JSON.stringify([b, HUNT.season, HUNT.checked]))]),
    ...STOCKING_STATES.map((state) => ["/stocking/" + state.slug, hash(stockingPage({ base, state, events: state.code === "GA" ? events : [], now }))]),
    ...Object.values(RIVERS).filter((r) => r.state !== "ME").map((r) => ["/rivers/" + riverSlug(r.key), hash(riverPage({ base, key: r.key, reports: [], archive: [], shops: [], stocking: riverStocking(r.key, todayAt(now)), now }))]),
  ];
}
// Every other page in the sitemap (forum threads, photos, dove fields, shops and whatever is added to it later), known by its
// last-changed date. So a page only has to be in the sitemap to be announced.
async function restOfSitemap() {
  const shops = await q("select s.slug, (select max(r.reported_on) from shop_reports r where r.shop_id = s.id and r.status = 'live') as last from fly_shops s where s.status = 'active'");
  const xml = sitemap({ base: "https://x", shops: shops.map((s) => ({ slug: s.slug, lastReport: s.last })), guides: await q("select slug from guides where status = 'active'"), threads: await recentThreads(1000), pins: await recentPins(1000), riverDates: {} });
  return [...xml.matchAll(/<loc>https:\/\/x([^<]*)<\/loc>(?:<lastmod>([^<]*))?/g)].map(([, path, at]) => [path, at || "listed"]);
}
// Once a day, after the Georgia report is read: announces the pages that say something new since the last time.
export async function announceChanges(now = Date.now()) {
  if (!live()) return [];
  await ensureSchema();
  const seen = new Map((await q("select path, hash from index_pings")).map((r) => [r.path, r.hash]));
  const pages = new Map([...(await restOfSitemap()), ...pagesNow(now, (await readEvents()).events)]);   // a page's own words win over its date
  const changed = [...pages].filter(([p, h]) => seen.get(p) !== h);
  if (!(await announce(changed.map(([p]) => p)))) return [];
  for (const [p, h] of changed) await q("insert into index_pings (path, hash, at) values ($1, $2, $3) on conflict (path) do update set hash = excluded.hash, at = excluded.at", [p, h, now]);
  return changed.map(([p]) => p);
}
