// The two pages of the trip site orders (lib/trip-orders.js): the buyer's and Edward's. Both are empty shells; what's in
// them comes from /api/trips, which sends a buyer only their own orders and everyone's only to the admin.
import { layout, esc } from "./pages.js";
import { BRAND, CONTACT } from "./brand.js";

const CSS = `.ro{max-width:620px}.ro h2:first-child{margin-top:20px}.ro form,.rd form{display:grid;gap:18px;margin:16px 0}.ro .f,.rd .f{display:grid;gap:6px;font-weight:500}.ro .f small{font-weight:400;color:var(--muted);font-size:.9rem;line-height:1.4}.ro input:not([type=radio]),.ro textarea,.rd input:not([type=checkbox]){font:400 1rem/1.4 var(--sans);color:var(--ink);background:#fff;border:1px solid #8DA096;border-radius:8px;min-height:48px;padding:10px 12px;width:100%}.ro textarea{min-height:112px;resize:vertical}
.ro fieldset{border:0;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}.ro legend{font-weight:500;padding:0;margin:0 0 8px}.ro .o{position:relative}.ro .o input{position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0;cursor:pointer}.ro .o span{display:grid;place-items:center;min-height:44px;padding:4px 16px;border:1px solid #8DA096;border-radius:22px;background:#fff;text-align:center;line-height:1.25}.ro .o :checked+span{background:var(--deep);border-color:var(--deep);color:#fff}.ro .o :focus-visible+span{outline:3px solid #DB7B32;outline-offset:2px}
.ro .cta,.rd .cta{border:0;cursor:pointer;min-height:48px;font-size:1rem;font-weight:600;margin:0;padding:14px 20px;box-sizing:border-box}.ro .cta.ghost,.rd .cta.ghost{border:1px solid #8DA096;font-weight:500}.ro .cta:disabled,.rd .cta:disabled{opacity:.55}.row{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}.er{color:#9A2D1F;margin:0}.er:empty{display:none}.plain-b{background:none;border:0;padding:10px 0;min-height:44px;font:inherit;color:var(--green);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.ro input[type=date]{min-width:0;-webkit-appearance:none;appearance:none}
.price{font-size:2.6rem;font-weight:700;letter-spacing:-.03em;line-height:1.1;margin:0}.price small{font-size:1rem;font-weight:400;letter-spacing:0;color:var(--muted);margin-left:8px}.trial{background:#EBC07A;color:#0A2A20;border-radius:8px;padding:11px 14px;margin:18px 0 0}
.tr{list-style:none;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:22px 0 26px;padding:0}.tr li{border-top:5px solid var(--hair);padding-top:7px;font-size:.84rem;line-height:1.25;color:var(--muted)}.tr .was{border-color:#1D5C63}.tr .now{border-color:#DB7B32;color:var(--ink);font-weight:600}
.rd{overflow-wrap:anywhere}.rd .job{background:var(--paper);border:1px solid var(--hair);border-radius:12px;padding:18px;margin:14px 0}.rd .job h3{font-size:1.2rem}.rd dl{margin:14px 0}.rd dd{white-space:pre-line;min-width:0}.rd .do{background:var(--green-wash);border-radius:10px;padding:15px;margin:14px 0 6px}.rd .do p:first-child{margin-top:0}.rd .ck{display:flex;gap:11px;align-items:center;min-height:44px;font-weight:400}.rd .ck input{width:22px;height:22px;flex:none;accent-color:#0F3D2E}.rd .do form{gap:10px;margin:8px 0 0}
.ro :focus-visible,.rd :focus-visible{outline:3px solid #DB7B32;outline-offset:2px}@media(max-width:520px){.tr li{font-size:.76rem}.rd dl{grid-template-columns:minmax(0,1fr)}.rd dd{margin-bottom:8px}.ro .go,.ro .go .cta{width:100%}}`;

const shell = (o) => layout({ ...o, noindex: true, note: "", head: `<style>${CSS}</style>` });
export function orderPage({ base }) {
  return shell({ base, path: "/trip-site/order", title: `Order a private trip site | ${BRAND}`, description: "Order a private site for your group's fishing trip.",
    body: `<div class="ro"><h1>Private trip site</h1><div id="ro" aria-live="polite"><p class="muted">Loading…</p></div><noscript><p>Ordering needs JavaScript. You can also write to <a href="mailto:${CONTACT}">${CONTACT}</a>.</p></noscript></div>`,
    foot: `<script src="/trip-order.js" data-mail="${esc(CONTACT)}" defer></script>` });
}
export function deskPage({ base }) {
  return shell({ base, path: "/admin/trips", title: `Trip orders | ${BRAND}`, description: "For the person who runs the site.",
    body: `<h1>Trip orders</h1><p><a href="/admin">Visitors and signups</a></p><div class="rd" id="rd"><p class="muted">Loading…</p></div><noscript><p>This page needs JavaScript.</p></noscript>`,
    foot: `<script src="/trip-desk.js" data-base="${esc(base)}" defer></script>` });
}
