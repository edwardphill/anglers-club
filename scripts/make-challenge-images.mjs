// Writes the three-state challenge's fixed pictures to public/challenge: the badge (SVG) and the link previews (1200x630),
// one for the challenge and one for whoever finishes first. Run it when the badge or the year changes; the files are committed.
//     node scripts/make-challenge-images.mjs        (needs Playwright with Chromium, like make-brand-images.mjs)
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { badgeSvg } from "../lib/challenge-badge.js";
import { CHALLENGE } from "../lib/brand.js";
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || "/")("playwright");
const pub = (f) => fileURLToPath(new URL("../public/" + f, import.meta.url)), uri = (f, t) => `data:${t};base64,${readFileSync(pub(f)).toString("base64")}`;
const { year } = CHALLENGE, have = ["TN", "NC", "GA"];
mkdirSync(pub("challenge"), { recursive: true });
writeFileSync(pub(`challenge/badge-${year}.svg`), badgeSvg({ have, year, size: 400 }));
const browser = await chromium.launch();
for (const first of [false, true]) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<style>@font-face{font-family:"Anton TV";src:url(${uri("fonts/anton-tv.woff2", "font/woff2")})}*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;background:#FAF8F1;position:relative;font-family:"Anton TV";text-transform:uppercase}.b{position:absolute;left:64px;top:44px;width:450px}.b svg{width:100%;height:auto;display:block}.t{position:absolute;left:572px;top:92px;color:#0F3D2E;font-size:84px;line-height:1.12;letter-spacing:.02em}.t i{font-style:normal;color:#1F7A57}.t small{display:block;font-size:33px;color:#A8321F;margin-top:22px;letter-spacing:.04em}.r{position:absolute;left:0;bottom:0;width:1200px;height:104px;display:block}</style>
<div class="b">${badgeSvg({ have, year, first })}</div><div class="t">${first ? "First to<br>finish the" : "A trout in<br>TN, NC and GA"}<br><i>${first ? "three states" : `in ${year}`}</i><small>Tennessee Valley Angler</small></div><img class="r" src="${uri("ridge.svg", "image/svg+xml")}">`);
  await page.evaluate(() => Promise.all([document.fonts.load('10px "Anton TV"'), ...[...document.images].map((i) => i.decode())]));
  await page.screenshot({ path: pub(`challenge/share-${year}${first ? "-first" : ""}.png`) });
}
await browser.close();
