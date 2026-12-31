// Questions and answers are closed when a page loads, and their words are in the page for search and AI tools to read.
import assert from "node:assert/strict";
import { castMapPage, usCastPage } from "../lib/castmap.js";
import { chatPage } from "../lib/chat-page.js";
import { BIRDS } from "../lib/hunting.js";
import { birdPage } from "../lib/hunting-pages.js";
import { clubsPage, forShopsPage, riverReportToolPage, tripPlannerPage } from "../lib/landing.js";

const base = "https://example.com";
const pages = [castMapPage, usCastPage, chatPage, clubsPage, forShopsPage, riverReportToolPage, tripPlannerPage].map((f) => [f.name, f({ base })]).concat(BIRDS.map((bird) => [bird.slug, birdPage({ base, bird })]));
for (const [name, html] of pages) {
  const box = /<section class="faq"[\s\S]*?<\/section>/.exec(html);
  assert.ok(box, name + " has no questions");
  assert.ok(!/<details[^>]*open/.test(box[0]), name + " opens a question by itself");
  const asked = html.match(/"@type":"Question"/g).length, rows = box[0].match(/<details><summary><h3>[^<]+<\/h3><\/summary><p>[^<]/g) || [];
  assert.equal(rows.length, asked, name + ": every question in the search data is on the page with its answer");
}
console.log("ok - questions are closed on load on " + pages.length + " pages");
