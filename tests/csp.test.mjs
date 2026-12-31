// The Content-Security-Policy refuses scripts written into a page, which is what stops a planted script from reading a
// visitor's sign-in. The few small ones the pages need are allowed by the hash of their exact text. This reads the pages
// that ship and the ones the server draws, and fails when one holds a script the policy would refuse.
//   node tests/csp.test.mjs --hashes     prints the list to put in vercel.json after changing one of them
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { layout } from "../lib/pages.js";
import { edition, riverWatchPage } from "../lib/riverwatch.js";

const root = new URL("..", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const base = "https://tvangler.com";
const pages = Object.fromEntries(readdirSync(new URL("public", root)).filter((f) => f.endsWith(".html")).map((f) => ["public/" + f, read("public/" + f)]));
pages["a page from layout()"] = layout({ base, path: "/x", title: "x", description: "x", body: "<p>x</p>" });
pages["/river-watch/chattanooga"] = riverWatchPage({ base, ed: edition("chattanooga"), now: Date.now() });

const inline = (html) => [...html.matchAll(/<script\b([^>]*)>([^]*?)<\/script>/g)].filter(([, a]) => !/\bsrc=/.test(a) && !/type="application\/(ld\+)?json"/.test(a)).map((m) => m[2]);
const hash = (s) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`;
const need = new Map();
for (const [name, html] of Object.entries(pages)) for (const s of inline(html)) need.set(hash(s), name);
if (process.argv.includes("--hashes")) { console.log([...need.keys()].join(" ")); process.exit(0); }

const cfg = JSON.parse(read("vercel.json"));
const policy = (source) => cfg.headers.find((h) => h.source === source).headers.find((h) => h.key === "Content-Security-Policy").value;
const scripts = policy("/((?!embed/).*)").split(";").map((s) => s.trim()).find((s) => s.startsWith("script-src ")).split(" ");
assert.ok(!scripts.includes("'unsafe-inline'") && !scripts.includes("'unsafe-eval'"));
for (const [h, name] of need) assert.ok(scripts.includes(h), `${name} has an inline script the policy refuses. Move it to a file in public/, or run "node tests/csp.test.mjs --hashes" and update script-src in vercel.json`);
for (const h of scripts.filter((s) => s.startsWith("'sha256-"))) assert.ok(need.has(h), `${h} in vercel.json matches no script anymore: take it out`);
// A page added later is caught where it is written: only these two files may hold a script, and both are among the pages above.
for (const f of ["lib", "api"].flatMap((d) => readdirSync(new URL(d, root)).map((x) => d + "/" + x))) if (!["lib/analytics.js", "lib/riverwatch.js"].includes(f))
  assert.ok(![...read(f).matchAll(/<script\b([^>]*)>/g)].some(([, a]) => !/\bsrc=/.test(a) && !/type="application\/(ld\+)?json"/.test(a)), `${f} writes a script into a page, which the policy refuses: move it to a file in public/`);
// Attributes such as onclick="" are refused too, wherever the markup is written.
const written = [...readdirSync(new URL("lib", root)).map((f) => "lib/" + f), ...readdirSync(new URL("src", root), { recursive: true }).map((f) => "src/" + f), ...readdirSync(new URL("public", root)).map((f) => "public/" + f)].filter((f) => /\.(js|html)$/.test(f) && !/trout-land/.test(f));
for (const f of written) assert.ok(!/<[a-z][^<>]*\son[a-z]+=["'\\]/i.test(read(f)), `${f} has an on...="" attribute, which the policy refuses: use addEventListener`);
console.log(`ok csp: ${need.size} inline scripts, each allowed by its hash, on ${Object.keys(pages).length} pages`);
