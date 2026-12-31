// Stocking calendars and the box for other websites (lib/stocking-dates.js): every key works, the calendar file follows the
// format, the pages escape what is typed, and only /embed/ may be framed. No database needed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { waterKeys, pickOf, search, datesOf, hasCalendar, calendarFile, addTo, said, calendarPage, boxPage, boxView, reportedFor } from "../lib/stocking-dates.js";
import { AREAS } from "../lib/areas.js";
const base = "https://test.example", now = Date.UTC(2026, 11, 30, 18), today = "2026-12-30", read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
let n = 0; const ok = (t) => console.log("ok", ++n, t);

const keys = waterKeys(), TN = JSON.parse(read("data/stocking-tn.json")), NC = JSON.parse(read("data/stocking-nc.json")), GA = JSON.parse(read("data/stocking-ga.json"));
assert.equal(new Set(keys).size, keys.length); assert.equal(keys.length, TN.waters.length + NC.waters.length + GA.waters.length);
for (const k of keys) { assert.match(k, /^[a-z0-9-]{4,110}$/); assert.equal(pickOf(k).key, k); }
for (const a of AREAS) assert.equal(pickOf(a.slug).key, a.slug);
for (const k of ["", "nope", "near-nowhereville-tn", "../x", "near-<b>-tn"]) assert.equal(pickOf(k), null, k);
ok("every water has its own key, and each key leads back to it");

assert.equal(search("Townsend, TN")[0].key, "near-townsend-tn"); assert.equal(search("Monroe County")[0].key, "tn-monroe-county"); assert.equal(search("the Smokies")[0].key, "smoky-mountains");
assert.ok(search("tellico").some((p) => p.key === "tn-tellico-river-monroe")); assert.ok(search("South Holston").length); assert.deepEqual(search("zzzz"), []);
ok("a town, county, area or part of a water's name finds it");

const unfold = (s) => s.replace(/\r\n /g, "");
for (const k of [...keys, ...AREAS.map((a) => a.slug), "near-townsend-tn", "tn-monroe-county"]) {
  const pick = pickOf(k); if (!hasCalendar(pick)) continue;
  const f = calendarFile({ base, pick }), ev = unfold(f).split("BEGIN:VEVENT\r\n").slice(1);
  assert.ok(f.startsWith("BEGIN:VCALENDAR\r\n") && f.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n/.test(f), k);
  for (const l of f.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, l);
  assert.equal(ev.length, datesOf(pick).length, k);
  const uids = ev.map((e) => /^UID:(.*)$/m.exec(e)[1]); assert.equal(new Set(uids).size, uids.length, k);
}
const doe = unfold(calendarFile({ base, pick: pickOf("tn-tellico-river-monroe") })), wk = TN.waters.find((w) => w.name === "Tellico River").ev.find((e) => e[1] === "week")[0];
const end = new Date(Date.parse(wk) + 6 * 86400e3).toISOString().slice(0, 10).replace(/-/g, "");
assert.ok(doe.includes(`DTSTART;VALUE=DATE:${wk.replace(/-/g, "")}\r\nDTEND;VALUE=DATE:${end}\r\n`) && doe.includes("gives a week\\, not a day"));
const pond = unfold(calendarFile({ base, pick: pickOf("tn-milan-city-pond-gibson") })); assert.ok(pond.includes("DTSTART;VALUE=DATE:20270113\r\nDTEND;VALUE=DATE:20270114\r\n") && !pond.includes("this week"));
assert.ok(!hasCalendar(pickOf("north-georgia")));
ok("calendar files follow the format, hold every date once, and a week fills Sunday to Friday");

let h = calendarPage({ base, query: { for: "Townsend, TN" }, now });
assert.ok(h.includes('href="webcal://test.example/calendar/near-townsend-tn.ics"') && h.includes("/calendar/near-townsend-tn.ics?to=google") && addTo(base, pickOf("near-townsend-tn"), "google").endsWith("cid=webcal%3A%2F%2Ftest.example%2Fcalendar%2Fnear-townsend-tn.ics") && addTo(base, pickOf("near-townsend-tn"), "x") === "" && h.includes("<h3>Next dates</h3>"));
h = calendarPage({ base, query: { pick: "western-north-carolina" }, now }); assert.ok(h.includes("No dates yet") && h.includes("hasn&#39;t posted its spring dates"));
h = calendarPage({ base, query: { for: '"><script>x' }, now }) + boxPage({ base, query: { for: '"><script>x' } }); assert.ok(!h.includes("<script>x"));
h = calendarPage({ base, now }); assert.ok(h.includes(`<link rel="canonical" href="${base}/stocking/calendar">`) && !h.includes('class="picked"') && !h.includes("pick=north-georgia"));
ok("the calendar page offers the three calendars and escapes what is typed");

// Analytics hears what kind of thing was picked, and never a town or the words typed.
const sentBy = (html, click) => { const out = [], on = {}, page = /id="stocking-share">(.*?)<\/script>/.exec(html)[1], src = readFileSync(new URL("../public/stocking-share.js", import.meta.url), "utf8");
  new Function("window", "flyTrack", "document", "navigator", src)({ flyTrack: 1 }, (a, b) => out.push([a, b]), { addEventListener: (k, f) => { on[k] = f; }, getElementById: () => ({ select() {}, value: "", textContent: page }), execCommand: () => true }, {});
  if (click) on.click({ target: { closest: (q) => (q === click[0] ? { dataset: click[1] } : null) } }); return JSON.parse(JSON.stringify(out)); };
let sent = sentBy(calendarPage({ base, query: { for: "Townsend, TN" }, now }), ["[data-cal]", { cal: "google" }]);
assert.deepEqual(sent, [["site_search", { tool: "stocking_calendar", results: "1" }], ["calendar_add", { method: "google", kind: "near", state: "TN" }]]);
sent = sentBy(calendarPage({ base, query: { pick: "tn-tellico-river-monroe" }, now }), ["[data-copy]", { copy: "address" }]);
assert.deepEqual(sent, [["calendar_add", { method: "address", kind: "water", water: "Tellico River", county: "Monroe", state: "TN" }]]);
assert.deepEqual(sentBy(boxPage({ base, query: { pick: "smoky-mountains" } }), ["[data-copy]", { copy: "code" }]), [["box_copy", { kind: "area", choice: "Smoky Mountains" }]]);
assert.deepEqual(sentBy(boxPage({ base, query: { for: "zzzz" } })), [["site_search", { tool: "stocking_box", results: "0" }]]);
assert.deepEqual(said(pickOf("tn-monroe-county")), { kind: "county", county: "Monroe", state: "TN" });
ok("Analytics gets calendar_add, box_copy and site_search, without the town or the words typed");

h = boxPage({ base, query: { pick: "near-townsend-tn" } });
assert.ok(h.includes(`&lt;iframe src=&quot;${base}/embed/stocking/near-townsend-tn&quot;`) && h.includes('<iframe src="/embed/stocking/near-townsend-tn"'));
h = boxView({ base, pick: pickOf("near-townsend-tn"), now }); assert.ok(!/<script|<link|<img/.test(h) && h.includes('content="noindex"') && (h.match(/<li>/g) || []).length === 5);
const ev = [{ day: "2026-12-21", county: GA.waters[0].county, water: "Boggs Creek", w: 0 }, { day: "2026-10-01", county: GA.waters[0].county, water: "Old", w: 0 }];
assert.deepEqual(reportedFor(pickOf("north-georgia"), ev, today).map((e) => e.day), ["2026-12-21"]);
assert.ok(boxView({ base, pick: pickOf("north-georgia"), events: ev, now }).includes("Reported by Georgia")); assert.ok(boxView({ base, pick: pickOf("north-georgia"), now }).includes("doesn&#39;t post its dates ahead"));
ok("the box shows what's next, or what Georgia has reported, with no scripts or outside files");

const rules = JSON.parse(read("vercel.json")).headers, hit = (p) => rules.filter((r) => new RegExp("^" + r.source.replace(/\.js$/, "\\.js") + "$").test(p)).flatMap((r) => r.headers);
const csp = (p) => hit(p).filter((x) => x.key === "Content-Security-Policy").map((x) => x.value).join();
for (const p of ["/", "/stocking/box", "/embed", "/app.js", "/forum/t/embed/x"]) assert.ok(csp(p).includes("frame-ancestors 'self'") && hit(p).some((x) => x.key === "X-Frame-Options"), p);
assert.ok(/frame-src [^;]*'self'/.test(csp("/stocking/box")), "the box page shows the box");
assert.ok(csp("/embed/stocking/x").includes("frame-ancestors *") && !csp("/embed/stocking/x").includes("'self'") && !hit("/embed/stocking/x").some((x) => x.key === "X-Frame-Options"));
ok("other sites can frame the box and nothing else");
