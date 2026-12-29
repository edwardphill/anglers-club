// The Trout Map's life list, served by api/forum.js (/api/trout is rewritten to /api/forum?on=trout in vercel.json; see
// lib/board-api.js for why). A list belongs to a person, not to a club, so it works from /trout with no club and follows a
// Google sign-in. Everything here is the caller's own and private, photos too.
//   GET  /api/trout                 the caller's list ([] when nobody is signed in)
//   GET  /api/trout?photo=<id>      one of the caller's photos (JPEG)
//   POST /api/trout { op: "add", species, date?, water?, note?, photo? }     only the species is needed
//   POST /api/trout { op: "edit", id, date, water, note } | { op: "photo", id, photo } | { op: "remove", id }
//   POST /api/trout { op: "hero", species, id }      the photo at the top of that species' card; id "" is the example photo
// Every write answers with the whole list, and `add` with the new fish's id.
import { route, readBody, str, HttpError } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, requireUser, newId, limit } from "./auth.js";
import { validDay, ymd } from "./shops.js";
import { pinPhoto } from "./board.js";

const PHOTOS_PER_DAY = 40;
export async function lifeList(user) {
  if (!user) return [];
  const rows = await q(`select id, species_id, caught_on, water, note, at, hero, (b64 <> '') as photo from catches where user_id = $1 order by at limit 2000`, [user.id]);
  return rows.map((c) => ({ id: c.id, speciesId: c.species_id, caughtOn: c.caught_on, water: c.water, note: c.note, at: c.at, photo: c.photo, hero: c.hero }));
}
function day(v) {
  const d = str(v, 10);
  // A day of slack, because "today" here can still be yesterday where the server is.
  if (d && (!validDay(d) || d > ymd(Date.now() + 86400e3) || d < "1900-01-01")) throw new HttpError(400, "That date doesn't look right. Fix it or leave it blank.");
  return d;
}
function species(v) {
  const s = str(v, 40);
  if (!/^[a-z0-9-]{2,40}$/.test(s)) throw new HttpError(400, "Pick a fish from the list.");
  return s;
}
async function photoOf(user, raw) {
  const p = pinPhoto(raw);
  await limit(`trout-photo:${user.id}`, PHOTOS_PER_DAY, 24 * 3600e3, `That's the day's limit of ${PHOTOS_PER_DAY} photos. Come back tomorrow.`);
  return p.buf.toString("base64");
}
const gone = () => { throw new HttpError(404, "That fish isn't on your list anymore."); };

const json = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  if (req.method === "GET") return { catches: await lifeList(await currentUser(req)) };
  const user = await requireUser(req), b = readBody(req), op = str(b.op, 20), id = str(b.id, 40), now = Date.now();
  let made;
  if (op === "add") {
    const sp = species(b.species), date = day(b.date);
    await limit(`catch:${user.id}`, 200, 3600e3, "That's a lot of fish in an hour. Try again later.");
    const photo = b.photo ? await photoOf(user, b.photo) : "";
    made = newId("k", 6);
    await q("insert into catches (id, user_id, species_id, caught_on, water, note, b64, hero, at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [made, user.id, sp, date, str(b.water, 80), str(b.note, 500), photo, photo ? now : 0, now]);
  } else if (op === "edit") {
    const rows = await q("update catches set caught_on = $3, water = $4, note = $5 where id = $1 and user_id = $2 returning id", [id, user.id, day(b.date), str(b.water, 80), str(b.note, 500)]);
    if (!rows.length) gone();
  } else if (op === "photo") {   // a fish that has no photo yet
    const [c] = await q("select id from catches where id = $1 and user_id = $2 and b64 = ''", [id, user.id]);
    if (!c) gone();
    await q("update catches set b64 = $3, hero = $4 where id = $1 and user_id = $2", [id, user.id, await photoOf(user, b.photo), now]);
  } else if (op === "hero") {
    const sp = species(b.species);
    if (id) {
      const rows = await q("update catches set hero = $4 where id = $1 and user_id = $2 and species_id = $3 and b64 <> '' returning id", [id, user.id, sp, now]);
      if (!rows.length) gone();
    } else await q("update catches set hero = 0 where user_id = $1 and species_id = $2", [user.id, sp]);
  } else if (op === "remove") await q("delete from catches where id = $1 and user_id = $2", [id, user.id]);
  else throw new HttpError(400, "That isn't something the life list does.");
  return { id: made, catches: await lifeList(user) };
});

async function photo(req, res) {
  await ensureSchema();
  const user = await currentUser(req);
  const [r] = user ? await q("select b64 from catches where id = $1 and user_id = $2 and b64 <> ''", [str(req.query.photo, 40), user.id]) : [];
  res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Cache-Control", "private, no-store");
  if (!r) { res.statusCode = 404; res.setHeader("Content-Type", "text/plain; charset=utf-8"); return res.end("Not found"); }
  res.statusCode = 200; res.setHeader("Content-Type", "image/jpeg");
  res.end(Buffer.from(r.b64, "base64"));
}
export async function troutApi(req, res) {
  if (req.method === "GET" && req.query && req.query.photo) {
    try { return await photo(req, res); } catch (e) { console.error(e); res.statusCode = 500; return res.end("Something went wrong."); }
  }
  return json(req, res);
}
