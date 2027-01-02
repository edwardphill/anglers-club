// Public pages for search engines and AI answers, served as plain HTML (not the app): a page per river and per
// shop, a directory of each, sitemap.xml, robots.txt and llms.txt. vercel.json rewrites the clean URLs to
// /api/page?kind=...; the markup lives in lib/pages.js. Only published reports from active shops appear.
//
//   /fly-board  /us-fly-board  /fly-board/<id>   (the Fly Board; pinning is lib/board-api.js)
//   /three-state-trout  /three-state-trout/<id>   (the challenge and a finisher's badge, lib/challenge.js)
//   /forum  /forum/c/<category>  /forum/t/<slug>-<id>   (the forum; posting is api/forum.js)
//   /fly-picker  /trip-planner  /for-shops  /rivers  /rivers/south-holston  /shops  /shops/<slug>  /guides  /guides/<slug>  /dove-fields  /dove-fields/<slug>  /sitemap.xml  /robots.txt  /llms.txt
//   /stocking/tennessee  /stocking/north-carolina  /stocking/georgia   (lib/stocking-pages.js; the map is the app, at /stocking)
//   /stocking/calendar  /stocking/box  /calendar/<key>.ics  /embed/stocking/<key>   (lib/stocking-dates.js)
//   /cast-map  /us-cast-map  /cast-map/<id>   (who's fishing where, lib/castmap.js)
//   /fishing  /fishing/<area>   (lib/area-pages.js)
//   /fishing/near/<town>   (lib/town-pages.js)
//   /hunting  /hunting/<bird>   (lib/hunting-pages.js, from data/hunting.json)
//   /mcp   (the MCP server, lib/mcp.js)  /data/<file>  /feed.xml  /.well-known/...   (lib/opendata.js)
//   /photos/<id>.jpg is api/shops.js. The dove fields come from data/dove-fields.json, so those pages need no database.
import { createRequire } from "node:module";
import { q, ensureSchema } from "../lib/db.js";
import { str, siteBase, logError } from "../lib/http.js";
import { LIVE_DAYS, DAY, ymd, shopOut, reportOut, REPORT_COLS } from "../lib/shops.js";
import { tripPlannerPage, riverReportToolPage, forShopsPage, clubsPage } from "../lib/landing.js";
import { errorPage, riverPage, shopPage, riversIndex, ownShops, guidePage, ownGuides, sitemap, robots, llms, riverKey } from "../lib/pages.js";
import { riverStocking, todayAt } from "../lib/facts.js";
import { stockingState, stockingPage } from "../lib/stocking-pages.js";
import { pickOf, hasCalendar, calendarFile, addTo, calendarPage, boxPage, boxView } from "../lib/stocking-dates.js";
import { readEvents } from "../lib/gastock.js";
import { guideOut, resolveShops } from "../lib/guides.js";
import { outfittersPage } from "../lib/outfitters.js";
import { changes } from "../lib/listings.js";
import { paged } from "../lib/claims.js";
import { festivalsPage } from "../lib/festivals.js";
import { newsPage, headlines } from "../lib/news.js";
import { newsVotes } from "../lib/news-votes.js";
import { doveIndex, doveFieldPage } from "../lib/dove.js";
import { doveField } from "../lib/dovedata.js";
import { huntingIndex, birdPage } from "../lib/hunting-pages.js";
import { birdBySlug } from "../lib/hunting.js";
import { BOARD, boardPage, pinPage, listPins, getPin, recentPins } from "../lib/board.js";
import { challengePage, badgePage, standings } from "../lib/challenge.js";
import { grouse } from "../lib/grouse.js";
import { edition, riverWatchPage } from "../lib/riverwatch.js";
import { aboutPage } from "../lib/about.js";
import { chatPage } from "../lib/chat-page.js";
import { castMapPage, usCastPage, tripPage, getTrip } from "../lib/castmap.js";
import { adminPage } from "../lib/admin.js";
import { masterPage } from "../lib/master.js";
import { areaBySlug } from "../lib/areas.js";
import { townPage } from "../lib/town-pages.js";
import { TOWNS } from "../lib/areas.js";
import { areaPage, areasIndex } from "../lib/area-pages.js";
import { directory } from "../lib/directory.js";
import { mcp } from "../lib/mcp.js";
import { mcpPage, stockingJson, stockingCsv, hatchJson, eventsJson, huntingJson, feed, wellKnown } from "../lib/opendata.js";
import { forumIndex, forumCategory, forumThread, catOf, categoryCounts, listThreads, getThread, recentThreads, idFromKey, threadPath } from "../lib/forum.js";

const baseUrl = siteBase;
const FLY_NAMES = Object.values(createRequire(import.meta.url)("../data/flypicker.json").flies).map((f) => f.name).sort();

const liveCut = (now) => ymd(now - LIVE_DAYS * DAY);
const FROM = "from shop_reports r join fly_shops s on s.id = r.shop_id";

async function activeShops() {
  return (await q(
    `select s.*, (select max(r.reported_on) from shop_reports r where r.shop_id = s.id and r.status = 'live') as last_report
       from fly_shops s where s.status = 'active' order by s.name limit 300`,
  )).map(shopOut);
}

async function latestByRiver(now) {
  const rows = await q(
    `select distinct on (r.river) ${REPORT_COLS} ${FROM}
      where r.status = 'live' and s.status = 'active' and r.reported_on >= $1 order by r.river, r.reported_on desc, r.at desc`,
    [liveCut(now)],
  );
  return Object.fromEntries(rows.map((r) => [r.river, reportOut(r)]));
}

// Active guides, each with the shops they list resolved against the listed shops (so a shop's name can't be misstated).
async function guidesWhere(sql = "", params = []) {
  const rows = await q(`select * from guides where status = 'active' ${sql} order by name limit 300`, params);
  if (!rows.length) return [];
  const listed = await q("select slug, name, instagram from fly_shops where status = 'active'");
  return rows.map((g) => guideOut({ ...g, shops: resolveShops(g.shops, listed) }));
}

// Where someone who followed a dead link most likely wants to go: the list it was in.
const LISTS = { river: ["/rivers", "See the rivers"], shop: ["/shops", "See the fly shops"], guide: ["/guides", "See the guides"], town: ["/fishing", "See fishing by area"], area: ["/fishing", "See fishing by area"], stocking: ["/stocking", "See trout stocking"], stockembed: ["/stocking", "See trout stocking"], calendar: ["/stocking/calendar", "See the stocking calendars"], bird: ["/hunting", "See hunting seasons"], dovefield: ["/dove-fields", "See the dove fields"], boardpin: ["/fly-board", "See the Fly Board"], forumcat: ["/forum", "See the forum"], forumthread: ["/forum", "See the forum"], challengebadge: ["/three-state-trout", "See the challenge"] };
const missing = (req, what) => ({ status: 404, type: "text/html; charset=utf-8", cache: "public, s-maxage=60", body: errorPage({ base: baseUrl(req), what, back: LISTS[str(req.query && req.query.kind, 20)] }) });

async function build(req) {
  const notFound = (what) => missing(req, what);
  const now = Date.now(), base = baseUrl(req);
  const kind = str(req.query && req.query.kind, 20);
  const html = (body) => ({ status: 200, type: "text/html; charset=utf-8", cache: "public, max-age=60, s-maxage=300, stale-while-revalidate=3600", body });
  // The forum changes by the minute, so its pages are kept only briefly (no stale copy is served while it refreshes).
  const forumHtml = (body) => ({ status: 200, type: "text/html; charset=utf-8", cache: "public, max-age=10, s-maxage=10", body });

  if (kind === "robots") return { status: 200, type: "text/plain; charset=utf-8", cache: "public, s-maxage=3600", body: robots(base) };

  if (kind === "tripplanner") return html(tripPlannerPage({ base }));
  if (kind === "rivertool") return html(riverReportToolPage({ base }));
  if (kind === "clubs") return html(clubsPage({ base }));
  if (kind === "admin") return html(adminPage({ base }));   // no numbers in it; they come from /api/admin
  if (kind === "about") return html(aboutPage({ base }));
  if (kind === "chat") return html(chatPage({ base }));
  if (kind === "uscast") return html(usCastPage({ base }));
  if (kind === "castmap") return html(castMapPage({ base }));   // no trips in it; they come from /api/cast
  if (kind === "forshops") return html(forShopsPage({ base }));
  if (kind === "riverwatch") {
    const ed = edition(str(req.query.key, 40));
    return ed ? html(riverWatchPage({ base, ed, now })) : notFound("That River Watch page");
  }
  if (kind === "hunting") return html(huntingIndex({ base, now }));
  if (kind === "bird") {
    const bird = birdBySlug(str(req.query.slug, 40));
    return bird ? html(birdPage({ base, bird, now })) : notFound("That hunting page");
  }
  if (kind === "dove") return html(doveIndex({ base }));
  if (kind === "dovefield") {
    const f = doveField(str(req.query.slug, 80));
    return f ? html(doveFieldPage({ base, field: f })) : notFound("That dove field");
  }

  if (kind === "wellknown") {
    const doc = wellKnown(str(req.query.file, 20), base);
    return doc ? { status: 200, type: str(req.query.file, 20) === "api-catalog" ? "application/linkset+json" : "application/json; charset=utf-8", cache: "public, s-maxage=3600", open: true, body: JSON.stringify(doc) } : notFound("That");
  }
  if (kind === "data") {
    const file = str(req.query.file, 40), type = { "trout-stocking.json": "application/json", "river-hatches.json": "application/json", "fishing-events.json": "application/json", "hunting-seasons.json": "application/json", "trout-stocking.csv": "text/csv" }[file];
    if (!type) return notFound("That file");
    // Without Georgia's saved reports the files still hold the rest.
    const events = file.startsWith("trout") ? await readEvents().then((r) => r.events).catch((e) => { logError(req, e); return []; }) : [];
    return { status: 200, type: type + "; charset=utf-8", cache: "public, s-maxage=3600", open: true, body: { "trout-stocking.json": stockingJson, "trout-stocking.csv": stockingCsv, "river-hatches.json": hatchJson, "fishing-events.json": eventsJson, "hunting-seasons.json": huntingJson }[file]({ base, events, now }) };
  }

  if (kind === "stocking") {
    const s = stockingState(str(req.query.state, 40));
    if (!s) return notFound("That stocking page");
    // Only Georgia's page needs the database, and it is still worth reading without it.
    const events = s.code === "GA" ? await readEvents().then((r) => r.events).catch((e) => { logError(req, e); return []; }) : [];
    return html(stockingPage({ base, state: s, events, now }));
  }

  if (kind === "stockcal") return html(calendarPage({ base, query: { for: str(req.query.for, 80), pick: str(req.query.pick, 120) }, now }));
  if (kind === "stockbox") return html(boxPage({ base, query: { for: str(req.query.for, 80), pick: str(req.query.pick, 120) } }));
  if (kind === "calendar") {
    const m = /^([a-z0-9-]+)\.ics$/i.exec(str(req.query.file, 120)), pick = m && pickOf(m[1]);
    const to = pick && hasCalendar(pick) && addTo(base, pick, str(req.query.to, 10));
    if (to) return { status: 302, type: "text/plain; charset=utf-8", cache: "no-store", location: to, robots: "noindex", body: "" };
    return pick && hasCalendar(pick) ? { status: 200, type: "text/calendar; charset=utf-8", cache: "public, s-maxage=3600", open: true, robots: "noindex", body: calendarFile({ base, pick }) } : notFound("That calendar");
  }
  if (kind === "stockembed") {
    const pick = pickOf(str(req.query.key, 120));
    if (!pick) return notFound("That stocking box");
    // Still worth showing without the database: only Georgia's reports are in it.
    const events = pick.waters.some((x) => x.s.code === "GA") ? await readEvents().then((r) => r.events).catch((e) => { console.error(e); return []; }) : [];
    return { ...html(boxView({ base, pick, events, now })), robots: "noindex" };
  }

  if (kind === "fishing") return html(areasIndex({ base, now }));
  if (kind === "town") {
    const town = TOWNS.find((t) => t.slug === str(req.query.slug, 40));
    if (!town) return notFound("That town");
    const or = (p) => p.catch((e) => { console.error(e); return []; });
    return html(townPage({ base, town, shops: await or(directory("shop")), guides: await or(directory("guide")), events: await or(readEvents().then((r) => r.events)), now }));
  }
  if (kind === "area") {
    const area = areaBySlug(str(req.query.slug, 40));
    if (!area) return notFound("That area");
    // Still worth reading without the database: the dates, flies and rules come from files.
    const or = (p) => p.catch((e) => { logError(req, e); return []; });
    return html(areaPage({ base, area, shops: await or(directory("shop")), guides: await or(directory("guide")), events: area.counties.GA ? await or(readEvents().then((r) => r.events)) : [], now }));
  }

  await ensureSchema();

  if (kind === "river") {
    const key = riverKey(str(req.query.key, 60));
    if (!key) return notFound("That river");
    const cut = liveCut(now);
    // One at a time: the database connection is a single one, and a stalled statement is cut and retried alone.
    const live = await q(`select ${REPORT_COLS} ${FROM} where r.river = $1 and r.status = 'live' and s.status = 'active' and r.reported_on >= $2
          order by r.reported_on desc, r.at desc limit 10`, [key, cut]);
    const old = await q(`select ${REPORT_COLS} ${FROM} where r.river = $1 and r.status = 'live' and s.status = 'active' and r.reported_on < $2
          order by r.reported_on desc, r.at desc limit 12`, [key, cut]);
    const shops = await q(`select * from fly_shops s where s.status = 'active' and s.rivers @> jsonb_build_array($1::text) order by s.name limit 20`, [key]);
    const guides = await guidesWhere("and rivers @> jsonb_build_array($1::text)", [key]);
    return html(riverPage({ base, key, reports: live.map(reportOut), archive: old.map(reportOut), shops: shops.map(shopOut), guides, stocking: riverStocking(key, todayAt(now)), now }));
  }
  if (kind === "shop") {
    const [s] = await q("select * from fly_shops where slug = $1 and status = 'active'", [str(req.query.slug, 60).toLowerCase()]);
    if (!s) return notFound("That shop");
    const rows = await q(`select ${REPORT_COLS} ${FROM} where r.shop_id = $1 and r.status = 'live' order by r.reported_on desc, r.at desc limit 60`, [s.id]);
    const guides = await guidesWhere("and shops @> jsonb_build_array(jsonb_build_object('slug', $1::text))", [s.slug]);
    return html(shopPage({ base, shop: shopOut(s), reports: rows.map(reportOut), guides }));
  }
  if (kind === "rivers") return html(riversIndex({ base, latest: await latestByRiver(now) }));
  if (kind === "shops" || kind === "guides") {
    const shops = await activeShops(), guides = await guidesWhere();
    const ld = (kind === "shops" ? shops : guides).map((x) => ({ url: `${base}/${kind}/${x.slug}`, name: x.name }));
    return forumHtml(outfittersPage({ base, rows: await changes(), paged: await paged(), tab: kind, ownShops: ownShops(shops), ownGuides: ownGuides(guides), ld, pages: guides, shopPages: shops }));
  }
  if (kind === "festivals") return html(festivalsPage({ base, now }));
  if (kind === "news") {
    const added = (await changes()).filter((r) => r.kind === "news" && !r.hidden).slice(0, 12).map((r) => ({ name: r.name, ...r.data }));
    // Reading other sites' headlines takes a second or two, so a visitor gets the last copy while a new one is made. Adding a link reloads at a new address, which skips it.
    return { ...html(newsPage({ base, added, feed: await headlines(now), votes: await newsVotes() })), cache: "public, max-age=10, s-maxage=60, stale-while-revalidate=86400" };
  }
  if (kind === "guide") {
    const [g] = await guidesWhere("and slug = $1", [str(req.query.slug, 60).toLowerCase()]);
    return g ? html(guidePage({ base, guide: g })) : notFound("That guide");
  }
  if (kind === "grouse") return grouse(req, base, str(req.query.file, 60));
  if (kind === "master") return forumHtml(masterPage({ base }));
  if (kind === "board" || kind === "usboard") {
    const want = str(req.query.sort, 5), sort = ["big", "sale", "event"].includes(want) ? want : "new";
    const page = Math.min(500, Math.max(1, parseInt(str(req.query.page, 4), 10) || 1));
    const us = kind === "usboard", [list, away] = await Promise.all([listPins({ sort, page, which: us ? "us" : "local" }), !us && page === 1 && sort === "new" ? listPins({ which: "away", per: BOARD.below }) : null]);
    return forumHtml(boardPage({ base, ...list, sort, us, away, flies: FLY_NAMES }));
  }
  if (kind === "challenge") return forumHtml(challengePage({ base, rows: await standings(), flies: FLY_NAMES }));
  if (kind === "challengebadge") {
    const id = str(req.query.id, 40), row = (await standings()).find((r) => r.no && r.id === id);
    return row ? forumHtml(badgePage({ base, row })) : notFound("That badge");
  }
  if (kind === "boardpin") {
    const pin = await getPin(str(req.query.id, 40));
    return pin ? forumHtml(pinPage({ base, pin })) : notFound("That");
  }
  if (kind === "casttrip") {
    // Someone's own link to a friend, so it's never kept: a trip taken off is gone at once.
    const id = str(req.query.id, 40), trip = await getTrip(id);
    return { ...html(tripPage({ base, id, trip })), status: trip ? 200 : 404, cache: "no-store", robots: "noindex" };
  }
  if (kind === "forum") {
    const counts = await categoryCounts();
    const { threads } = await listThreads({ page: 1 });
    return forumHtml(forumIndex({ base, counts, latest: threads.slice(0, 15) }));
  }
  if (kind === "forumcat") {
    const cat = catOf(str(req.query.key, 30));
    if (!cat) return notFound("That forum category");
    const page = Math.min(500, Math.max(1, parseInt(str(req.query.page, 4), 10) || 1));
    const { threads, total, pages } = await listThreads({ cat: cat.key, page });
    return forumHtml(forumCategory({ base, cat, threads, page, pages, total }));
  }
  if (kind === "forumthread") {
    const found = await getThread(idFromKey(str(req.query.key, 100)));
    if (!found) return notFound("That thread");
    // The address carries the title; send an old or mistyped one to the right place.
    const want = threadPath(found.thread);
    if (want !== "/forum/t/" + str(req.query.key, 100)) return { status: 301, type: "text/html; charset=utf-8", cache: "public, s-maxage=60", location: want, body: "" };
    return forumHtml(forumThread({ base, thread: found.thread, posts: found.posts }));
  }
  if (kind === "sitemap") {
    const shops = await activeShops();
    const dates = await q(`select r.river, max(r.reported_on) as d ${FROM} where r.status = 'live' and s.status = 'active' group by r.river`);
    return { status: 200, type: "application/xml; charset=utf-8", cache: "public, s-maxage=3600", body: sitemap({ base, shops, guides: await guidesWhere(), threads: await recentThreads(1000), pins: await recentPins(1000), riverDates: Object.fromEntries(dates.map((r) => [r.river, r.d])) }) };
  }
  if (kind === "feed") {
    const rows = await q(`select ${REPORT_COLS} ${FROM} where r.status = 'live' and s.status = 'active' order by r.reported_on desc, r.at desc limit 20`);
    return { status: 200, type: "application/atom+xml; charset=utf-8", cache: "public, s-maxage=900", open: true, body: feed({ base, reports: rows.map(reportOut), threads: await recentThreads(20), events: (await readEvents()).events.slice(0, 200), now }) };
  }
  if (kind === "llms") {
    const shops = await activeShops();
    const latest = await latestByRiver(now);
    return { status: 200, type: "text/plain; charset=utf-8", cache: "public, s-maxage=3600", body: llms({ base, latest, shops, guides: await guidesWhere(), threads: await recentThreads(30), listed: { shops: (await directory("shop")).filter((x) => !x.page), guides: (await directory("guide")).filter((x) => !x.page) }, now }) };
  }
  return notFound("That page");
}

export default async function (req, res) {
  if (req.query && req.query.kind === "mcp") return mcp(req, res, () => mcpPage({ base: baseUrl(req) }));
  let out;
  try {
    if (req.method !== "GET" && req.method !== "HEAD") out = { status: 405, type: "text/plain; charset=utf-8", cache: "no-store", body: "Method not allowed" };
    else out = await build(req);
  } catch (e) {
    logError(req, e);
    // A person in a browser gets a page with a way on; a feed reader or a map asking for data gets a line of text. A busy database is a 503, so a search engine comes back later.
    const status = e && e.status === 503 ? 503 : 500, page = /text\/html/.test(String((req.headers && req.headers.accept) || ""));
    out = { status, type: `text/${page ? "html" : "plain"}; charset=utf-8`, cache: "no-store", body: page ? errorPage({ base: baseUrl(req), missing: false }) : "Something went wrong on the server. Try again in a moment." };
  }
  res.statusCode = out.status;
  res.setHeader("Content-Type", out.type);
  res.setHeader("Cache-Control", out.cache);
  if (out.location) res.setHeader("Location", out.location);
  if (out.cookie) res.setHeader("Set-Cookie", out.cookie);
  if (out.open) res.setHeader("Access-Control-Allow-Origin", "*");
  if (out.robots) res.setHeader("X-Robots-Tag", out.robots);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(req.method === "HEAD" ? undefined : out.body);
}
