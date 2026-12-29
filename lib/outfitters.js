// Shops and guides: one page with a map and a toggle, served at /shops and /guides. The directory is
// data/outfitters.json plus what the admin adds or removes on the page (lib/listings.js); shops and guides that run their own page on
// Tennessee Valley Angler come from the database and are listed first. public/outfitters.js draws the map; without it the lists still work.
import { layout, esc } from "./pages.js";
import { OUTFITTERS as DIR, merged, town, onMap } from "./listings.js";
import { RIVERS } from "./shops.js";
import { BRAND, CONTACT } from "./brand.js";
import { centerOf } from "./guides.js";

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

#of-map{position:relative;height:clamp(350px,58vw,580px);border:1px solid #C9C4AE;border-radius:12px;background:#E9E5D3}#of-map[hidden]{display:none}#of-svg{width:100%;height:100%;border-radius:11px}
.of-zoom{position:absolute;right:10px;bottom:10px;display:grid;gap:6px}.of-zoom button{width:42px;height:42px;border:1px solid #C9C4AE;border-radius:9px;background:#fff;font:600 1.15rem/1 Inter,system-ui,sans-serif;color:#0C1A14;cursor:pointer}.of-zoom [data-z=all]{font-size:.72rem}
.of-card{position:absolute;z-index:2;width:max-content;max-width:min(300px,calc(100% - 16px));box-sizing:border-box;background:#fff;border:1px solid #B9C7BF;border-radius:10px;box-shadow:0 6px 22px rgba(12,26,20,.18);padding:12px 14px;font-size:.92rem;line-height:1.45;overflow-wrap:anywhere}.of-card b{font-size:1.02rem}.of-card p{margin:2px 0}.of-card .c{display:flex;flex-wrap:wrap;gap:0 16px}.of-card .c a{padding:6px 0;font-weight:600}
.of-n{margin:10px 0 0;color:var(--muted);font-size:.9rem}
.of-list h2{margin:28px 0 4px}.of-list ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));column-gap:28px}
.of-list li{padding:14px 0;border-top:1px solid var(--hair);overflow-wrap:anywhere}.of-list li.on{background:var(--green-wash);box-shadow:0 0 0 8px var(--green-wash);border-radius:2px}
.of-list h3{margin:0 0 2px;font-size:1.06rem}.of-list p{margin:2px 0;font-size:.94rem}.of-list .c{display:flex;flex-wrap:wrap;gap:0 16px;margin-top:4px}.of-list .c a{padding:7px 0;font-weight:500}
[data-pane][hidden]{display:none}
</style>`;
export const ADMIN_CSS = `<style>.ad{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px 18px;margin:0 0 12px}.ad .cta{margin:0;border:0;cursor:pointer;min-height:44px}.ad details{margin:0;padding:11px 0}.ad ul{margin:6px 0 0;padding:0;list-style:none}.ad li{padding:3px 0}.ad li button,.ad-x{font:500 .86rem/1 var(--sans);color:#8B2323;background:none;border:1px solid #D9BDBD;border-radius:8px;padding:0 12px;min-height:36px;cursor:pointer}.ad li button{color:var(--ink);border-color:#B9C7BF;margin-left:6px}.ad-o{color:var(--deep);border-color:#B9C7BF;margin-left:8px}.nw li .ad-x{margin-left:8px}.nw-top .ad-x{display:block;margin:10px auto 0;letter-spacing:0}
.ad-d{border:0;border-radius:14px;padding:20px;width:min(420px,calc(100vw - 24px));color:var(--ink);background:var(--ground)}.ad-d::backdrop{background:rgba(10,20,15,.55)}.ad-d h2{margin:0 0 10px;font-size:1.25rem}.ad-d label{display:block;font-weight:500;font-size:.94rem;margin:0 0 12px}.ad-d input,.ad-d select{display:block;width:100%;box-sizing:border-box;margin-top:4px;font:400 1rem/1.3 var(--sans);color:var(--ink);background:#fff;border:1px solid #8DA096;border-radius:8px;min-height:46px;padding:8px 12px}.ad-e{color:#8B2323;margin:0 0 8px}.ad-r{display:flex;gap:10px}.ad-r .cta{min-height:46px;border:0;cursor:pointer}.ad-r .ghost{border:1px solid #CAD6CF}</style>`;
const SCRIPTS = `<script src="/drawn-map.js" defer></script><script src="/listings.js" defer></script><script src="/outfitters.js" defer></script>`;

const contact = (x) => `<p class="c">${x.phone ? `<a href="tel:+1${x.phone.replace(/\D/g, "")}">${esc(x.phone)}</a>` : ""}${x.website ? `<a href="${esc(x.website)}" rel="nofollow noopener">${esc(bare(x.website))}</a>` : ""}</p>`;
// "Claim this shop" writes the email; the admin checks who it is, then uses Set owner on this page (public/listings.js).
const claim = (x) => { const it = `${x.name} (${where(x)})`; return `mailto:${CONTACT}?subject=${encodeURIComponent("Claim: " + it)}&body=${encodeURIComponent(`I'd like to claim ${it} on ${BRAND}.\r\n\r\nMy name and role at the shop: \r\nBest number to reach the shop: \r\nGoogle email I'll sign in with: \r\n`)}`; };
const contact2 = (x) => contact(x).replace(/<\/p>$/, `${x.page ? `<a href="/shops/${esc(x.page)}">Shop page</a>` : `<a href="${esc(claim(x))}" data-claim>Claim this shop</a>`}</p>`);
const shopLi = (x, id) => `<li id="${id}" data-listing="${esc(x.name)}"${x.page ? "" : ` data-city="${esc(x.city)}" data-st="${esc(x.state)}"`}><h3>${esc(x.name)}</h3><p><a href="${esc(mapsUrl(x))}" rel="nofollow noopener">${esc([x.address, where(x)].filter(Boolean).join(", "))} ${esc(x.zip || "")}</a></p>${x.note ? `<p>${esc(x.note)}</p>` : ""}${x.guides ? `<p class="muted">Also runs guided trips</p>` : ""}${contact2(x)}</li>`;
const guideLi = (x, id) => `<li id="${id}" data-listing="${esc(x.name)}"><h3>${esc(x.name)}</h3><p>${esc(where(x))}${x.area ? " area" : ""}</p>${x.waters ? `<p class="muted">${esc(x.waters)}</p>` : ""}${contact(x)}</li>`;
const lists = (rows, kind, li) => Object.entries(STATES).map(([st, name]) => `<section data-state="${st}"><h2>${name}</h2><ul>${rows.map((x, i) => (x.state === st ? li(x, kind + i) : "")).join("")}</ul></section>`).join("");

// Shops and guides with a page here get a pin too. A guide goes at their home town, or near the rivers they guide when the
// town isn't one we know. A shop goes where it was placed or at its town, and gets no pin without either. pg is the page's
// slug: it tells public/listings.js that Remove hides a page and not a line in the directory.
const shopPin = (base) => (s) => {
  const at = [[s.lat, s.lon], town(s.city, s.state)].find(onMap) || [null, null];
  return { n: s.name, w: where(s), p: "", u: `${base}/shops/${s.slug}`, s: s.state, a: at[0], o: at[1], r: "", t: (s.rivers || []).map((k) => (RIVERS[k] || {}).name).filter(Boolean).join(", "), pg: s.slug };
};
const pagePin = (base) => (g) => {
  const rs = (g.rivers || []).map((k) => RIVERS[k]).filter(Boolean), c = centerOf(g.rivers || []), at = [town(g.city, g.state), [c.lat, c.lon]].find(onMap) || [null, null];
  return { n: g.name, w: where(g), p: "", u: `${base}/guides/${g.slug}`, s: g.state || (rs[0] || {}).state || "", a: at[0], o: at[1], r: "", t: rs.map((r) => r.name).join(", ") || g.waters, pg: g.slug };
};

// own: what the database holds for this tab, already rendered; tab: "shops" or "guides".
export function outfittersPage({ base, tab, ownShops = "", ownGuides = "", ld = [], rows = [], pages = [], shopPages = [] }) {
  // A shop in the directory that also has a page here shows once on the map, and nobody else can claim it.
  const has = new Map(shopPages.map((s) => [s.name.trim().toLowerCase(), s.slug])), known = (n) => n.trim().toLowerCase();
  const SHOPS = merged("shop", rows).map((x) => (has.has(known(x.name)) ? { ...x, page: has.get(known(x.name)) } : x)), GUIDES = merged("guide", rows);
  const own = shopPages.filter((s) => !SHOPS.some((x) => x.page === s.slug));
  const shops = tab === "shops", path = "/" + tab;
  const pin = (x) => ({ n: x.name, w: where(x) + (x.area ? " area" : ""), p: x.phone, u: x.website, s: x.state, a: x.lat, o: x.lon, r: x.address || "", t: x.note || x.waters || "", ...(x.address ? { d: mapsUrl(x) } : {}) });
  const data = JSON.stringify({ shops: [...SHOPS.map((x) => ({ ...pin(x), ...(x.page ? { sp: "/shops/" + x.page } : { cl: claim(x) }) })), ...own.map(shopPin(base)).filter((x) => x.a != null)], guides: [...GUIDES.map(pin), ...pages.map(pagePin(base)).filter((x) => x.a != null)] }).replace(/</g, "\\u003c");
  const title = shops ? "Fly shops in Tennessee, western North Carolina and North Georgia: map and phone numbers | Tennessee Valley Angler" : "Fly fishing guides in Tennessee, western North Carolina and North Georgia: map and contacts | Tennessee Valley Angler";
  const description = shops
    ? `${SHOPS.length} independent fly shops from Nashville and Chattanooga to Knoxville, Asheville, Boone and Blue Ridge, on a map with addresses, phone numbers and websites.`
    : `${GUIDES.length} fly fishing guides from Nashville and Chattanooga to Knoxville, Asheville, Boone and Blue Ridge, on a map with phone numbers and websites.`;
  const body = `<h1>Fly shops and guides</h1>
<p class="lede">Independent shops and guides from Nashville and Chattanooga to Knoxville, western North Carolina and North Georgia.</p>
<nav class="of-tabs" aria-label="Shops or guides"><a href="/shops" data-tab="shops"${shops ? ' aria-current="page"' : ""}>Shops</a><a href="/guides" data-tab="guides"${shops ? "" : ' aria-current="page"'}>Guides</a></nav>
<div class="of-st" role="group" aria-label="State" hidden><button type="button" data-st="" aria-pressed="true">All</button>${Object.entries(STATES).map(([k, n]) => `<button type="button" data-st="${k}" aria-pressed="false">${n}</button>`).join("")}</div>
<div id="of-map" hidden><div class="of-zoom"><button type="button" data-z="2" aria-label="Zoom in">+</button><button type="button" data-z=".5" aria-label="Zoom out">−</button><button type="button" data-z="all" aria-label="Show the whole map">All</button></div></div>
<p class="of-n" data-pane="shops"${shops ? "" : " hidden"}>${SHOPS.length + own.length} shops. Tap a pin for the phone number and links.</p>
<p class="of-n" data-pane="guides"${shops ? " hidden" : ""}>${GUIDES.length + pages.length} guides, shown near their home town. Tap a pin for the phone number and links.</p>
<div class="of-list" data-pane="shops"${shops ? "" : " hidden"}>${ownShops}${lists(SHOPS, "s", shopLi)}</div>
<div class="of-list" data-pane="guides"${shops ? " hidden" : ""}>${ownGuides}${lists(GUIDES, "g", guideLi)}</div>
<p class="muted">Is one of these your shop? Tap Claim this shop, or email <a href="mailto:${CONTACT}">${CONTACT}</a>. If something else is wrong, tell us in the <a href="/forum">forum</a>.</p>
<script type="application/json" id="of-data">${data}</script>`;
  const list = shops
    ? SHOPS.map((x) => ({ "@type": "SportingGoodsStore", name: x.name, ...(x.phone ? { telephone: "+1-" + x.phone } : {}), ...(x.website ? { url: x.website } : {}), address: { "@type": "PostalAddress", ...(x.address ? { streetAddress: x.address } : {}), addressLocality: x.city, addressRegion: x.state, ...(x.zip ? { postalCode: x.zip } : {}), addressCountry: "US" }, ...(x.approx ? {} : { geo: { "@type": "GeoCoordinates", latitude: x.lat, longitude: x.lon } }) }))
    : GUIDES.map((x) => ({ "@type": "LocalBusiness", name: x.name, ...(x.phone ? { telephone: "+1-" + x.phone } : {}), ...(x.website ? { url: x.website } : {}), address: { "@type": "PostalAddress", addressLocality: x.city, addressRegion: x.state, addressCountry: "US" } }));
  const items = [...ld, ...list.map((item) => ({ item }))].map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x }));
  const data2 = { "@context": "https://schema.org", "@type": "CollectionPage", name: title, description, url: base + path, mainEntity: { "@type": "ItemList", itemListElement: items } };
  return layout({ base, path, title, description, ld: data2, body, head: CSS + ADMIN_CSS + SCRIPTS,
    note: `Contact details were gathered in ${month} from the businesses' own pages and public directories. Tennessee Valley Angler isn't affiliated with these shops and guides and doesn't check licenses or availability. Call before you go.` });
}
