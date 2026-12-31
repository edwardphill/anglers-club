// The look of the hunting pages, taken from the grouse report (scripts/sync_grouse.py): Audubon's print of the bird across
// the top, a dark green plaque over it, a tweed band, linen paper and Libre Caslon. birdLook(bird) gives layout() what it
// needs; put the page's title in plaque().
import { esc } from "./pages.js";

const TWEED = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Cdefs%3E%3Cpattern id='h' width='16' height='8' patternUnits='userSpaceOnUse'%3E%3Cpath d='M0 8L8 0M-2 2L2-2M6 10L10 6M8 0L16 8M14-2L18 2' stroke='%23586550' stroke-width='1.7' fill='none'/%3E%3C/pattern%3E%3C/defs%3E%3Crect width='96' height='96' fill='url(%23h)'/%3E%3C/svg%3E")`;
const CSS = `@font-face{font-family:"Libre Caslon Display";src:url(/fonts/libre-caslon-display.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Libre Caslon Text";src:url(/fonts/libre-caslon-text.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Libre Caslon Text";font-weight:700;src:url(/fonts/libre-caslon-text-bold.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Libre Caslon Text";font-style:italic;src:url(/fonts/libre-caslon-text-italic.woff2) format("woff2");font-display:swap}
:root{--ground:#e6e7dd;--paper:#f3f3ec;--ink:#20251d;--muted:#525a4c;--hair:#b9bcab;--green:#2b3527;--deep:#2b3527;--loden:#2b3527;--disp:"Libre Caslon Display","Libre Caslon Text",Georgia,serif;--text:"Libre Caslon Text",Georgia,serif}
.ridge{display:none}main{max-width:none;padding:0;font-family:var(--text);line-height:1.7}
.bh{margin:0;border-bottom:4px solid var(--loden)}.bh::before{content:"";display:block;height:18px;background:#3c4735 ${TWEED}}
.bh img{display:block;width:100%;height:min(66vh,640px);object-fit:cover;object-position:50% 12%}.bh.low img{height:min(38vh,340px);object-position:50% 0}
.bp{position:relative;background:var(--loden);color:#f0f0e6;max-width:760px;margin:-88px auto 0;padding:clamp(24px,4vw,44px)}
.bp h1{font:400 clamp(2rem,4.6vw,3rem)/1.1 var(--disp);letter-spacing:0;margin:0;color:inherit;text-wrap:balance}.bp p{margin:14px 0 0;font-size:1.06rem}.bp .now{font-weight:700}
.bp a{color:inherit}.bp .muted,.bp .meta{color:#d3d7c6}
/* the season bar: gold where the season is open, a line at today */
.sg{margin:44px 0 24px;font:500 .78rem/1 var(--sans)}.sg.named{display:grid;grid-template-columns:auto 1fr;gap:0 18px}.sn{display:grid;grid-auto-rows:28px;align-items:center;font-size:.88rem}.sp{position:relative}
.sb{display:block;position:relative;height:6px;background:rgba(240,240,230,.16)}.named .sp{padding-top:11px}.named .sb{margin-bottom:22px}.named .sm{margin-top:-10px}.sb i{position:absolute;top:0;bottom:0;background:#EBC07A}
.sm{display:grid;grid-template-columns:30fr 31fr 30fr 31fr 31fr 28fr;margin-top:10px;color:#c9cebb}.sm span{border-left:1px solid rgba(240,240,230,.3);padding:1px 0 1px 6px}
.st{position:absolute;top:-10px;bottom:20px;width:1.5px;margin-left:-.75px;background:#fff}.named .st{top:0}.st b{position:absolute;bottom:100%;left:0;transform:translateX(-50%);padding-bottom:5px;font-weight:600}
.bw{max-width:760px;margin:0 auto;padding:34px 18px 0}
main h2{font:400 clamp(1.7rem,3.4vw,2.2rem)/1.15 var(--disp);letter-spacing:0;margin:48px 0 12px}main h3{font:700 1.08rem/1.35 var(--text);letter-spacing:0}.bw>h2:first-child{margin-top:4px}main .faq h2{font-size:1.4rem;margin:0 0 8px}main .faq h3{font:700 1rem/1.35 var(--text)}
main a{color:inherit;text-decoration-color:#7d4f22;text-underline-offset:.2em}main .muted,main .meta{font-size:.94rem}
main a.cta{font-family:var(--text);color:#f3f3ec;background:var(--loden);border-radius:0;padding:13px 20px;font-size:1rem}main a.pill,main button{font-family:var(--text)}
.bt{width:100%;border-collapse:collapse;margin:14px 0}.bt th,.bt td{text-align:left;vertical-align:top;padding:12px 14px 12px 0;border-top:1px solid var(--hair)}.bt thead th{border-top:0;font-weight:400;font-size:.94rem;color:var(--muted);padding-bottom:6px}.bt tbody th{font-weight:700}.bt td:last-child,.bt th:last-child{padding-right:0}.bt.price td:last-child{white-space:nowrap}
ol.bs{list-style:none;counter-reset:s;margin:14px 0;padding:0}ol.bs>li{counter-increment:s;border-top:1px solid var(--hair);padding:14px 0 14px 46px;position:relative}ol.bs>li::before{content:counter(s);position:absolute;left:0;top:7px;font:400 1.9rem/1.2 var(--disp);color:#7d4f22}ol.bs p{margin:2px 0 0}
.src{font-size:.88rem;color:var(--muted)}
.plate{margin:52px 0 0;background:var(--paper);border:1px solid var(--hair);padding:clamp(12px,2.4vw,22px)}.plate img{display:block;width:100%;height:auto}.plate figcaption{font-size:.9rem;line-height:1.5;color:var(--muted);margin-top:12px}
.bg{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:22px}.bg a{display:block;height:100%;background:var(--paper);border:1px solid var(--hair);padding:12px 12px 18px;text-decoration:none}.bg a:hover b{text-decoration:underline;text-decoration-color:#7d4f22}.bg img{display:block;width:100%;height:auto}.bg b{display:block;font:400 1.6rem/1.2 var(--disp);margin:14px 4px 4px}.bg span{display:block;margin:0 4px}
.bw picture img{border-radius:0!important}main .rep{border-radius:0}.nw{white-space:nowrap}
footer{font-family:var(--text)}
@media(max-width:640px){.bh img{height:46vh;object-position:var(--spot,50%) 12%}.bh.low img{height:30vh}.bp{margin:-44px 18px 0}.sm span{padding-left:4px}.bt.price,.bt.price tbody{display:block}.bt.price thead{display:none}.bt.price tr{display:grid;grid-template-columns:1fr auto;gap:2px 16px;border-top:1px solid var(--hair);padding:12px 0}.bt.price td,.bt.price th{border:0;padding:0}.bt.price td:nth-child(2){grid-row:2;grid-column:1/-1;color:var(--muted)}.bt.wide,.bt.wide tbody,.bt.wide tr,.bt.wide td,.bt.wide th{display:block}.bt.wide thead{display:none}.bt.wide tr{border-top:1px solid var(--hair);padding:12px 0}.bt.wide td,.bt.wide th{border:0;padding:0}}`;

export const imgs = (b) => { const at = "/birds/audubon-" + b.slug; return { small: `${at}-1000.jpg`, large: `${at}-2000.jpg`, set: `${at}-1000.webp 1000w, ${at}-2000.webp 2000w`, share: `${at}-share.jpg`, card: `${at}-card.webp`, print: `${at}-print.jpg` }; };
export const hero = (b, low) => { const p = imgs(b); return `<figure class="bh${low ? " low" : ""}"${b.spot ? ` style="--spot:${b.spot}"` : ""}><img src="${p.small}" srcset="${p.set}" sizes="(max-width:640px) 200vw, 100vw" width="${b.art.w}" height="${b.art.h}" fetchpriority="high" alt="${esc(b.art.alt)}"></figure>`; };
// `inside` is the plaque's own HTML, with the h1; `rest` is everything under it.
export const birdBody = (b, inside, rest, low) => `${hero(b, low)}\n<div class="bp">${inside}</div>\n<div class="bw">${rest}</div>`;
export const BIRD_HEAD = `<style>${CSS}</style>`;
