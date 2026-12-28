// Shops and guides: one page with a map and a toggle, served at /shops and /guides. The directory is
// data/outfitters.json plus what the admin adds or removes on the page (lib/listings.js); shops and guides that run their own page on
// Fly AI come from the database and are listed first. public/outfitters.js draws the map; without it the lists still work.
import { layout, esc } from "./pages.js";
import { readFileSync } from "node:fs";
import { OUTFITTERS as DIR, merged } from "./listings.js";

const MAP = JSON.parse(readFileSync(new URL("../data/shop-map.json", import.meta.url), "utf8"));   // drawn by scripts/make_shop_map.py
const BASE = `<svg id="of-svg" viewBox="60 60 520 290" preserveAspectRatio="xMidYMid slice" role="group" aria-label="Drawn map of Tennessee, western North Carolina and North Georgia">
<path class="oth" d="${MAP.others}"/>${Object.values(MAP.home).map((d) => `<path class="hm" d="${d}"/>`).join("")}<path class="r2" d="${MAP.small}"/><path class="r1" d="${MAP.big}"/><path class="lk" d="${MAP.lakes}"/><path class="pk" d="${MAP.peaks}"/><path class="sh" d="${MAP.shade}"/>
<g aria-hidden="true">${MAP.states.map(([n, x, y]) => `<text class="stn" x="${x}" y="${y}" data-x="${x}" data-y="${y}" text-anchor="middle">${n}</text>`).join("")}${MAP.rivers.map(([n, x, y, a]) => `<text class="riv" data-x="${x}" data-y="${y}" data-a="${a}" text-anchor="middle" transform="translate(${x} ${y}) rotate(${a})" dy="-.35em">${n}</text>`).join("")}${MAP.towns.map(([n, x, y, k]) => `<g class="town" data-n="${n}" data-x="${x}" data-y="${y}" data-r="${k}"><circle cx="${x}" cy="${y}"/><text x="${x}" y="${y}">${n}</text></g>`).join("")}</g><g id="of-pins"></g></svg>`;

const STATES = { TN: "Tennessee", NC: "North Carolina", GA: "North Georgia" };
const month = new Date(DIR.checked + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const bare = (u) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
const where = (x) => [x.city, x.state].filter(Boolean).join(", ");
const mapsUrl = (x) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([x.name.split(",")[0], x.address, x.city, x.state, x.zip].filter(Boolean).join(", "));

const CSS = `<style>
.of-tabs{display:flex;margin:14px 0 12px;border:1px solid #B9C7BF;border-radius:10px;overflow:hidden;max-width:420px}
.of-tabs a{flex:1;text-align:center;padding:13px 10px;font:600 1rem/1.2 var(--sans);text-decoration:none;color:var(--ink);background:var(--paper)}
.of-tabs a[aria-current]{background:var(--deep);color:#fff}
.of-st{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.of-st button{font:500 .92rem/1 var(--sans);color:var(--ink);background:var(--paper);border:1px solid #B9C7BF;border-radius:8px;min-height:44px;padding:0 14px;cursor:pointer}
.of-st button[aria-pressed=true]{background:var(--green-wash);border-color:var(--green);color:var(--deep)}
@font-face{font-family:"Libre Caslon Text";font-style:italic;src:url(/fonts/libre-caslon-text-italic.woff2) format("woff2");font-display:swap}@font-face{font-family:"Libre Caslon Text";src:url(/fonts/libre-caslon-text.woff2) format("woff2");font-display:swap}
#of-map{position:relative;height:clamp(330px,56vw,560px);border:1px solid #C9C4AE;border-radius:12px;background:#E9E5D3}#of-map[hidden]{display:none}#of-svg{display:block;width:100%;height:100%;border-radius:11px}
#of-svg path{fill:none;vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round}#of-svg .oth{fill:#EFEBDC;stroke:#CFC9B2;stroke-width:1}#of-svg .hm{fill:#FBF9F0;stroke:#5B6B5F;stroke-width:1.5}#of-svg .lk{fill:#BFD7DF;stroke:#7FA6B4;stroke-width:.8}#of-svg .r1{stroke:#7FA9B8;stroke-width:2}#of-svg .r2{stroke:#93B8C5;stroke-width:1.2}#of-svg .pk{fill:#FBF9F0;stroke:#7D8A72;stroke-width:1.1}#of-svg .sh{stroke:#A9B39E;stroke-width:.9}#of-svg .lead{stroke:#5B6B5F;stroke-width:1}
#of-svg text{font-family:"Libre Caslon Text",Georgia,serif;fill:#2E3B33}#of-svg .town text{font-size:calc(var(--u,1)*13px);paint-order:stroke;stroke:#FBF9F0;stroke-width:calc(var(--u,1)*3.5px)}#of-svg .town circle{r:calc(var(--u,1)*2px);fill:#2E3B33}#of-svg .riv{font-size:calc(var(--u,1)*11.5px);font-style:italic;fill:#3F6E80;paint-order:stroke;stroke:#FBF9F0;stroke-width:calc(var(--u,1)*3px)}#of-svg .stn{font-size:calc(var(--u,1)*15px);letter-spacing:calc(var(--u,1)*3px);fill:#8A8F7C}
.pin{cursor:pointer;outline:none}.pin .hit{fill:transparent}.pin .dot{fill:#0F3D2E;stroke:#fff;stroke-width:2}[data-tab=guides] .pin .dot{fill:#A6491F}.pin:hover .dot,.pin.on .dot,.pin:focus-visible .dot{r:9.5px}.pin:focus-visible .dot{stroke:#0C1A14}
.of-card{position:absolute;z-index:2;width:max-content;max-width:min(300px,calc(100% - 16px));box-sizing:border-box;background:#fff;border:1px solid #B9C7BF;border-radius:10px;box-shadow:0 6px 22px rgba(12,26,20,.18);padding:12px 14px;font-size:.92rem;line-height:1.45;overflow-wrap:anywhere}.of-card b{font-size:1.02rem}.of-card p{margin:2px 0}.of-card .c{display:flex;flex-wrap:wrap;gap:0 16px}.of-card .c a{padding:6px 0;font-weight:600}
.of-n{margin:10px 0 0;color:var(--muted);font-size:.9rem}
.of-list h2{margin:28px 0 4px}.of-list ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));column-gap:28px}
.of-list li{padding:14px 0;border-top:1px solid var(--hair);overflow-wrap:anywhere}.of-list li.on{background:var(--green-wash);box-shadow:0 0 0 8px var(--green-wash);border-radius:2px}
.of-list h3{margin:0 0 2px;font-size:1.06rem}.of-list p{margin:2px 0;font-size:.94rem}.of-list .c{display:flex;flex-wrap:wrap;gap:0 16px;margin-top:4px}.of-list .c a{padding:7px 0;font-weight:500}
[data-pane][hidden]{display:none}
</style>`;
export const ADMIN_CSS = `<style>.ad{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 18px;margin:0 0 12px}.ad .cta{margin:0;border:0;cursor:pointer;min-height:44px}.ad details{margin:0;padding:11px 0}.ad ul{margin:6px 0 0;padding:0;list-style:none}.ad li{padding:3px 0}.ad li button,.ad-x{font:500 .86rem/1 var(--sans);color:#8B2323;background:none;border:1px solid #D9BDBD;border-radius:8px;padding:0 12px;min-height:36px;cursor:pointer}.ad li button{color:var(--ink);border-color:#B9C7BF;margin-left:6px}.nw li .ad-x{margin-left:8px}.nw-top .ad-x{display:block;margin:10px auto 0;letter-spacing:0}
.ad-d{border:0;border-radius:14px;padding:20px;width:min(420px,calc(100vw - 24px));color:var(--ink);background:var(--ground)}.ad-d::backdrop{background:rgba(10,20,15,.55)}.ad-d h2{margin:0 0 10px;font-size:1.25rem}.ad-d label{display:block;font-weight:500;font-size:.94rem;margin:0 0 12px}.ad-d input,.ad-d select{display:block;width:100%;box-sizing:border-box;margin-top:4px;font:400 1rem/1.3 var(--sans);color:var(--ink);background:#fff;border:1px solid #8DA096;border-radius:8px;min-height:46px;padding:8px 12px}.ad-e{color:#8B2323;margin:0 0 8px}.ad-r{display:flex;gap:10px}.ad-r .cta{min-height:46px;border:0;cursor:pointer}.ad-r .ghost{border:1px solid #CAD6CF}</style>`;
const SCRIPTS = `<script src="/listings.js" defer></script><script src="/outfitters.js" defer></script>`;

const contact = (x) => `<p class="c">${x.phone ? `<a href="tel:+1${x.phone.replace(/\D/g, "")}">${esc(x.phone)}</a>` : ""}${x.website ? `<a href="${esc(x.website)}" rel="nofollow noopener">${esc(bare(x.website))}</a>` : ""}</p>`;
const shopLi = (x, id) => `<li id="${id}" data-listing="${esc(x.name)}"><h3>${esc(x.name)}</h3><p><a href="${esc(mapsUrl(x))}" rel="nofollow noopener">${esc([x.address, where(x)].filter(Boolean).join(", "))} ${esc(x.zip || "")}</a></p>${x.note ? `<p>${esc(x.note)}</p>` : ""}${x.guides ? `<p class="muted">Also runs guided trips</p>` : ""}${contact(x)}</li>`;
const guideLi = (x, id) => `<li id="${id}" data-listing="${esc(x.name)}"><h3>${esc(x.name)}</h3><p>${esc(where(x))}${x.area ? " area" : ""}</p>${x.waters ? `<p class="muted">${esc(x.waters)}</p>` : ""}${contact(x)}</li>`;
const lists = (rows, kind, li) => Object.entries(STATES).map(([st, name]) => `<section data-state="${st}"><h2>${name}</h2><ul>${rows.map((x, i) => (x.state === st ? li(x, kind + i) : "")).join("")}</ul></section>`).join("");

// own: what the database holds for this tab, already rendered; tab: "shops" or "guides".
export function outfittersPage({ base, tab, ownShops = "", ownGuides = "", ld = [], rows = [] }) {
  const SHOPS = merged("shop", rows), GUIDES = merged("guide", rows);
  const shops = tab === "shops", path = "/" + tab;
  const pin = (x) => ({ n: x.name, w: where(x) + (x.area ? " area" : ""), p: x.phone, u: x.website, s: x.state, a: x.lat, o: x.lon, r: x.address || "", t: x.note || x.waters || "", ...(x.address ? { d: mapsUrl(x) } : {}) });
  const data = JSON.stringify({ proj: { lon0: MAP.lon0, lat0: MAP.lat0, kx: MAP.kx, k: MAP.k }, shops: SHOPS.map(pin), guides: GUIDES.map(pin) }).replace(/</g, "\\u003c");
  const title = shops ? "Fly shops in Tennessee, western North Carolina and North Georgia: map and phone numbers | Fly AI" : "Fly fishing guides in Tennessee, western North Carolina and North Georgia: map and contacts | Fly AI";
  const description = shops
    ? `${SHOPS.length} independent fly shops from Nashville and Chattanooga to Knoxville, Asheville, Boone and Blue Ridge, on a map with addresses, phone numbers and websites.`
    : `${GUIDES.length} fly fishing guides from Nashville and Chattanooga to Knoxville, Asheville, Boone and Blue Ridge, on a map with phone numbers and websites.`;
  const body = `<h1>Fly shops and guides</h1>
<p class="lede">Independent shops and guides from Nashville and Chattanooga to Knoxville, western North Carolina and North Georgia.</p>
<nav class="of-tabs" aria-label="Shops or guides"><a href="/shops" data-tab="shops"${shops ? ' aria-current="page"' : ""}>Shops</a><a href="/guides" data-tab="guides"${shops ? "" : ' aria-current="page"'}>Guides</a></nav>
<div class="of-st" role="group" aria-label="State" hidden><button type="button" data-st="" aria-pressed="true">All</button>${Object.entries(STATES).map(([k, n]) => `<button type="button" data-st="${k}" aria-pressed="false">${n}</button>`).join("")}</div>
<div id="of-map" hidden>${BASE}</div>
<p class="of-n" data-pane="shops"${shops ? "" : " hidden"}>${SHOPS.length} shops. Point at a pin, or tap it, for the phone number and links.</p>
<p class="of-n" data-pane="guides"${shops ? " hidden" : ""}>${GUIDES.length} guides, shown near their home town. Point at a pin, or tap it, for the phone number and links.</p>
<div class="of-list" data-pane="shops"${shops ? "" : " hidden"}>${ownShops}${lists(SHOPS, "s", shopLi)}</div>
<div class="of-list" data-pane="guides"${shops ? " hidden" : ""}>${ownGuides}${lists(GUIDES, "g", guideLi)}</div>
<p class="muted">Something wrong or missing? Tell us in the <a href="/forum">forum</a>.</p>
<script type="application/json" id="of-data">${data}</script>`;
  const list = shops
    ? SHOPS.map((x) => ({ "@type": "SportingGoodsStore", name: x.name, ...(x.phone ? { telephone: "+1-" + x.phone } : {}), ...(x.website ? { url: x.website } : {}), address: { "@type": "PostalAddress", ...(x.address ? { streetAddress: x.address } : {}), addressLocality: x.city, addressRegion: x.state, ...(x.zip ? { postalCode: x.zip } : {}), addressCountry: "US" }, ...(x.approx ? {} : { geo: { "@type": "GeoCoordinates", latitude: x.lat, longitude: x.lon } }) }))
    : GUIDES.map((x) => ({ "@type": "LocalBusiness", name: x.name, ...(x.phone ? { telephone: "+1-" + x.phone } : {}), ...(x.website ? { url: x.website } : {}), address: { "@type": "PostalAddress", addressLocality: x.city, addressRegion: x.state, addressCountry: "US" } }));
  const items = [...ld, ...list.map((item) => ({ item }))].map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x }));
  const data2 = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: base + path, mainEntity: { "@type": "ItemList", itemListElement: items } };
  return layout({ base, path, title, description, ld: data2, body, head: CSS + ADMIN_CSS + SCRIPTS,
    note: `Contact details were gathered in ${month} from the businesses' own pages and public directories. Fly AI isn't affiliated with these shops and guides and doesn't check licenses or availability, so call before you go.` });
}
