import assert from "node:assert/strict";
import { edition, upcoming, countyRanking, localDay, riverWatchPage } from "../lib/riverwatch.js";
const ed = edition("chattanooga");
assert.equal(edition("nope"), null); assert.equal(edition("constructor"), null);
// 11 p.m. Central on Dec. 29 is already Dec. 30 in Chattanooga.
assert.equal(localDay(Date.parse("2026-12-30T05:00:00Z"), ed.timezone), "2026-12-30");
const up = upcoming(ed, "2026-12-28");
assert.deepEqual(up.slice(0, 2).map((r) => [r.date, r.water]), [["2026-12-30", "Dickert Pond / Camp Jordan"], ["2026-12-30", "Lake Junior"]]);
assert.ok(up.every((r) => ed.counties.includes(r.county) && r.date <= "2027-02-11"));
// A "week of" stocking stays up for its five days, then drops off.
const soddy = (d) => upcoming(ed, d).some((r) => r.water === "Big Soddy Creek" && r.date === "2027-01-03");
assert.ok(soddy("2027-01-08")); assert.ok(!soddy("2027-01-09"));
const rank = countyRanking("2026-12-28");
assert.equal(rank[0].rank, 1); assert.ok(rank.every((r, i) => !i || r.dates <= rank[i - 1].dates));
const now = Date.parse("2026-12-28T20:00:00Z"), html = riverWatchPage({ base: "https://x.test", ed, now });
assert.match(html, /noindex/); assert.match(html, /Draft for review/); assert.match(html, /Scheduled, not confirmed/);
assert.ok(!/subscribe_click|Times Free Press/.test(html));
const live = riverWatchPage({ base: "https://x.test", now, ed: { ...ed, draft: false, partner: { name: "A & B", url: "https://p.test", subscribe: "https://p.test/s" } } });
assert.match(live, /subscribe_click/); assert.match(live, /A &amp; B/); assert.ok(!/noindex|Draft for review/.test(live));
console.log("ok riverwatch");
