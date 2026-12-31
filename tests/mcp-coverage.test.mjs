// Every address on the site is either answered by an MCP tool or left out on purpose. A new address in vercel.json fails here
// until it is added to one of the two lists, so nothing public is forgotten and nothing personal slips in.
// It can't see a new section inside a page that already exists: for those, check the page's tool by hand.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TOOL_LIST } from "../lib/mcp.js";
import { sitemap, llms } from "../lib/pages.js";

const COVERED = {
  "/stocking": "find_trout_stocking", "/stocking/:state": "find_trout_stocking", "/stocking/calendar": "find_trout_stocking", "/stocking/box": "find_trout_stocking",
  "/calendar/:file": "find_trout_stocking", "/embed/stocking/:key": "find_trout_stocking",
  "/picker": "pick_flies", "/plan": "plan_a_trip", "/trip-planner": "plan_a_trip",
  "/rivers": "river_guide", "/rivers/:key": "river_guide", "/fishing": "area_guide", "/fishing/:slug": "area_guide", "/fishing/near/:slug": "plan_a_trip",
  "/shops": "find_shops_and_guides", "/shops/:slug": "find_shops_and_guides", "/guides": "find_shops_and_guides", "/guides/:slug": "find_shops_and_guides",
  "/forum": "search_forum", "/forum/c/:key": "search_forum", "/forum/t/:key": "read_forum_thread",
  "/fly-board": "fly_board", "/fly-board/:id": "fly_board", "/us-fly-board": "fly_board", "/news": "fishing_news", "/festivals": "fishing_events", "/trout": "trout_species", "/tennessee-master-angler": "master_angler",
  "/dove-fields": "dove_fields", "/dove-fields/:slug": "dove_fields", "/hunting": "hunting_seasons", "/hunting/:slug": "hunting_seasons",
  "/three-state-trout": "three_state_challenge",
  "/cast-map": "find_river", "/us-cast-map": "find_river",   // the rivers only: who is on the maps stays on the pages
};
const LEFT_OUT = {
  "/members/photo/:id": "people's faces and names", "/chat": "people's conversations", "/cast-map/:id": "one person's trip", "/cast-map/picture/:id": "picture file", "/three-state-trout/:id": "one person's badge",
  "/fly-board/photo/:id": "photo file", "/forum/photo/:id": "photo file", "/photos/:id": "photo file",
  "/clubs": "for people on the site, not assistants", "/grouse": "shared by link only", "/grouse/data/:file": "shared by link only", "/admin": "private", "/river-watch/:key": "a draft, not listed",
  "/my-shop": "a shop's own account", "/river-report-tool": "for shops to post with", "/for-shops": "for shop owners",
  "/about": "who runs the site, in llms.txt and the search details", "/privacy": "the privacy policy", "/mcp": "how to add this server",
};
// Files for machines, and the site's own calls.
const PLUMBING = /^\/(api|data|\.well-known)\/|^\/(sitemap\.xml|robots\.txt|llms\.txt|feed\.xml)$/;

const tools = new Set(TOOL_LIST.map((t) => t.name)), routes = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url))).rewrites.map((r) => r.source).filter((s) => !PLUMBING.test(s));
for (const r of routes) {
  assert.ok(COVERED[r] || LEFT_OUT[r], `${r} is new. Give it an MCP tool (lib/mcp.js) and list it under COVERED, or say under LEFT_OUT why it has none. People's names, faces and messages stay out.`);
  assert.ok(!(COVERED[r] && LEFT_OUT[r]), `${r} is on both lists`);
  if (COVERED[r]) assert.ok(tools.has(COVERED[r]), `${r} needs the tool ${COVERED[r]}, which isn't in lib/mcp.js`);
}
// And every one of those pages can be found: in the sitemap and in llms.txt. The reasons are for the ones that aren't.
const NOT_FOUND = { "/plan": "opens the app; /trip-planner is its page" }, NOT_IN_MAP = { "/us-fly-board": "until a pin from another state is up" }, NOT_IN_LLMS = { "/news": "headlines from other sites" };
const url = "https://x", all = { base: url, latest: {}, shops: [], guides: [], threads: [], pins: [], riverDates: {} }, map = sitemap(all), txt = llms(all);
for (const r of Object.keys(COVERED).filter((x) => !x.includes(":") && !NOT_FOUND[x])) {
  assert.ok(map.includes(`<loc>${url}${r}</loc>`) || NOT_IN_MAP[r], `${r} isn't in sitemap() (lib/pages.js)`);
  assert.ok(txt.includes(`](${url}${r})`) || NOT_IN_LLMS[r], `${r} isn't in llms() (lib/pages.js)`);
}
console.log(`ok ${routes.length} addresses: each has an MCP tool or a reason it has none`);
