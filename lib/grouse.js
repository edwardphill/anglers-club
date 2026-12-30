// The Tennessee grouse map, for people Edward has given the link to. The report is sealed in data/grouse-sealed.json
// (scripts/lock_grouse.mjs), and the key is in the link: /grouse?key=<key>. A right key is kept in a cookie so the address
// can drop it. Everyone else gets a short page saying how to ask.
import { readFileSync } from "node:fs";
import { createDecipheriv, createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { layout } from "./pages.js";
import { birdBySlug, today } from "./hunting.js";
import { seasonLine } from "./hunting-pages.js";
import { birdBody, BIRD_HEAD } from "./bird-look.js";

let sealed = null, open = null;   // the last key that worked, and what it opened
function unlock(key) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(key || "")) return null;
  if (open && open.key === key) return open.files;
  sealed = sealed || JSON.parse(readFileSync(new URL("../data/grouse-sealed.json", import.meta.url), "utf8"));
  try {
    const d = createDecipheriv("aes-256-gcm", createHash("sha256").update(key).digest(), Buffer.from(sealed.iv, "base64"), { authTagLength: 16 }); d.setAuthTag(Buffer.from(sealed.tag, "base64"));
    open = { key, files: JSON.parse(gunzipSync(Buffer.concat([d.update(Buffer.from(sealed.box, "base64")), d.final()])).toString("utf8")) };
    return open.files;
  } catch { return null; }
}
// The onX file (scripts/lock_grouse_onx.mjs), opened with GROUSE_ONX_KEY from Vercel. Without that key the download isn't offered.
const ONX = "TN-Grouse-Since-2000.gpx";
let onxFile = null;
function onx() {
  const key = process.env.GROUSE_ONX_KEY; if (!key) return null;
  if (onxFile && onxFile.key === key) return onxFile.body;
  try {
    const s = JSON.parse(readFileSync(new URL("../data/grouse-onx-sealed.json", import.meta.url), "utf8"));
    const d = createDecipheriv("aes-256-gcm", createHash("sha256").update(key).digest(), Buffer.from(s.iv, "base64"), { authTagLength: 16 }); d.setAuthTag(Buffer.from(s.tag, "base64"));
    onxFile = { key, body: gunzipSync(Buffer.concat([d.update(Buffer.from(s.box, "base64")), d.final()])).toString("utf8") };
    return onxFile.body;
  } catch { return null; }
}
// Goes above the report's own downloads. The report is sealed, so this is added as it's served.
const ONX_BOX = `<div id="onx" style="margin:0 0 28px"><h3 style="margin-top:0">The spots for onX (free)</h3>
<p><strong><a href="/grouse/data/${ONX}" download>${ONX}</a></strong></p>
<p>488 spots with grouse sightings since 2000. In onX Hunt, tap My Content, then Import, and pick this file. onX needs a paid membership to import.</p>
<p>Hunting isn't allowed in Great Smoky Mountains National Park. Spots known to be in the park say so, but check the boundary yourself. Some spots are only approximate and say so. Check who owns the land before you go.</p>
<p>Sightings come from eBird and GBIF. For personal use, not for resale.</p></div>\n`;
export function withOnx(html) {
  const at = html.search(/<h3[^>]*>Combined dataset \(download\)<\/h3>/);
  return at < 0 ? html.replace("</body>", () => ONX_BOX + "</body>") : html.slice(0, at) + ONX_BOX + html.slice(at);
}
// The report was sealed asking unpkg.com for Leaflet, which the site's security policy doesn't allow. The same files are in public/grouse/leaflet.
export const ownLeaflet = (html) => html.replaceAll("https://unpkg.com/leaflet@1.9.4/dist/", "/grouse/leaflet/");
const cookieKey = (req) => (/(?:^|;\s*)grouse=([A-Za-z0-9_-]+)/.exec(String((req.headers && req.headers.cookie) || "")) || [])[1];
const TYPES = { html: "text/html; charset=utf-8", json: "application/json; charset=utf-8", csv: "text/csv; charset=utf-8", gpx: "application/gpx+xml; charset=utf-8" };
const out = (status, type, body, more = {}) => ({ status, type, cache: "private, no-store", body, robots: "noindex", ...more });

export function grouse(req, base, file) {
  const given = String((req.query && req.query.key) || "");
  if (!file && given) {
    if (unlock(given)) return out(302, TYPES.html, "", { location: "/grouse", cookie: `grouse=${given}; Path=/grouse; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax` });
    return out(200, TYPES.html, gate(base, true));
  }
  const files = unlock(cookieKey(req));
  if (file === ONX) { const body = files && onx(); return body ? out(200, TYPES.gpx, body) : out(404, "text/plain; charset=utf-8", "Not found"); }
  if (file) return files && Object.hasOwn(files, file) ? out(200, TYPES[file.split(".").pop()] || "text/plain; charset=utf-8", files[file]) : out(404, "text/plain; charset=utf-8", "Not found");
  return out(200, TYPES.html, files ? ownLeaflet(onx() ? withOnx(files["index.html"]) : files["index.html"]) : gate(base));
}
// The page everyone else sees: what the map is, a picture of it (scripts/grouse-teaser.mjs) and how to get in.
const IG = "https://www.instagram.com/epassanohill/";
const gate = (base, stale) => layout({ base, path: "/grouse", noindex: true, note: "", head: BIRD_HEAD, title: "Find a grouse in Tennessee | Tennessee Valley Angler", description: "A map of ruffed grouse sightings in Tennessee, and the public land to try first.",
  body: birdBody(birdBySlug("grouse"), `<h1>Find a grouse in Tennessee</h1>${stale ? `<p class="muted">That link doesn't work anymore. Send a DM for a new one.</p>` : ""}${seasonLine(birdBySlug("grouse"), today())}`, `<p style="font-size:1.1rem;max-width:38em">The grouse map puts more than 740 ruffed grouse sightings in one place, going back to 1969. It also covers the public land to try first, the cover to look for and how the season works.${onx() ? " You also get a free file of the spots to load into onX." : ""}</p>
<p><a class="cta" href="${IG}" rel="noopener">DM @epassanohill for access</a></p>
<picture><source media="(max-width:640px)" srcset="/grouse-map-phone.svg" width="359" height="163"><img src="/grouse-map-wide.svg" width="904" height="385" alt="Map of ruffed grouse sightings in Tennessee, thickest in the Smokies and the northeast mountains, with more across the Cumberland Plateau." style="display:block;width:100%;height:auto;border-radius:12px;border:1px solid #D2CBB4;box-sizing:border-box"></picture>
<p class="muted">Darker red means more sightings. The full map has exact spots and dates.</p>`, true) });
