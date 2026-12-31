// Every action the site tracks has plain words on the admin page and a line in docs/analytics.md, and a visit that starts at a
// search engine or an AI assistant is counted under its name and nothing else.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

// The files public/ gets from the build are left out: what they hold is in src/.
const files = ["src", "public", "lib"].flatMap((d) => readdirSync(new URL("../" + d, import.meta.url)).filter((f) => /\.(m?js|html)$/.test(f)).map((f) => d + "/" + f)).filter((f) => !/^public\/(app|analytics)\.js$|^public\/.*\.html$/.test(f));
const SENT = /(?:flyTrack|\btrack)\(\s*["'`]([a-z_]+)["'`]\s*[,)]|send\(\["([a-z_]+)"|data-ev=\\?["']([a-z_]+)["'\\]/g, names = new Set();
for (const f of files) for (const m of read(f).matchAll(SENT)) names.add(m[1] || m[2] || m[3]);
const visit = read("public/visit.js");
for (const [, who] of visit.matchAll(/\["([a-z]+)", \/.*?\/, "(?:ai|search)"\]/g)) names.add("from_" + who);
const labels = read("lib/admin.js").match(/ACTIONS = \{[\s\S]*?\n?\};/)[0], docs = read("docs/analytics.md"), QUIET = ["view", "page_view", "scroll_depth", "nav_click"];   // not counted by name on the admin page
assert.ok(names.size > 70 && names.has("from_chatgpt") && names.has("cast_save") && names.has("feedback_sent"));
for (const n of names) {
  if (n !== "view") assert.ok(docs.includes("`" + n + "`"), `add ${n} to docs/analytics.md`);
  if (!QUIET.includes(n)) assert.match(labels, new RegExp(`\\b${n}: "`), `add plain words for ${n} to ACTIONS in lib/admin.js`);
}

function arrive(referrer, search = "", type = "navigate", mine = null) {
  const got = [], u = {}, w = { navigator: {}, document: { title: "x", referrer }, location: { pathname: "/", search }, performance: { getEntriesByType: () => [{ type }] }, localStorage: { getItem: (k) => (k === "tv-mine" ? mine : null), setItem() {} }, fetch: () => Promise.resolve({ ok: true }), addEventListener() {}, setTimeout: () => 1, clearTimeout() {}, URL, URLSearchParams, flyTrack: (n, p) => got.push([n, p.kind, Object.keys(p).length]), ...u };
  w.window = w; vm.runInNewContext(visit, w); return got.map((g) => g.join(" ")).join();
}
for (const [from, want] of [
  ["https://www.google.com/", "from_google search 1"], ["https://www.google.co.uk/", "from_google search 1"], ["android-app://com.google.android.googlequicksearchbox/", "from_google search 1"], ["https://www.bing.com/", "from_bing search 1"], ["https://duckduckgo.com/", "from_duckduckgo search 1"], ["https://r.search.yahoo.com/x", "from_yahoo search 1"], ["https://search.brave.com/", "from_brave search 1"],
  ["https://chatgpt.com/", "from_chatgpt ai 1"], ["https://claude.ai/", "from_claude ai 1"], ["https://www.perplexity.ai/", "from_perplexity ai 1"], ["https://gemini.google.com/", "from_gemini ai 1"], ["https://copilot.microsoft.com/", "from_copilot ai 1"],
  ["", ""], ["https://tvangler.com/forum", ""], ["https://accounts.google.com/", ""], ["https://mail.google.com/", ""], ["https://notgoogle.com/", ""],
]) assert.equal(arrive(from), want, from);
assert.equal(arrive("", "?utm_source=chatgpt.com"), "from_chatgpt ai 1"); assert.equal(arrive("https://claude.ai/", "?utm_source=mcp&utm_medium=assistant"), "from_mcp ai 1");
assert.equal(arrive("https://www.google.com/", "", "reload"), ""); assert.equal(arrive("https://www.google.com/", "", "back_forward"), "");
assert.equal(arrive("https://www.google.com/", "", "navigate", "1"), "");   // the admin's own device
console.log(`ok events: ${names.size} tracked actions, each named and written down; arrivals from search and AI counted once`);
