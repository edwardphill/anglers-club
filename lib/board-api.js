// The Fly Board's API, served by api/forum.js: /api/board is rewritten to /api/forum?on=board in vercel.json, because
// Vercel's Hobby plan allows 12 functions and the site uses all of them. Looking is open (the pages are server-rendered in api/page.js); pinning needs a name.
//   GET  /api/board?photo=<id>     a photo (JPEG); public at /fly-board/photo/<id>.jpg once it is live
//   GET  /api/board?op=me          the caller's own photos and flyers with the messages about them, and for the admin the ones waiting
//   GET  /api/board?op=challenge   the caller's progress in the three-state challenge (lib/challenge.js)
//   POST /api/board { op: "fill", id, state, date, fish }     fills in what a photo of the caller's was missing for the challenge
//   POST /api/board { op: "pin", photo, fish, inches, river, state, date, fly, hand, website }
//   POST /api/board { op: "flyer", kind: "sale" | "event", title, body, price, place, starts, ends, time, photo, website }     the photo is optional
//   POST /api/board { op: "ask", id, name, contact, message, website }     writes to the person who posted a flyer
//   POST /api/board { op: "seen", ids } | { op: "ask-remove", id }     that person, on the messages they got
//   POST /api/board { op: "report" | "remove" | "approve", id }     approve is the site admin's
// "website" is a field people never see: anything written in it is a bot, and the photo is dropped without an error.
import { route, readBody, str, clientIp, HttpError } from "./http.js";
import { ensureSchema } from "./db.js";
import { requireUser, currentUser, limit, keyed } from "./auth.js";
import { isAdmin } from "./shops.js";
import { flyerInput, createFlyer, askInput, createAsk, asksFor, seenAsks, removeAsk } from "./flyers.js";
import { pinInput, pinPhoto, createPin, pinB64, reportPin, removePin, approvePin, heldPins, ownPins, pinPath } from "./board.js";
import { counts, progress, fillIn, added } from "./challenge.js";

const json = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  if (req.method === "GET") {
    if (str(req.query && req.query.op, 20) === "challenge") return await progress(await currentUser(req));
    if (str(req.query && req.query.op, 20) !== "me") throw new HttpError(400, "That isn't something the board does.");
    const user = await currentUser(req);
    return { admin: isAdmin(user), own: user ? await ownPins(user) : [], asks: user ? await asksFor(user) : [], held: isAdmin(user) ? await heldPins() : [] };
  }
  const b = readBody(req), op = str(b.op, 20), id = str(b.id, 40);
  const user = await requireUser(req);
  if (op === "pin") {
    if (typeof b.website === "string" && b.website.trim()) return { ok: true, url: "/fly-board" };
    const input = pinInput(b), photo = pinPhoto(b.photo);
    // New names are free, so the address is limited too.
    await limit(`board-ip:${clientIp(req)}`, 20, 24 * 3600e3, "That's a lot of photos from this connection today. Try again tomorrow.");
    const p = await createPin(user, input, photo);
    const counted = p.status === "live" && counts({ ...input, date: input.caught_on, riverKey: input.river_key });
    // The photo is already up, so nothing about the challenge may turn this into an error (a retry would pin it twice).
    return { ok: true, status: p.status, url: pinPath(p), challenge: counted ? input.state : "", added: counted ? await added(user, p.id).catch((e) => { console.error(e); return null; }) : null };
  }
  if (op === "fill") {
    await limit(`board-fill-ip:${clientIp(req)}`, 100, 24 * 3600e3, "That's a lot of changes from this connection today. Try again tomorrow.");
    return await fillIn(user, id, b);
  }
  if (op === "flyer") {
    if (typeof b.website === "string" && b.website.trim()) return { ok: true, url: "/fly-board" };
    const input = flyerInput(b), photo = b.photo ? pinPhoto(b.photo) : null;
    await limit(`board-ip:${clientIp(req)}`, 20, 24 * 3600e3, "That's a lot of posts from this connection today. Try again tomorrow.");
    const p = await createFlyer(user, input, photo);
    return { ok: true, status: p.status, url: pinPath(p) };
  }
  if (op === "ask") {
    if (typeof b.website === "string" && b.website.trim()) return { ok: true };
    const input = askInput(b);
    await limit(`board-ask-ip:${clientIp(req)}`, 30, 24 * 3600e3, "That's a lot of messages from this connection today. Try again tomorrow.");
    return await createAsk(user, id, input);
  }
  if (op === "seen") return await seenAsks(user, b.ids);
  if (op === "ask-remove") return await removeAsk(user, id);
  if (op === "report") return await reportPin(user, id, keyed("report:" + clientIp(req)));
  if (op === "remove") return await removePin(user, id);
  if (op === "approve") return await approvePin(user, id);
  throw new HttpError(400, "That isn't something the board does.");
});

async function photo(req, res) {
  await ensureSchema();
  const p = await pinB64(str(req.query.photo, 40).replace(/\.jpe?g$/i, ""), await currentUser(req));
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (!p) { res.statusCode = 404; res.setHeader("Cache-Control", "no-store"); res.setHeader("Content-Type", "text/plain; charset=utf-8"); return res.end("Not found"); }
  res.statusCode = 200;
  res.setHeader("Content-Type", "image/jpeg");
  // An hour, not forever: a photo that is taken down should disappear.
  res.setHeader("Cache-Control", p.live ? "public, max-age=3600, s-maxage=3600" : "private, no-store");
  res.end(Buffer.from(p.b64, "base64"));
}

export async function boardApi(req, res) {
  if (req.method === "GET" && req.query && req.query.photo) {
    try { return await photo(req, res); } catch (e) { console.error(e); res.statusCode = 500; return res.end("Something went wrong."); }
  }
  return json(req, res);
}
