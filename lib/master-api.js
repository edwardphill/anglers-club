// The Master Angler tracker's API, served by api/forum.js (/api/master is rewritten to /api/forum?on=master in vercel.json;
// see lib/board-api.js for why). Everything here is the caller's own and private.
//   GET  /api/master                      the caller's fish and standing
//   POST /api/master { op: "add", species, inches, date, water, status } | { op: "status", id, status } | { op: "remove", id }
// Every call answers with the whole list, so the page never has to guess.
import { route, readBody, str, HttpError } from "./http.js";
import { ensureSchema } from "./db.js";
import { requireUser } from "./auth.js";
import { catchInput, addCatch, setStatus, dropCatch, mine } from "./master.js";

export const masterApi = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  const user = await requireUser(req);
  if (req.method === "POST") {
    const b = readBody(req), op = str(b.op, 20), id = str(b.id, 40);
    if (op === "add") await addCatch(user, catchInput(b));
    else if (op === "status") await setStatus(user, id, b.status);
    else if (op === "remove") await dropCatch(user, id);
    else throw new HttpError(400, "That isn't something the tracker does.");
  }
  return await mine(user);
});
