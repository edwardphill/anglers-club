// Makes the Cast Map's link preview (public/cast-map.png, 1200x630): the home card's map with three figures on it. Nobody's real trip.
// The PNG is committed, so this only runs when the look changes.
//     node scripts/make-cast-image.mjs        (needs Playwright with Chromium, like make-brand-images.mjs)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { figure, COLORS } from "../lib/castmap.js";
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || "/")("playwright");
const pub = (f) => fileURLToPath(new URL("../public/" + f, import.meta.url)), uri = (f, t) => `data:${t};base64,${readFileSync(pub(f)).toString("base64")}`;
const K = 1200 / 290, S = 3.1;   // screen pixels per map unit, and per unit of the figure's own drawing
// Feet at the river's longitude and latitude, as in public/castmap.js. dir -1 casts left.
const stand = ([lon, lat, c, dir]) => `<div class="f" style="left:${((lon + 88) * 81.3101 - 214) * K}px;top:${((37.6 - lat) * 100 - 84) * K}px;transform:scaleX(${dir})">${figure(COLORS[c])}</div>`;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>@font-face{font-family:"Anton TV";src:url(${uri("fonts/anton-tv.woff2", "font/woff2")})}@font-face{font-family:Inter;src:url(${uri("fonts/inter-latin.woff2", "font/woff2")});font-weight:100 900}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#FCFAF2;font-family:Inter}.m{position:absolute;left:0;top:0;width:1200px}.f{position:absolute;width:0;height:0}.f svg{position:absolute;left:${-23 * S}px;top:${-56.5 * S}px;width:${116 * S}px;height:${60 * S}px;overflow:visible;filter:drop-shadow(0 0 3px #FCFAF2) drop-shadow(0 0 3px #FCFAF2)}
.b{position:absolute;left:0;right:0;bottom:0;height:172px;background:#0F3D2E;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:0 56px}.b b{display:block;font-size:70px;line-height:1.1;letter-spacing:-.04em}.b span{font-size:31px}.b i{font:400 32px/1.12 "Anton TV";text-transform:uppercase;letter-spacing:.04em;text-align:right;color:#EBC07A}</style>
<img class="m" src="${uri("cast-map-base.svg", "image/svg+xml")}">${[[-84.35, 35.75, 0, 1], [-84.08, 36.2, 2, 1], [-82.3, 35.95, 1, -1]].map(stand).join("")}
<div class="b"><div><b>Cast Map</b><span>See who's fishing where, and when</span></div><i>Tennessee Valley<br>Angler</i></div>`);
await page.evaluate(() => Promise.all([document.fonts.load('10px "Anton TV"'), document.fonts.load("700 10px Inter"), ...[...document.images].map((i) => i.decode())]));
await page.screenshot({ path: pub("cast-map.png") });
await browser.close();
