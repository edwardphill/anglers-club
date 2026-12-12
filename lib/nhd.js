// Rivers for the Catch Map, from the USGS National Hydrography Dataset (public domain): the "Flowline - Small Scale"
// layer of https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer, which is NHDPlus (medium resolution,
// 1:100,000) with its network attributes: COMID (one reach), GNIS_NAME, StreamOrde, Hydroseq and LevelPathI (every
// reach of one river, mouth to source, shares a LevelPathI). Answers are cached in nhd_cache, so the map keeps
// working when the USGS server is slow or down.
import { q } from "./db.js";

export const NHD_LAYER = () => (process.env.NHD_LAYER_URL || "https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/4").replace(/\/+$/, "");
export const NHD_CREDIT = "USGS National Hydrography Dataset (NHDPlus), public domain";

// Tennessee with a little room on each side, so rivers run off the edge of the state instead of stopping at it.
export const TN = { w: -90.45, s: 34.9, e: -81.55, n: 36.75 };
// What each zoom band loads. Band 0 is the whole state at once; bands 1 and 2 come in square cells (degrees).
export const BANDS = [
  { where: "StreamOrde >= 5", offset: 0.003, cell: 0 },
  { where: "StreamOrde >= 3", offset: 0.0008, cell: 0.5 },
  { where: "(GNIS_NAME IS NOT NULL OR StreamOrde >= 2)", offset: 0.0002, cell: 0.125 },
];
const FIELDS = "COMID,GNIS_NAME,LevelPathI,StreamOrde,Hydroseq";
const MONTH = 30 * 24 * 3600e3;
const PAGE = 2000;

const lower = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toLowerCase(), v]));
const round5 = (v) => Math.round(v * 1e5) / 1e5;

async function query(params, { timeout = 20000 } = {}) {
  const u = new URL(NHD_LAYER() + "/query");
  const all = { inSR: "4326", outSR: "4326", outFields: FIELDS, returnGeometry: "true", geometryPrecision: "5", f: "json", ...params };
  for (const [k, v] of Object.entries(all)) u.searchParams.set(k, String(v));
  const res = await fetch(u, { signal: AbortSignal.timeout(timeout), headers: { "user-agent": "flyfisher.ai catch map" } });
  if (!res.ok) throw new Error("nhd_http_" + res.status);
  const j = await res.json();
  if (j.error) throw new Error("nhd_error");
  return j;
}

// Every feature matching params, a page at a time (the service returns up to 2000 at once).
async function queryAll(params, maxPages = 8) {
  const out = [];
  for (let page = 0; page < maxPages; page++) {
    const j = await query({ ...params, orderByFields: "OBJECTID", resultOffset: page * PAGE, resultRecordCount: PAGE });
    const f = Array.isArray(j.features) ? j.features : [];
    out.push(...f);
    if (!j.exceededTransferLimit || f.length < PAGE) break;
  }
  return out;
}

// A feature as [comid, name, levelPath, order, hydroseq, coords], coords one list of [lon, lat].
export function compact(f) {
  const a = lower(f.attributes);
  const paths = (f.geometry && Array.isArray(f.geometry.paths)) ? f.geometry.paths : [];
  const coords = [];
  for (const p of paths) for (const c of p) if (Array.isArray(c) && isFinite(c[0]) && isFinite(c[1])) coords.push([round5(+c[0]), round5(+c[1])]);
  return [Number(a.comid) || 0, a.gnis_name ? String(a.gnis_name) : "", Number(a.levelpathi) || 0, Number(a.streamorde) || 0, Number(a.hydroseq) || 0, coords];
}

// Cached JSON by key; refetched after a month, and kept (stale) when a refetch fails.
async function cached(key, make) {
  const [row] = await q("select body, at from nhd_cache where key = $1", [key]);
  if (row && row.at > Date.now() - MONTH) return JSON.parse(row.body);
  try {
    const body = await make();
    await q(
      "insert into nhd_cache (key, body, at) values ($1, $2, $3) on conflict (key) do update set body = excluded.body, at = excluded.at",
      [key, JSON.stringify(body), Date.now()],
    );
    return body;
  } catch (e) {
    if (row) return JSON.parse(row.body);
    throw e;
  }
}

// Which cells (by their south-west corner) a band uses; band 0 has one.
export function cellBox(band, cx, cy) {
  const b = BANDS[band];
  if (!b.cell) return { ...TN };
  return { w: cx, s: cy, e: cx + b.cell, n: cy + b.cell };
}
export function validCell(band, cx, cy) {
  const b = BANDS[band];
  if (!b) return false;
  if (!b.cell) return true;
  const ok = (v, lo, hi) => isFinite(v) && v >= lo - b.cell && v <= hi && Math.abs(v / b.cell - Math.round(v / b.cell)) < 1e-6;
  return ok(cx, TN.w, TN.e) && ok(cy, TN.s, TN.n);
}

// The flowlines a map view needs at one zoom band, for one cell.
export function cellLines(band, cx, cy) {
  const box = cellBox(band, cx, cy), b = BANDS[band];
  const key = `cell:${band}:${(+cx).toFixed(3)}:${(+cy).toFixed(3)}`;
  return cached(key, async () => {
    const f = await queryAll({
      where: b.where,
      geometry: [box.w, box.s, box.e, box.n].join(","), geometryType: "esriGeometryEnvelope", spatialRel: "esriSpatialRelIntersects",
      maxAllowableOffset: b.offset,
    }, band === 0 ? 10 : 6);
    return { band, box, f: f.map(compact).filter((x) => x[5].length > 1) };
  });
}

// One whole river (every reach with this LevelPathI) as a single line from source to mouth, with its name.
export function riverPath(lp) {
  return cached(`path:${lp}`, async () => {
    const f = (await queryAll({ where: `LevelPathI = ${Number(lp)}`, maxAllowableOffset: 0.0006 }, 6)).map(compact).filter((x) => x[5].length > 1);
    if (!f.length) return { lp, name: "", line: [] };
    f.sort((a, b) => b[4] - a[4]);   // highest hydroseq is furthest upstream
    const line = [];
    const d2 = (p, q2) => (p[0] - q2[0]) ** 2 + (p[1] - q2[1]) ** 2;
    for (const x of f) {
      let c = x[5];
      if (line.length) {
        const end = line[line.length - 1];
        if (d2(end, c[c.length - 1]) < d2(end, c[0])) c = c.slice().reverse();
        if (d2(end, c[0]) < 1e-10) c = c.slice(1);
      } else if (f.length > 1) {
        const nxt = f[1][5];
        const tail = (p) => Math.min(d2(p, nxt[0]), d2(p, nxt[nxt.length - 1]));
        if (tail(c[0]) < tail(c[c.length - 1])) c = c.slice().reverse();
      }
      line.push(...c);
    }
    const names = {};
    for (const x of f) if (x[1]) names[x[1]] = (names[x[1]] || 0) + x[5].length;
    const name = Object.entries(names).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
    return { lp, name, line };
  });
}

// Metres between two points (equirectangular; fine at these distances).
export function metres(a, b) {
  const k = Math.PI / 180, x = (b[0] - a[0]) * k * Math.cos(((a[1] + b[1]) / 2) * k), y = (b[1] - a[1]) * k;
  return Math.sqrt(x * x + y * y) * 6371000;
}
function toSegment(p, a, b) {
  const kx = Math.cos(p[1] * Math.PI / 180), dx = (b[0] - a[0]) * kx, dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, (((p[0] - a[0]) * kx) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return metres(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
}

// The river a point is on: the nearest flowline within `radius` metres, or null. Not cached (every point differs).
export async function nearest(lat, lon, radius = 1500) {
  const j = await query({
    where: "1=1", geometry: `${lon},${lat}`, geometryType: "esriGeometryPoint", spatialRel: "esriSpatialRelIntersects",
    distance: radius, units: "esriSRUnit_Meter", resultRecordCount: 200,
  }, { timeout: 12000 });
  const p = [lon, lat];
  let best = null;
  for (const f of (j.features || []).map(compact)) {
    const c = f[5];
    let d = Infinity;
    for (let i = 1; i < c.length; i++) d = Math.min(d, toSegment(p, c[i - 1], c[i]));
    if (c.length === 1) d = metres(p, c[0]);
    // A named river a little further off beats an unnamed ditch right beside the point.
    const score = d * (f[1] ? 1 : 2.5) - f[3] * 20;
    if (!best || score < best.score) best = { score, comid: f[0], name: f[1], lp: f[2], order: f[3], dist: Math.round(d) };
  }
  if (!best || best.dist > radius) return null;
  const { score, ...out } = best;
  return out;
}
