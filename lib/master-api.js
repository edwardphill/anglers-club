// The Master Angler tracker's API, served by api/forum.js (/api/master is rewritten to /api/forum?on=master in vercel.json;
// see lib/board-api.js for why). Everything here is the caller's own and private,
// except the leaderboard, which anyone can read and leaves out people who took themselves off.
//   GET  /api/master?board=1              the leaderboard: first names and two percentages
//   GET  /api/master                      the caller's fish and standing
//   GET  /api/master?photo=<id>           one of the caller's photos (JPEG)
//   POST /api/master { op: "add", species, inches, date, water, status, photo? } | { op: "photo", id, photo } | { op: "status", id, status } | { op: "remove", id } | { op: "board", on } | { op: "hits", species: [key] }
// Every call answers with the whole list, so the page never has to guess.
import { route, readBody, str, HttpError } from "./http.js";
import { ensureSchema } from "./db.js";
import { requireUser, currentUser } from "./auth.js";
import { catchInput, addCatch, setStatus, setPhoto, photoB64, dropCatch, mine, setBoard, setHits, leaderboard } from "./master.js";

const json = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  if (req.method === "GET" && req.query && req.query.board) return await leaderboard(await currentUser(req));
  const user = await requireUser(req);
  if (req.method === "POST") {
    const b = readBody(req), op = str(b.op, 20), id = str(b.id, 40);
    if (op === "add") await addCatch(user, catchInput(b), b.photo, req);
    else if (op === "photo") await setPhoto(user, id, b.photo, req);
    else if (op === "status") await setStatus(user, id, b.status);
    else if (op === "remove") await dropCatch(user, id);
    else if (op === "hits") await setHits(user, b.species);
    else if (op === "board") await setBoard(user, b.on === true);
    else throw new HttpError(400, "That isn't something the tracker does.");
  }
  return await mine(user);
});

async function photo(req, res) {
  await ensureSchema();
  const b64 = await photoB64(await currentUser(req), str(req.query.photo, 40));
  res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Cache-Control", "private, no-store");
  if (!b64) { res.statusCode = 404; res.setHeader("Content-Type", "text/plain; charset=utf-8"); return res.end("Not found"); }
  res.statusCode = 200; res.setHeader("Content-Type", "image/jpeg"); res.end(Buffer.from(b64, "base64"));
}
export async function masterApi(req, res) {
  if (req.method === "GET" && req.query && req.query.photo) {
    try { return await photo(req, res); } catch (e) { console.error(e); res.statusCode = 500; return res.end("Something went wrong."); }
  }
  return json(req, res);
}
