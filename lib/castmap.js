// The Cast Map (/cast-map) and the US Cast Map (/us-cast-map): who is fishing where. Someone picks a river from the list and
// a casting figure in their color stands on it (public/castmap.js). There is no day to pick (Edward, 2026-12-30: "dont want to tie it
// to a date"; "im going to tellico in week, will put it ther now"): one figure a person, which moves when they pick another river and
// comes off by itself after STAYS days. cast_trips.day is that last day, not a day anyone is going, and it isn't sent to anyone.
// Everyone can see the river and the first name (Edward, 2026-12-30), so it is a river and nothing finer: no spot, no time, no
// free text, only rivers the states or this site already list. Past ones are deleted, not kept.
// Names are never in the map page's HTML, the sitemap, llms.txt, the feed or the MCP server. find_river there gives the list of rivers only. The page for one trip
// (/cast-map/<id>) does name the person: it's the link they text to a friend, it isn't linked from anywhere and it's noindex.
// A friend with the link says "I'm in" with only a first name, no Google (cast_joins). That puts them on the trip's own page, for
// people who have the link, and not on the map. The list goes away when the figure moves to another river or comes off.
// Points (Edward, 2026-12-30: "Move spots get points and score on your profile", "max 2 spot a day"): POINTS for each spot the first
// time you put yourself on it, SPOTS_A_DAY of them at most, so going back and forth earns nothing. cast_spots keeps a code for each
// spot and not its name, since where someone has been isn't kept.
//   GET  /api/cast                where everyone is going, and the clubs' fishing trips from today on (kept 15 seconds)
//   GET  /api/cast?op=home        the same without names, for pages still open from before 2027-01-02; &us=1 is the US card's
//   GET  /api/cast?us=1           the same for the US Cast Map (/us-cast-map): every state, with the rivers on it
//   GET  /api/cast?op=rivers&st=  one state's rivers;  &q= rivers by name in every state (lib/us-waters.js)
//   GET  /api/cast?me=1           the list again, with the caller's own trips marked and their color
//   POST /api/cast { op: "save", river, color, company, named }   puts your figure there, or moves it there
//   POST /api/cast { op: "remove", id }   your own, or anyone's for the site admin
//   GET  /api/cast?op=trip&id=    who said they're in on one trip, for its page
//   POST /api/cast { op: "join", id }     "I'm in", with the name on the session     { op: "leave", id: <join> }   your own, or one on your trip
//   GET  /cast-map/picture/<river>?c=     the picture in the text (lib/cast-picture.js)
import { route, photoRoute, readBody, str, clientIp, HttpError } from "./http.js";
import { ensureSchema, q, tx } from "./db.js";
import { requireUser, currentUser, isAdmin, limit, keyed, newId, firstName, reservedName, ownName } from "./auth.js";
import { profilesFor } from "./profiles.js";
import { miles } from "./dovedata.js";
import { STOCKING_STATES } from "./stocking-pages.js";
import { HOME_RIVERS, addDays, todayAt } from "./facts.js";
import { layout, esc, faqHtml, riverSlug } from "./pages.js";
import { STATES, usWater, usList, usFind, usShape } from "./us-waters.js";
import { usXY } from "./us-proj.js";
import { CAST_CSS } from "./castmap-css.js";
import { picture } from "./cast-picture.js";
import { ZONE, BRAND, orgLd, siteLd, faqLd } from "./brand.js";

export const AHEAD = 90, STAYS = 90, POINTS = 10, SPOTS_A_DAY = 2;   // how many days out a club's trip shows, and how many days a person stays on the map
export const COLORS = ["#A8321F", "#C2611B", "#1D5C63", "#0F6B4F", "#1F5F8B", "#6B2338", "#5D4F8F", "#26332B"];

/* ---------- the rivers ---------- */
// Moving water the three states stock, the Fly Picker's rivers, and a few more that everyone knows. Ponds and lakes are left out.
const MORE = [
  ["Davidson River", "NC", "Transylvania", 35.28, -82.75], ["French Broad River", "NC", "Buncombe", 35.55, -82.57], ["South Toe River", "NC", "Yancey", 35.8, -82.2], ["Linville River", "NC", "Avery", 35.97, -81.93],
  ["Oconaluftee River", "NC", "Swain", 35.5, -83.3], ["Deep Creek", "NC", "Swain", 35.47, -83.43], ["Hazel Creek", "NC", "Swain", 35.48, -83.72], ["Cataloochee Creek", "NC", "Haywood", 35.65, -83.07],
  ["Abrams Creek", "TN", "Blount", 35.6, -83.93], ["Nolichucky River", "TN", "Unicoi", 36.1, -82.45], ["French Broad River", "TN", "Cocke", 35.96, -83.15], ["Chattooga River", "GA", "Rabun", 34.93, -83.2],
];
const SAME = { "Lanier Tailwaters": "Chattahoochee River below Lake Lanier", "Hartwell Tailwaters": "Savannah River below Lake Hartwell" };
const HOME_IS = /^(S\. Holston TW|Wilbur Tailwater|Cherokee TW|Norris Tailwater|Center Hill TW|Apalachia TW|Tims Ford TW|Blue Ridge Tailwaters|Toccoa River|Tellico River|Doe River)/;
const STILL = /\b(lake|pond|ponds|reservoir|park|site|greenway|trailhead|streams|mill|bottoms|farms|sp)$/i;
export const tidy = (s) => (SAME[s] || s.split(" / ").pop().replace(/\s*\([^)]*\)/g, "").replace(/\bMid\. /, "Middle ").replace(/\bW\. /, "West ").replace(/\bE\. /, "East ").replace(/\bN\.? (?=[A-Z])/, "North ").replace(/\bS\. /, "South ").replace(/\bR\.$/, "River")).trim();
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const WATERS = (() => {
  const out = HOME_RIVERS.map((r) => ({ id: riverSlug(r.key), key: r.key, name: r.name, st: r.state, county: "", lat: r.lat, lon: r.lon, main: 1 }));
  const add = (name, st, county, lat, lon, from) => {
    const twin = out.filter((w) => w.name === name && w.st === st);
    if (twin.some((w) => miles(w, { lat, lon }) < 30)) return;   // the same river, listed by two counties
    const id = slug(`${name} ${st}`);
    out.push({ id: out.some((w) => w.id === id) ? slug(`${name} ${county.split(/[/,]/)[0]} ${st}`) : id, name, st, county: county.replace(/\s*[/,]\s*/g, " and "), lat, lon, from });
  };
  for (const { code, D } of STOCKING_STATES) for (const w of D.waters) {
    if (code === "TN" && (HOME_IS.test(w.name) || (w.name === "Little River" && w.county === "Blount") || w.types.every((t) => t === "Winter"))) continue;
    if (code === "GA" && HOME_IS.test(w.name)) continue;
    const name = tidy(w.name); if (STILL.test(name) || (/\b(Lake|Pond)\b/.test(name) && !SAME[w.name])) continue;
    const at = w.lat != null ? [w.lat, w.lon] : D.counties[w.county.split(/[/,]/)[0].trim()];
    if (at) add(name, code, w.county, at[0], at[1], w.name);
  }
  for (const [name, st, county, lat, lon] of MORE) add(name, st, county, lat, lon);
  return out.sort((a, b) => (b.main || 0) - (a.main || 0) || a.name.localeCompare(b.name));
})();
const BY_ID = new Map(WATERS.map((w) => [w.id, w]));
export const water = (id) => BY_ID.get(id) || null;
// Any river on either map. Ids with a dot are the US map's own, and only those read its list.
const anyWater = (id) => water(id) || (String(id).includes(".") ? usWater(id) : null);

// The river a club's own words mean ("Caney Fork, Happy Hollow", "the Clinch"), or null. The longest name wins, then the one nearest the club.
const words = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const NAMES = WATERS.map((w) => { const full = words(w.name), short = full.replace(/ river$/, ""); return { w, full, short, re: new RegExp(`\\b${short}\\b(?! (creek|fork|branch|prong|lake|reservoir|pond)\\b)`) }; });
export function waterIn(text, near) {
  const t = words(text), hit = NAMES.filter((n) => ` ${t} `.includes(` ${n.full} `) || n.re.test(t));
  const far = (n) => (near && Number.isFinite(near.lat) ? miles(near, n.w) : 0);
  return hit.filter((n) => far(n) < 400).sort((a, b) => b.short.length - a.short.length || far(a) - far(b)).map((n) => n.w)[0] || null;
}

/* ---------- reading ---------- */
// "Angler" is what sign-in uses when it has no name to go by.
const nameOf = (r, prof) => { const n = prof ? prof.first : firstName(r.name); return !r.named || !n || n === "Angler" || (reservedName(n) && !isAdmin(r)) ? "" : n; };
async function rows(today, id = "") {
  return await q(`select t.id, t.user_id, t.river, t.day, t.named, t.company, u.name, u.email, (u.google_sub is not null) as g, u.cast_color as color
    from cast_trips t join users u on u.id = t.user_id where t.day >= $1${id ? " and t.id = $2" : ""} order by t.at desc limit 400`, id ? [today, id] : [today]);
}
export async function trips(today, viewer = null, us = false) {
  const all = (await rows(today)).filter((r) => (us ? anyWater : water)(r.river)), prof = await profilesFor(all.filter((r) => r.named).map((r) => r.user_id));
  const admin = isAdmin(viewer);
  return all.map((r) => {
    const p = r.named ? prof[r.user_id] : null, you = !!viewer && viewer.id === r.user_id, name = nameOf(r, p);
    return { river: r.river, name, color: COLORS.includes(r.color) ? r.color : COLORS[0], company: r.company, ...(p && name ? { member: p } : {}), ...(you ? { you, named: r.named } : {}), ...(you || admin ? { id: r.id } : {}) };
  });
}
// Fishing trips on the open club calendars, by the club's name and never a member's. One on water that isn't on the map is still listed.
export async function clubTrips(today) {
  const list = await q(`select t.water, t.date, c.id, c.name, c.lat, c.lon from trips t join clubs c on c.id = t.club_id
    where not t.canceled and t.kind = 'fish' and t.date >= $1 and t.date <= $2 and c.state in ('TN', 'NC', 'GA') order by t.date, t.at limit 100`, [today, addDays(today, AHEAD)]);
  return list.map((r) => { const w = waterIn(r.water, r); return { club: r.name, url: "/#club-" + r.id, day: r.date, river: w ? w.id : "", ...(w ? {} : { water: r.water }) }; });
}
// Where someone is going, for their profile card (lib/profiles.js). One without a name on it stays off.
export async function nextTrip(userId, today = todayAt()) {
  const [r] = await q("select t.river, u.cast_color as color from cast_trips t join users u on u.id = t.user_id where t.user_id = $1 and t.named and t.day >= $2 order by t.at desc limit 1", [userId, today]);
  const w = r && anyWater(r.river);
  return w ? { river: w.name, art: figure(COLORS.includes(r.color) ? r.color : COLORS[0]) } : null;
}
// Someone's points. A figure put up before there were points counts as its first spot. `all` is for their own eyes; other people see
// points only from spots they had their name on.
export async function castScore(userId, all = false, today = todayAt()) {
  const [r] = await q(`select greatest((select count(*) from cast_spots where user_id = $1 and (named or $2)),
    (select count(distinct user_id) from cast_trips where user_id = $1 and day >= $3 and (named or $2)))::int as n, (select count(*) from cast_spots where user_id = $1 and day = $3)::int as now`, [userId, all, today]);
  return { spots: r.n, points: r.n * POINTS, ...(all ? { more: r.now < SPOTS_A_DAY } : {}) };
}
// Inside saveTrip's transaction. True when the spot is a new one and there's room left today.
async function claim(q, userId, river, named, had, today) {
  const code = (id) => keyed(`cast-spot:${userId}:${id}`), put = async (id, day, name) => (await q("insert into cast_spots (user_id, spot, day, named) values ($1, $2, $3, $4) on conflict do nothing returning spot", [userId, code(id), day, name])).length > 0;
  await q("select id from users where id = $1 for update", [userId]);   // two saves at once take turns
  const [{ n, now }] = await q("select count(*)::int as n, (count(*) filter (where day = $2))::int as now from cast_spots where user_id = $1", [userId, today]);
  if (!n && had) await put(had.river, addDays(today, -1), had.named);
  if (now < SPOTS_A_DAY && await put(river, today, named)) return true;
  await q("update cast_spots set named = $3 where user_id = $1 and spot = $2", [userId, code(river), named]);
  return false;
}
// The figure standing still, line out: one pose of public/castmap.js, for places that don't load it.
export const figure = (c) => `<svg viewBox="4 8 252 56" width="140" height="31" aria-hidden="true" fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round"><g fill="${c}" stroke="none" transform="rotate(2.29 15 60)"><path d="M12.6 33.6Q15 32.4 17.4 33.8Q19 36 18.4 40L17.8 45.5L20.6 60.5H17.6L15.2 49.5L12.9 60.5H9.8L12 46Q10.8 38 12.6 33.6Z"/><circle cx="16" cy="29.8" r="2.7"/><path d="M12.9 28.9Q13.2 25.6 16 25.6Q18.6 25.6 19 28.3L22 29.1Q17.5 29.9 11.4 29.5Z"/></g><path stroke-width="2.6" d="M16.42 36.5L20.50 39.20L25.58 33.30"/><path stroke-width="2.3" d="M23.85 34.30Q46.06 21.47 61.70 12.44"/><path stroke-width="2" d="M61.70 12.44Q93.37 12.61 109.20 12.86Q125.03 13.11 140.87 13.53Q156.70 13.95 172.53 14.53Q188.37 15.12 204.20 15.88Q220.03 16.63 235.87 17.55Q251.70 18.47 251.70 18.47L251.70 18.47"/></svg>`;

/* ---------- saving ---------- */
export async function saveTrip(user, b, ip, today = todayAt()) {
  const w = anyWater(str(b.river, 80)), day = addDays(today, STAYS);
  if (!w) throw new HttpError(400, "Pick a river from the list.");
  await limit(`cast:${user.id}`, 40, 24 * 3600e3, "That's a lot of changes for one day. Try again tomorrow.");
  await limit(`cast-ip:${ip}`, 120, 24 * 3600e3, "That's a lot of changes from this connection today. Try again tomorrow.");
  if ((await q("select 1 from chat_bans where user_id = $1", [user.id])).length) throw new HttpError(403, "You can't add yourself to the map.");
  await dropPast(today);
  if (COLORS.includes(b.color)) await q("update users set cast_color = $2 where id = $1", [user.id, b.color]);
  // The figure keeps its id when it moves, so the link a friend already has keeps working.
  return await tx(async (q) => {
    const [had] = await q("select id, river, named from cast_trips where user_id = $1 order by at desc limit 1", [user.id]), id = had ? had.id : newId("ct", 8);
    const won = await claim(q, user.id, w.id, b.named !== false, had, today);
    await q("delete from cast_trips where user_id = $1", [user.id]);
    const [r] = await q(`insert into cast_trips (id, user_id, river, day, named, company, at) values ($1, $2, $3, $4, $5, $6, $7)
      on conflict (user_id, day) do update set river = $3, named = $5, company = $6, at = $7 returning id`, [id, user.id, w.id, day, b.named !== false, b.company !== false, Date.now()]);
    return { id: r.id, won: won ? POINTS : 0 };
  });
}
export async function dropPast(today = todayAt()) {
  await q("delete from cast_trips where day < $1", [today]);
  await q("delete from cast_joins j where not exists (select 1 from cast_trips t where t.id = j.trip_id and t.river = j.river)");
}

/* ---------- a friend saying "I'm in" ---------- */
const IN_MAX = 30;   // names on one trip
// Everyone in on a trip, first come first. Whoever's own name it is, or whose trip it is, gets the id that takes it off.
async function joined(tripId, viewer) {
  const list = await q(`select j.id, j.user_id, j.name, t.user_id as host from cast_joins j join cast_trips t on t.id = j.trip_id and t.river = j.river
    where j.trip_id = $1 and t.day >= $2 order by j.at limit ${IN_MAX}`, [tripId, todayAt()]);
  return list.map((r) => { const you = !!viewer && viewer.id === r.user_id; return { name: r.name, ...(you ? { you } : {}), ...(you || (viewer && viewer.id === r.host) || isAdmin(viewer) ? { id: r.id } : {}) }; });
}
export async function joinTrip(user, id, ip, today = todayAt()) {
  const [t] = await q("select id, user_id, river from cast_trips where id = $1 and day >= $2", [id, today]);
  if (!t) throw new HttpError(404, "They're not on the map anymore.");
  if (t.user_id === user.id) throw new HttpError(400, "This one's yours. Text the link to a friend.");
  const name = ownName(user, firstName(user.name));
  if (!name || name === "Angler") throw new HttpError(400, "Add your first name.");
  await limit(`cast-in:${user.id}`, 30, 24 * 3600e3, "That's a lot for one day. Try again tomorrow.");
  await limit(`cast-in-ip:${ip}`, 60, 24 * 3600e3, "That's a lot from this connection today. Try again tomorrow.");
  if ((await q("select 1 from chat_bans where user_id = $1", [user.id])).length) throw new HttpError(403, "You can't add yourself.");
  const [{ n }] = await q("select count(*)::int as n from cast_joins where trip_id = $1 and river = $2 and user_id <> $3", [id, t.river, user.id]);
  if (n >= IN_MAX) throw new HttpError(400, "That trip is full.");
  await q(`insert into cast_joins (id, trip_id, river, user_id, name, at) values ($1, $2, $3, $4, $5, $6)
    on conflict (trip_id, user_id) do update set river = $3, name = $5`, [newId("ci", 8), id, t.river, user.id, name, Date.now()]);
  return { joined: await joined(id, user) };
}
async function leaveTrip(user, id) {
  const gone = await q(`delete from cast_joins j where j.id = $1 and (j.user_id = $2 or $3 or exists (select 1 from cast_trips t where t.id = j.trip_id and t.user_id = $2)) returning trip_id`, [id, user.id, isAdmin(user)]);
  if (!gone.length) throw new HttpError(404, "That name isn't on it anymore.");
  return { joined: await joined(gone[0].trip_id, user) };
}
// The picture in the text. Rivers and colors come from fixed lists, so there are only so many, and each is kept for a week.
const sendPicture = photoRoute(async (req, res) => {
  const id = str(req.query.river, 80), w = anyWater(id), c = COLORS[Number(req.query.c)] || COLORS[0], home = !!water(id);
  if (!w) throw new HttpError(404, "That river isn't on the map.");
  const png = await picture({ river: w, home, shape: home ? "" : usShape(w.st), figure: figure(c) });
  res.statusCode = 200; res.setHeader("Content-Type", "image/png"); res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800");
  res.end(png);
});

const brief = (w) => [w.id, w.name, w.where || `${w.county.split(" and ")[0]}${w.county ? " County, " : ""}${w.st}`, +w.lat.toFixed(3), +w.lon.toFixed(3), w.known || 0, w.st];   // a river as the page wants it, like LIST
const castJson = route(["GET", "POST"], async (req, res) => {
  const query = req.query || {}, op = req.method === "GET" ? str(query.op, 20) : "", today = todayAt();
  if (op === "rivers") {
    const list = query.st ? usList(str(query.st, 2)) : usFind(str(query.q, 60));
    if (!list) throw new HttpError(400, "Pick a state.");
    res.setHeader("Cache-Control", "public, s-maxage=86400, max-age=3600");
    return { rivers: list.map(brief) };
  }
  await ensureSchema();
  const us = !!query.us;
  if (req.method === "GET") {
    if (op === "trip") {
      const user = await currentUser(req), id = str(query.id, 40), [t] = user ? await q("select 1 from cast_trips where id = $1 and user_id = $2", [id, user.id]) : [];
      return { host: !!t, joined: await joined(id, user) };
    }
    if (op === "home" && us) {   // the US map's card: where in its drawing, and which states are lit
      res.setHeader("Cache-Control", "public, s-maxage=30");
      const list = await trips(today, null, true), spot = (t) => { const w = anyWater(t.river); return usXY(w.lon, w.lat).map((v) => +v.toFixed(1)); };
      return { trips: list.slice(0, 20).map((t) => ({ at: spot(t), lon: +anyWater(t.river).lon.toFixed(2), color: t.color })), lit: [...new Set(list.map((t) => anyWater(t.river).st))].map((st) => [st, usShape(st)]) };
    }
    if (op === "home") {
      res.setHeader("Cache-Control", "public, s-maxage=30");
      const at = (id) => { const w = water(id); return [w.lon, w.lat]; };
      return { trips: (await trips(today)).slice(0, 14).map((t) => ({ at: at(t.river), color: t.color })), clubs: (await clubTrips(today)).filter((t) => t.river && t.day <= addDays(today, 13)).slice(0, 6).map((t) => ({ at: at(t.river) })) };
    }
    const user = query.me ? await currentUser(req) : null;
    if (!query.me) res.setHeader("Cache-Control", "public, s-maxage=15");
    const [c] = user ? await q("select cast_color from users where id = $1", [user.id]) : [];
    const list = await trips(today, user, us);
    for (const t of list) if (t.you) t.joined = await joined(t.id, user);
    const clubs = await clubTrips(today), on = us ? [...new Set([...list, ...clubs].map((t) => t.river).filter(Boolean))].map((id) => brief(anyWater(id))) : null;
    return { today, trips: list, clubs: us ? clubs.filter((t) => t.river) : clubs, ...(on ? { rivers: on } : {}), me: user ? { google: !!user.g, admin: isAdmin(user), color: (c && c.cast_color) || "", score: await castScore(user.id, true, today) } : null };
  }
  const user = await requireUser(req), b = readBody(req), what = str(b.op, 20);
  if (what === "save") {
    if (!user.g) throw new HttpError(403, "Sign in with Google to put yourself on the map.");
    return await saveTrip(user, b, clientIp(req), today);
  }
  if (what === "join") return await joinTrip(user, str(b.id, 40), clientIp(req), today);
  if (what === "leave") return await leaveTrip(user, str(b.id, 40));
  if (what === "remove") {
    const gone = await q("delete from cast_trips where id = $1 and (user_id = $2 or $3) returning id", [str(b.id, 40), user.id, isAdmin(user)]);
    if (!gone.length) throw new HttpError(404, "That one isn't on the map anymore.");
    await q("delete from cast_joins where trip_id = $1", [gone[0].id]);
    return {};
  }
  throw new HttpError(400, "That isn't something the map does.");
});

export const castApi = (req, res) => (req.method === "GET" && req.query && req.query.op === "picture" ? sendPicture : castJson)(req, res);

/* ---------- the pages ---------- */
export const CAST_DESC = "See who's fishing on Tennessee, North Carolina and Georgia rivers. Pick a river to put yourself on the map.";
const POINTS_Q = ["How do I get points?", `You get ${POINTS} points each time you move to a new spot, for up to ${SPOTS_A_DAY} new spots a day. Going back to a spot you've already claimed doesn't add points. Your score shows on your profile.`];
const FAQ = [
  ["What do people see?", "Anyone who opens the map can see your first name and the river you picked. They can't see where on the river you'll be or when. If you don't want your name on it, untick \"Show my first name\"."],
  ["How long do I stay on the map?", `You stay on until you pick another river or take yourself off. After ${STAYS} days we take you off.`],
  POINTS_Q,
  ["Which rivers can I pick?", "You can pick any trout river or creek that Tennessee, North Carolina or Georgia stocks, and some other well-known ones."],
  ["What does \"I'm in\" do?", "It adds you to the map on that river."],
  ["Why are clubs on it?", "Anyone can already see a club's calendar here, so we put the clubs' fishing trips on the map too. They show the club's name and don't name any members."],
];
const TIP = "Add yourself to the map to claim your spot.";   // the same in public/castmap.js
const HEAD = `<style>${CAST_CSS}</style><script src="/drawn-map.js" defer></script><script src="/castmap.js" defer></script>`, US_HEAD = HEAD.replace(`<script src="/castmap.js"`, `<script src="/us-map.js" defer></script><script src="/castmap.js"`);
const data = (o) => `<script type="application/json" id="cm-data">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const LIST = WATERS.map((w) => [w.id, w.name, w.county ? `${w.county} County, ${w.st}`.replace(/ and (.*) County/, " and $1 counties") : w.st, +w.lat.toFixed(3), +w.lon.toFixed(3), w.main || 0]);
// Under the home area's map: the whole country with everyone on it (usCard in public/castmap.js, the home page card's drawing). It opens its own page.
const COUNTRY = `<section class="cm-country"><div class="cm-top band"><h2 class="cm-h">US Cast Map</h2><a href="/us-cast-map">Open map</a></div>
<a class="cm-pic" href="/us-cast-map" aria-label="Open the US Cast Map"><img src="/us-map-base.svg" width="509" height="330" alt=""><span id="us-figs"></span></a>
<p class="cm-tip">Claim your spot in any of the 50 states.</p></section>`;
export function castMapPage({ base }) {
  const url = base + "/cast-map", title = `Cast Map: who's fishing where | ${BRAND}`;
  const body = `<div class="cm-top band"><h1 class="cm-h">Cast Map</h1><a href="/us-cast-map" id="cm-us">US Cast Map</a></div>
<p class="lede">See who's fishing where.</p>
<div id="cm" class="cm"><div class="cm-map" id="cm-map"></div><div class="cm-bar" id="cm-bar"><button type="button" class="cta" id="cm-add">I'm fishing</button></div><p class="cm-tip" id="cm-tip">${TIP}</p><div id="cm-below"></div></div>
<noscript><p class="muted">The map needs JavaScript.</p></noscript>
${COUNTRY}
${faqHtml(FAQ.map((x) => x.map(esc)))}`;
  return layout({ base, path: "/cast-map", title, description: CAST_DESC, body, head: HEAD, foot: data({ rivers: LIST, colors: COLORS, zone: ZONE }), image: base + "/cast-map.png", note: "This is what people say they plan to do. Check flows and regulations before you go.", ld: { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base),
    { "@type": "WebPage", "@id": url + "#page", url, name: title, description: CAST_DESC, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" } },
    { "@type": "WebApplication", "@id": url + "#app", name: "Cast Map", url, description: CAST_DESC, applicationCategory: "SportsApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, areaServed: ["TN", "NC", "GA"].map((st) => ({ "@type": "State", name: STATES[st] })), publisher: { "@id": base + "/#org" } }, { ...faqLd(FAQ), "@id": url + "#faq" }] } });
}
// The same map for the whole country. A state with someone fishing in it is lit, so each new state is a small win for whoever adds it.
const US_META = "See who's fishing on rivers in all 50 states. Pick from about 12,500 rivers and creeks to add yourself. It's free.";   // for search results; the page itself says it shorter
const US_FAQ = [
  ["Why are some states gold?", "A state turns gold when someone is fishing there."],
  ["What do people see?", FAQ[0][1]], [FAQ[1][0], FAQ[1][1]], POINTS_Q,
  ["Which rivers can I pick?", "There are about 12,500 rivers and creeks to pick from in all 50 states. The names come from the US Geological Survey."],
];
// What "I'm fishing" offers first while few people are on the map. The page knows no other river until someone is on it or asks for a state.
const US_FIRST = ["mt.madison-river", "tellico", "pa.penns-creek"];
export function usCastPage({ base }) {
  const url = base + "/us-cast-map", title = `US Cast Map: who's fishing in all 50 states | ${BRAND}`;
  const body = `<div class="cm-top band"><h1 class="cm-h">US Cast Map</h1><a href="/cast-map">Tennessee Valley</a></div>
<p class="lede">See who's fishing anywhere in the US.</p>
<div id="cm" class="cm"><div class="cm-map cm-us" id="cm-map"></div><div class="cm-bar" id="cm-bar"><button type="button" class="cta" id="cm-add">I'm fishing</button></div><p class="cm-tip" id="cm-tip">${TIP}</p><div class="cm-lit" id="cm-lit"></div><div id="cm-below"></div></div>
<noscript><p class="muted">The map needs JavaScript.</p></noscript>
${faqHtml(US_FAQ.map((x) => x.map(esc)))}`;
  return layout({ base, path: "/us-cast-map", title, description: US_META, body, head: US_HEAD, foot: data({ us: 1, rivers: US_FIRST.map((id) => brief(anyWater(id))), colors: COLORS }), image: base + "/us-cast-map.png", note: "This is what people say they plan to do. Check flows and regulations before you go.", ld: { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base),
    { "@type": "WebPage", "@id": url + "#page", url, name: title, description: US_META, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" } },
    { "@type": "WebApplication", "@id": url + "#app", name: "US Cast Map", url, description: US_META, applicationCategory: "SportsApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, areaServed: { "@type": "Country", name: "United States" }, publisher: { "@id": base + "/#org" } }, { ...faqLd(US_FAQ), "@id": url + "#faq" }] } });
}
export async function getTrip(id, today = todayAt()) {
  const [r] = await rows(today, id), w = r && anyWater(r.river);
  if (!w) return null;
  const p = r.named ? (await profilesFor([r.user_id]))[r.user_id] : null;
  return { river: w, name: nameOf(r, p), color: COLORS.includes(r.color) ? r.color : COLORS[0] };
}
const the = (n) => (/ (Creek|Run|Brook|Kill|Falls)$/.test(n) ? "" : "the ") + n;   // "the Clinch River", but "Citico Creek"; the same in public/castmap.js
export function tripPage({ base, id, trip }) {
  const path = "/cast-map/" + id;
  if (!trip) return layout({ base, path: "/cast-map", title: `Not on the map anymore | ${BRAND}`, description: CAST_DESC, noindex: true, body: `<h1>They're not on the map anymore</h1><p><a class="cta" href="/cast-map">See who's fishing</a></p>` });
  const us = !water(trip.river.id), who = trip.name || "A friend", say = `${who} is fishing ${the(trip.river.name)}`, where = STATES[trip.river.st];
  const body = `<h1 class="cm-big">${esc(say)}</h1><p class="lede">${esc(where)}</p>
<div class="cm-map cm-one${us ? " cm-us" : ""}" id="cm-map"></div>
<form class="cm-acts" id="cm-join" novalidate><label class="cm-name" id="cm-who" hidden>Your first name<input id="cm-first" maxlength="30" autocomplete="given-name" enterkeyhint="done"></label><button type="submit" class="cta" id="cm-in">I'm in</button><p class="cm-err" id="cm-err" role="alert"></p></form>
<p class="muted cm-mid" id="cm-note">${esc(trip.name || "Your friend")} and anyone else with this link will see your first name.</p>
<ul class="cm-list" id="cm-joined" hidden></ul>
<p class="cm-mid"><a href="${us ? "/us-cast-map" : "/cast-map"}">See who else is fishing</a></p>`;
  return layout({ base, path, title: `${say}, ${where}`, description: "Want to come? Tap I'm in.", noindex: true, body, head: us ? US_HEAD : HEAD, image: `${base}/cast-map/picture/${trip.river.id}?c=${COLORS.indexOf(trip.color)}`, note: "This is what people say they plan to do. Check flows and regulations before you go.",
    foot: data({ ...(us ? { us: 1, rivers: [brief(trip.river)] } : { zone: ZONE, rivers: LIST.filter((r) => r[0] === trip.river.id) }), colors: COLORS, one: { id, river: trip.river.id, color: trip.color, name: trip.name } }) });
}
