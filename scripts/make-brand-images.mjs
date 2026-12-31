// Makes the share image (public/og.png, 1200x630) and the home-screen icon (public/apple-touch-icon.png, 180x180) and the search-result icon (public/icon-192.png) from the
// site's own font, public/ridge.svg and public/favicon.svg. The PNGs are committed, so this only runs when the look changes.
//     node scripts/make-brand-images.mjs        (needs Playwright with Chromium installed globally; it isn't a dependency)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TAGLINE } from "../lib/brand.js";
const { chromium } = createRequire("/")("playwright");
const pub = (f) => new URL("../public/" + f, import.meta.url);
const uri = (f, type) => `data:${type};base64,${readFileSync(pub(f)).toString("base64")}`;
const browser = await chromium.launch();
async function shot(width, height, html, file) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<style>@font-face{font-family:"Anton TV";src:url(${uri("fonts/anton-tv.woff2", "font/woff2")})}*{margin:0;box-sizing:border-box}body{width:${width}px;height:${height}px;overflow:hidden;position:relative;background:#F6F8F6}img{display:block}</style>${html}`);
  await page.evaluate(() => Promise.all([document.fonts.load('10px "Anton TV"'), ...[...document.images].map((i) => i.decode())]));
  await page.screenshot({ path: fileURLToPath(pub(file)) });
  await page.close();
}
await shot(1200, 630, `<style>.l{position:absolute;top:44px;left:0;right:0;display:grid;justify-content:center;gap:.1em;font:400 84px/1 "Anton TV";text-transform:uppercase;color:#A8321F}.l *{letter-spacing:.04em;margin-right:-.04em;white-space:nowrap}.l b{font-weight:400;font-size:2.5em;line-height:.92}p{position:absolute;top:362px;width:100%;text-align:center;font:500 31px/1 Inter,sans-serif;color:#0C1A14}img{position:absolute;bottom:0;width:1200px;height:200px}</style>
<div class="l"><span>Tennessee Valley</span><b>Angler</b></div><p>${TAGLINE}</p><img src="${uri("ridge.svg", "image/svg+xml")}">`, "og.png");
const square = readFileSync(pub("favicon.svg"), "utf8").replace(' rx="10"', "");   // the phone rounds the corners itself
await shot(180, 180, `<img width="180" height="180" src="data:image/svg+xml;base64,${Buffer.from(square).toString("base64")}">`, "apple-touch-icon.png");
await shot(192, 192, `<img width="192" height="192" src="data:image/svg+xml;base64,${Buffer.from(square).toString("base64")}">`, "icon-192.png");   // for Google results, which don't list SVG as supported
await browser.close();
console.log("wrote og.png, apple-touch-icon.png and icon-192.png");
