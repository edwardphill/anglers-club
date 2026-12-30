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
const cookieKey = (req) => (/(?:^|;\s*)grouse=([A-Za-z0-9_-]+)/.exec(String((req.headers && req.headers.cookie) || "")) || [])[1];
const TYPES = { html: "text/html; charset=utf-8", json: "application/json; charset=utf-8", csv: "text/csv; charset=utf-8" };
const out = (status, type, body, more = {}) => ({ status, type, cache: "private, no-store", body, robots: "noindex", ...more });

export function grouse(req, base, file) {
  const given = String((req.query && req.query.key) || "");
  if (!file && given) {
    if (unlock(given)) return out(302, TYPES.html, "", { location: "/grouse", cookie: `grouse=${given}; Path=/grouse; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax` });
    return out(200, TYPES.html, gate(base, true));
  }
  const files = unlock(cookieKey(req));
  if (file) return files && Object.hasOwn(files, file) ? out(200, TYPES[file.split(".").pop()] || "text/plain; charset=utf-8", files[file]) : out(404, "text/plain; charset=utf-8", "Not found");
  return out(200, TYPES.html, files ? files["index.html"] : gate(base));
}
// The page everyone else sees: what the map is, a picture of it (scripts/grouse-teaser.mjs) and how to get in.
const IG = "https://www.instagram.com/epassanohill/";
const gate = (base, stale) => layout({ base, path: "/grouse", noindex: true, note: "", head: BIRD_HEAD, title: "Find a grouse in Tennessee | Tennessee Valley Angler", description: "A map of ruffed grouse sightings in Tennessee, and the public land to try first.",
  body: birdBody(birdBySlug("grouse"), `<h1>Find a grouse in Tennessee</h1>${stale ? `<p class="muted">That link doesn't work anymore. Send a DM for a new one.</p>` : ""}${seasonLine(birdBySlug("grouse"), today())}`, `<p style="font-size:1.1rem;max-width:38em">The grouse map puts more than 740 ruffed grouse sightings in one place, going back to 1969. It also covers the public land to try first, the cover to look for and how the season works.</p>
<p><a class="cta" href="${IG}" rel="noopener">DM @epassanohill for access</a></p>
<picture><source media="(max-width:640px)" srcset="/grouse-map-phone.svg" width="359" height="163"><img src="/grouse-map-wide.svg" width="904" height="385" alt="Map of ruffed grouse sightings in Tennessee, thickest in the Smokies and the northeast mountains, with more across the Cumberland Plateau." style="display:block;width:100%;height:auto;border-radius:12px;border:1px solid #D2CBB4;box-sizing:border-box"></picture>
<p class="muted">Each dot is a sighting, with its location rounded. The full map has exact spots and dates.</p>`, true) });
