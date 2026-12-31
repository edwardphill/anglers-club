// The docs stay true: every file in lib/ and api/ is on the map in docs/architecture.md and says at its top what it is, every
// setting the code reads is in .env.example, and every link between the docs goes somewhere.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (f) => readFileSync(join(root, f), "utf8");
const map = read("docs/architecture.md"), code = ["api", "lib"].flatMap((d) => readdirSync(join(root, d)).filter((f) => /\.c?js$/.test(f)).map((f) => d + "/" + f));
for (const f of code) {
  const name = f.split("/")[1], part = map.split(`\n## ${f.split("/")[0]}/`)[1].split("\n## ")[0];
  assert.ok(part.includes("`" + name + "`"), `add ${f} to docs/architecture.md`);
  assert.match(read(f), /^\/\/ \S/, `${f} needs a comment at its top saying what it is`);
}
for (const [, name] of map.split("\n## The rest")[0].matchAll(/`([\w-]+\.c?js)`/g)) assert.ok(code.some((f) => f.endsWith("/" + name)), `docs/architecture.md lists ${name}, which isn't there`);

const env = read(".env.example"), VERCEL = /^(VERCEL_|DATABASE_URL|SUPABASE_DB_URL|GOOGLE_JWKS_URL)/;   // set by Vercel, other names for POSTGRES_URL, and one for tests
for (const f of [...code, "scripts/build.mjs"]) for (const [, name] of read(f).matchAll(/process\.env\.([A-Z_]+)/g)) assert.ok(VERCEL.test(name) || new RegExp("^" + name + "=", "m").test(env), `${f} reads ${name}: add it to .env.example`);

const docs = ["README.md", "AGENTS.md", "SECURITY.md", ...readdirSync(join(root, "docs")).map((f) => "docs/" + f)];
for (const f of docs) for (const [, to] of read(f).matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g)) assert.ok(existsSync(join(root, dirname(f), to)), `${f} links to ${to}, which isn't there`);
console.log(`ok docs: ${code.length} files on the map, ${docs.length} documents with working links`);
