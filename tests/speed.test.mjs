// What keeps the pages quick: photos sent small, scripts and the typeface kept by the browser, nothing asked of Google Fonts.
// Usage: node tests/speed.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { sendPhoto } from "../lib/resize.js";
import { stamp } from "../lib/analytics.js";
import { layout } from "../lib/pages.js";

const send = async (query, buf) => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { this.body = b; } }; await sendPhoto({ query }, r, buf.toString("base64")); return r; };
const noise = Buffer.from(Array.from({ length: 900 * 1200 * 3 }, (_, i) => (i * 7919 + (i >> 5) * 31) % 256));
const photo = await sharp(noise, { raw: { width: 900, height: 1200, channels: 3 } }).jpeg({ quality: 82 }).toBuffer();
let r = await send({}, photo);
assert.ok(r.body.equals(photo) && r.h["Content-Type"] === "image/jpeg", "as it was without a width");
r = await send({ w: "640" }, photo);
const m = await sharp(r.body).metadata(); assert.deepEqual([m.width, m.format, r.h["Content-Type"]], [640, "webp", "image/webp"]); assert.ok(r.body.length < photo.length);
assert.ok((await send({ w: "641" }, photo)).body.equals(photo), "only the widths on the list");
const real = console.error; console.error = () => {};
assert.equal((await send({ w: "640" }, Buffer.from("not a photo"))).body.toString(), "not a photo", "sent as it is when it can't be made smaller"); console.error = real;

assert.equal(stamp('<script src="/chat.js" defer></script><script src="/app.js?v=1"></script><script src="https://x.com/a.js"></script>', "abc"), '<script src="/chat.js?v=abc" defer></script><script src="/app.js?v=1"></script><script src="https://x.com/a.js"></script>');
assert.equal(stamp('<script src="/chat.js" defer></script>', ""), '<script src="/chat.js" defer></script>');

const page = layout({ base: "https://x.test", path: "/x", title: "T", description: "D", body: "" }), home = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
for (const h of [page, home]) assert.ok(h.includes("/fonts/source-sans-latin.woff2") && h.includes('src="/tap.js"') && !/fonts\.g(oogleapis|static)\.com/.test(h));
// A press shrinks what's under it. A wide one, like a section's heading, would shrink out from under a press near its edge and lose the click.
{ const tap = (await import("node:fs")).readFileSync("public/tap.js", "utf8"); assert.match(tap, /\[data-down=wide\]\{scale:none\}/); assert.match(tap, /offsetWidth > 200 \? "wide"/); }
console.log("ok speed");
