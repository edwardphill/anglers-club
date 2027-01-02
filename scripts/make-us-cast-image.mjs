// Makes the US Cast Map's link preview (public/us-cast-map.png, 1200x630): the country with a few states lit and people on them. Nobody's real trip.
// The PNG is committed, so this only runs when the look changes.
//     node scripts/make-us-cast-image.mjs        (needs Playwright with Chromium, like make-brand-images.mjs)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { figure, COLORS } from "../lib/castmap.js";
import { usXY } from "../lib/us-proj.js";
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || "/")("playwright");
const pub = (f) => fileURLToPath(new URL("../public/" + f, import.meta.url)), uri = (f, t) => `data:${t};base64,${readFileSync(pub(f)).toString("base64")}`;
const M = JSON.parse(readFileSync(new URL("../data/us-map.json", import.meta.url), "utf8")), K = 1.02, L = 20, T = 14, S = 1.25;
const stand = ([lon, lat, c, dir]) => { const [x, y] = usXY(lon, lat); return `<div class="f" style="left:${L + x * K}px;top:${T + y * K}px;transform:scaleX(${dir})">${figure(COLORS[c])}</div>`; };
const lit = ["MT", "CO", "TN", "PA", "MI", "AR", "OR"].map((k) => `<path d="${M.states[k]}" fill="#EBB95E" stroke="#5E6F64" stroke-width="1.2"/>`).join("");
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>@font-face{font-family:"Anton TV";src:url(${uri("fonts/anton-tv.woff2", "font/woff2")})}@font-face{font-family:Fraunces;src:url(${uri("fonts/fraunces-head.woff2", "font/woff2")})}@font-face{font-family:Source Sans;size-adjust:106%;src:url(${uri("fonts/source-sans-latin.woff2", "font/woff2")});font-weight:100 900}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;position:relative;background:#F1F4F4;font-family:Source Sans}svg.m{position:absolute;left:${L}px;top:${T}px;width:${1018 * K}px;height:${660 * K}px;overflow:visible}.f{position:absolute;width:0;height:0}.f svg{position:absolute;left:${-11 * S}px;top:${-52.5 * S}px;width:${252 * S}px;height:${56 * S}px}
.b{position:absolute;left:0;right:0;bottom:0;height:150px;background:#0F3D2E;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:0 56px}.b b{display:block;font-family:Fraunces;font-weight:400;font-size:62px;line-height:1.1;letter-spacing:-.015em}.b span{font-size:29px;color:#EBC07A}.b i{font:400 32px/1.12 "Anton TV";text-transform:uppercase;text-align:right}</style>
<svg class="m" viewBox="0 0 1018 660" fill="none" stroke-linejoin="round">${Object.values(M.states).map((d) => `<path d="${d}" fill="#FFFFFF" stroke="#5E6F64" stroke-width="1"/>`).join("")}${lit}<path d="${M.big}" stroke="#3A8FB5" stroke-width="1.4"/><path d="${M.lakes}" fill="#BFE0EE"/>${M.peaks.map(([a]) => `<path d="${a}" fill="#FFFFFF" stroke="#A3B1AB"/>`).join("")}</svg>
${[[-111.6, 45.5, 0, 1], [-105.4, 39.1, 4, 1], [-84.35, 35.75, 0, -1], [-77.2, 40.8, 2, -1], [-84.5, 44.6, 3, -1], [-92.5, 36.2, 1, 1], [-121.2, 44.6, 5, 1]].map(stand).join("")}
<div class="b"><div><b>US Cast Map</b><span>See who's fishing around the country</span></div><i>Tennessee Valley<br>Angler</i></div>`);
await page.evaluate(() => Promise.all([document.fonts.load('10px "Anton TV"'), document.fonts.load("10px Fraunces"), document.fonts.load("700 10px Source Sans")]));
await page.screenshot({ path: pub("us-cast-map.png") });
await browser.close();
