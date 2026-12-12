// GET /api/nhd: Tennessee rivers for the Catch Map, from the USGS National Hydrography Dataset (lib/nhd.js).
//   ?band=0                      the state's big rivers (stream order 5 and up), for the zoomed-out map
//   ?band=1|2&cx=<lon>&cy=<lat>  one cell of smaller streams (0.5 or 0.125 degrees; cx, cy its south-west corner)
//   ?path=<LevelPathI>           one whole river as a single line, source to mouth, with its name
//   ?near=<lat>,<lon>            the river at a point: {river: {comid, name, lp, order, dist}} or {river: null}
// Public data, open to everyone; cached in the database and at Vercel's edge.
import { route, str, HttpError } from "../lib/http.js";
import { ensureSchema } from "../lib/db.js";
import { cellLines, riverPath, nearest, validCell, NHD_CREDIT } from "../lib/nhd.js";
import { limit } from "../lib/auth.js";
import { clientKey } from "../lib/http.js";

const DOWN = "The USGS river service isn't answering right now. Try again in a minute.";
const edge = (res, days) => res.setHeader("Cache-Control", `public, max-age=3600, s-maxage=${days * 86400}, stale-while-revalidate=${days * 86400}`);

export default route(["GET"], async (req, res) => {
  await ensureSchema();
  const qy = req.query || {};
  if (qy.near !== undefined) {
    const [lat, lon] = str(qy.near, 40).split(",").map(Number);
    if (!(lat > 24 && lat < 50 && lon > -125 && lon < -66)) throw new HttpError(400, "That spot isn't in the United States.");
    await limit(`nhdnear:${clientKey(req)}`, 120, 3600e3, "That's a lot of lookups in an hour. Try again later.");
    let river;
    try { river = await nearest(lat, lon); } catch { throw new HttpError(502, DOWN); }
    return { river, credit: NHD_CREDIT };
  }
  if (qy.path !== undefined) {
    const lp = Number(str(qy.path, 20));
    if (!Number.isInteger(lp) || lp <= 0) throw new HttpError(400, "That isn't a river id.");
    let out;
    try { out = await riverPath(lp); } catch { throw new HttpError(502, DOWN); }
    edge(res, 7);
    return { ...out, credit: NHD_CREDIT };
  }
  const band = Number(str(qy.band, 2) || "0");
  const cx = Number(str(qy.cx, 20) || "0"), cy = Number(str(qy.cy, 20) || "0");
  if (!validCell(band, cx, cy)) throw new HttpError(400, "That map cell isn't in Tennessee.");
  let out;
  try { out = await cellLines(band, cx, cy); } catch { throw new HttpError(502, DOWN); }
  edge(res, 7);
  return { ...out, credit: NHD_CREDIT };
});
