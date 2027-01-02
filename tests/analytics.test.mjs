// Runs src/analytics.js in a stand-in browser: silent without an ID, and never sends a club ID or query text.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const src = readFileSync(new URL("../src/analytics.js", import.meta.url), "utf8");
function run(id, url, queued = [], referrer = "", mine = null) {
  const u = new URL(url), added = [], on = {};
  const w = { flyq: queued, innerHeight: 1000, scrollY: 0, addEventListener: (k, f) => { on[k] = f; }, localStorage: { getItem: (k) => k === "tv-mine" ? mine : '{"token":"TOKEN1","user":{"name":"Jane Smith","google":true}}' }, URL, URLSearchParams, location: { origin: u.origin, pathname: u.pathname, search: u.search },
    document: { title: "Smith Family Club", referrer, documentElement: { scrollHeight: 4000 }, addEventListener: (k, f) => { on[k] = f; }, createElement: () => ({}), head: { appendChild: (s) => added.push(s) } } };
  w.window = w; vm.runInNewContext(src.replace("__GA_ID__", id), w);
  return { w, added, on, sent: () => (w.dataLayer || []).map((a) => Array.from(a)) };
}
const off = run("", "https://f.ai/"); off.w.flyq.push(["x"]);
assert.equal(off.added.length, 0); assert.equal(off.sent().length, 0);
const own = run("G-TEST123", "https://f.ai/", [["login", {}]], "", "1"); own.w.flyq.push(["x"]);   // a device the admin page was opened on
assert.equal(own.added.length, 0); assert.equal(own.sent().length, 0);
const a = run("G-TEST123", "https://f.ai/?club=SECRET&utm_source=tfp#club-SECRET", [["view", { path: "/" }], ["view", { path: "/club/calendar" }]], "https://p.test/a?email=me@x.com");
const all = JSON.stringify(a.sent());
assert.ok(!/SECRET|me@x|TOKEN1|Jane/.test(all));
assert.match(all, /"signed_in":"google"/);
assert.ok(!/Smith Family/.test(JSON.stringify(run("G-TEST123", "https://f.ai/fly-board/abc").sent())));
assert.ok(!/Smith Family/.test(JSON.stringify(run("G-TEST123", "https://f.ai/three-state-trout/abc").sent())));
assert.match(all, /utm_source=tfp/);
assert.equal(a.sent().filter((x) => x[1] === "page_view").length, 2);
const r = run("G-TEST123", "https://f.ai/river-watch/chattanooga");
const link = (pathname, dataset = {}) => ({ target: { closest: (q) => (q !== "a[href]" ? null : { origin: "https://f.ai", pathname, dataset, textContent: "Go" }) } });
r.on.click(link("/picker")); r.on.click(link("/x", { ev: "subscribe_click" }));
const ev = r.sent().filter((x) => x[0] === "event").map((x) => [x[1], x[2].site]);
assert.deepEqual(JSON.parse(JSON.stringify(ev)), [["page_view", "river_watch"], ["to_flyfisher", "river_watch"], ["subscribe_click", "river_watch"]]);
// The clicks every page shares, scrolling, script errors, and what never leaves.
const events = (x) => JSON.parse(JSON.stringify(x.sent().filter((y) => y[0] === "event" && y[1] !== "page_view").map((y) => [y[1], y[2]])));
const go = (p, a, near = {}) => ({ target: { closest: (q) => (q === "a[href]" ? { textContent: "Go", dataset: {}, closest: (c) => near[c] || null, ...a } : null) } });
const shops = run("G-TEST123", "https://f.ai/shops");
shops.on.click(go("", { protocol: "tel:", origin: "null", hostname: "" }, { "[data-listing],[data-place]": { dataset: { listing: "Fly Shop" } } }));
shops.on.click(go("", { protocol: "https:", origin: "https://f.ai", hostname: "f.ai", pathname: "/picker" }, { "header,#site-nav": {} }));
assert.deepEqual(events(shops), [["contact_click", { site: "flyfisher", method: "phone", listing: "Fly Shop", kind: "shops" }], ["nav_click", { site: "flyfisher", link: "/picker", area: "header" }]]);
// A tool has one name, however it was opened. Our own address on the lists isn't someone contacting a shop.
const home = run("G-TEST123", "https://f.ai/"), tool = (t) => ({ target: { closest: (q) => (q.startsWith("[data-tool]") ? { dataset: {}, matches: (m) => m === ".top", ...t } : null) } });
home.on.click(tool({ dataset: { tool: "flies" } })); home.on.click(tool({ pathname: "/picker" }));
assert.deepEqual(events(home).map((e) => e[1].tool), ["/picker", "/picker"]);
const mail = { protocol: "mailto:", origin: "null", hostname: "", pathname: "me@x.com" }, list = run("G-TEST123", "https://f.ai/guides");
list.on.click(go("", mail)); list.on.click(go("", mail, { "[data-listing],[data-place]": { dataset: { listing: "Guide" } } }));
list.on.click(go("", { protocol: "https:", origin: "https://www.p.test", hostname: "www.p.test", pathname: "/SECRET" }));
assert.deepEqual(events(list), [["link_out", { site: "flyfisher", method: "email" }], ["contact_click", { site: "flyfisher", method: "email", listing: "Guide", kind: "guides" }], ["link_out", { site: "flyfisher", method: "website", origin: "p.test" }]]);
const call = run("G-TEST123", "https://f.ai/hunting"); call.on.click(go("", { protocol: "tel:", origin: "null", hostname: "", pathname: "+16155550100" }));
assert.deepEqual(events(call), [["link_out", { site: "flyfisher", method: "phone" }]]);   // never the number
const talk = run("G-TEST123", "https://f.ai/"), talkLink = go("", { protocol: "https:", origin: "https://f.ai", hostname: "f.ai", pathname: "/forum" }), inner = talkLink.target.closest;
talkLink.target.closest = (q) => (q === "[data-area]" ? { dataset: { area: "home_talk" } } : inner(q)); talk.on.click(talkLink);
assert.deepEqual(events(talk), [["nav_click", { site: "flyfisher", link: "/forum", area: "home_talk" }]]);
const town = run("G-TEST123", "https://f.ai/fishing/near/townsend-tn"), named = { listing: "Fly Shop", kind: "shops" };
town.on.click(go("", { protocol: "https:", origin: "https://www.p.test", hostname: "www.p.test", dataset: named }, { "[data-listing],[data-place]": { dataset: named } }));
assert.deepEqual(events(town), [["contact_click", { site: "flyfisher", method: "website", listing: "Fly Shop", kind: "shops" }]]);
const faq = run("G-TEST123", "https://f.ai/cast-map"), ask = (open) => ({ target: { open, matches: (q) => q === ".faq details", querySelector: () => ({ textContent: " Who sees it? " }) } });
faq.on.toggle(ask(true)); faq.on.toggle(ask(false)); faq.on.toggle(ask(true)); faq.on.toggle({ target: { open: true, matches: () => false } });
assert.deepEqual(events(faq), [["faq_open", { site: "flyfisher", link: "Who sees it?" }]]);   // once, and only in a list of questions
const news = run("G-TEST123", "https://f.ai/news");
news.on.click(go("", { protocol: "https:", origin: "https://www.p.test", hostname: "www.p.test", textContent: " Trout win " }));
assert.deepEqual(events(news), [["news_click", { site: "flyfisher", headline: "Trout win", origin: "p.test" }]]);
const fest = run("G-TEST123", "https://f.ai/news");
fest.on.click(go("", { protocol: "https:", origin: "https://www.p.test", hostname: "www.p.test", textContent: "Asheville, NC", dataset: { fest: "Film Tour, Asheville, NC, 2027-03-13", kind: "film" } }));
assert.deepEqual(events(fest), [["festival_click", { site: "flyfisher", headline: "Film Tour, Asheville, NC, 2027-03-13", kind: "film", origin: "p.test" }]]);   // and not a news_click too
const s = run("G-TEST123", "https://f.ai/news");
s.on.scroll(); s.w.scrollY = 1200; s.on.scroll(); s.on.scroll(); s.w.scrollY = 3000; s.on.scroll();
assert.deepEqual(events(s).map((e) => e[1].percent), ["50", "90"]);
s.on.error({ filename: "https://f.ai/forum.js?x=SECRET", lineno: 7, error: { name: "TypeError", message: "SECRET" } });
s.on.error({ filename: "chrome-extension://x/a.js", lineno: 1 });
assert.deepEqual(events(s).slice(2), [["site_error", { site: "flyfisher", error: "TypeError", at: "/forum.js:7" }]]);
s.w.flyq.push(["x", { a: "to me@x.com now", n: 12, empty: "", none: undefined }]);
assert.deepEqual(events(s)[3], ["x", { site: "flyfisher", a: "to (removed) now", n: 12 }]);
const c = run("G-TEST123", "https://f.ai/news", [["photo_submit", {}, 1]]); c.on.click(go("", { protocol: "https:", origin: "https://www.p.test", hostname: "www.p.test", textContent: "Trout" })); c.w.flyq.push(["catch_logged", {}, 1]);
assert.deepEqual(Array.from(c.w.flyC), ["news_click"]);   // flyTrack counts its own before they get here
console.log("ok analytics");
