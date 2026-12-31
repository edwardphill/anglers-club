// Runs the whole test suite: every tests/*.test.mjs, several at once, each on an empty database of its own.
//   npm test                    all of them
//   npm test -- chat forum      only the files with these words in their names
//   npm test -- --no-db         only what needs no database (the rest are listed as skipped)
// PGTEST is psql's flags for a Postgres you can create databases on: PGTEST="-h localhost -p 5432 -U postgres -d postgres".
// Without it the run fails, because most files would skip themselves and look like a pass.
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), noDb = args.includes("--no-db"), words = args.filter((a) => !a.startsWith("--"));
const conn = (process.env.PGTEST || "").split(" ").filter(Boolean);
if (!conn.length && !noDb) {
  console.error('Set PGTEST to a Postgres the tests may create databases on, such as PGTEST="-h localhost -p 5432 -U postgres -d postgres".\nOr run only what needs no database: npm test -- --no-db');
  process.exit(1);
}
const files = readdirSync(dir).filter((f) => f.endsWith(".test.mjs") && (!words.length || words.some((w) => f.includes(w)))).sort();
if (!files.length) { console.error("No test file matches " + words.join(", ")); process.exit(1); }

const psql = (sql) => {
  const r = spawnSync("psql", [...conn, "-qv", "ON_ERROR_STOP=1", "-c", sql], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("psql: " + (r.stderr || (r.error && r.error.message)));
};
const withDb = (name) => { const c = [...conn], i = c.indexOf("-d"); if (i < 0) c.push("-d", name); else c[i + 1] = name; return c.join(" "); };

function run(file) {
  const needsDb = readFileSync(join(dir, file), "utf8").includes("PGTEST"), started = Date.now();
  if (needsDb && noDb) return Promise.resolve({ file, skipped: true });
  const db = needsDb ? `tva_test_${process.pid}_${file.replace(/\W+/g, "_")}`.slice(0, 63).toLowerCase() : "";
  if (db) psql(`create database "${db}"`);
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(dir, file)], { env: { ...process.env, PGTEST: db ? withDb(db) : "" } });
    let out = "";
    child.stdout.on("data", (d) => { out += d; }); child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => {
      if (db) psql(`drop database if exists "${db}" with (force)`);
      done({ file, ok: code === 0, out, secs: (Date.now() - started) / 1000 });
    });
  });
}

const results = [], queue = [...files], started = Date.now();
await Promise.all(Array.from({ length: Math.max(2, Math.min(8, availableParallelism())) }, async () => {
  for (let f; (f = queue.shift());) {
    const r = await run(f);
    results.push(r);
    console.log(r.skipped ? `skip  ${f} (needs a database)` : `${r.ok ? "ok  " : "FAIL"}  ${f}  ${r.secs.toFixed(1)}s`);
    if (r.ok === false) console.log(r.out.trimEnd().split("\n").map((l) => "      " + l).join("\n"));
  }
}));
const failed = results.filter((r) => r.ok === false), skipped = results.filter((r) => r.skipped);
console.log(`\n${results.length - failed.length - skipped.length} passed, ${failed.length} failed, ${skipped.length} skipped, ${((Date.now() - started) / 1000).toFixed(0)}s`);
if (failed.length) { console.log("Failed: " + failed.map((r) => r.file).join(", ")); process.exit(1); }
