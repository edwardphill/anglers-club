// Seals the grouse report so it can sit in this public repo: private/grouse.html and private/grouse-data/ (never committed)
// become data/grouse-sealed.json, encrypted with a key that is only in the link Edward shares: /grouse?key=<key>.
//   GROUSE_KEY=<key> node scripts/lock_grouse.mjs     after scripts/sync_grouse.py
//   node scripts/lock_grouse.mjs                      makes a new key and prints it; every older link stops working
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
const key = process.env.GROUSE_KEY || randomBytes(18).toString("base64url"), root = new URL("..", import.meta.url), files = { "index.html": readFileSync(new URL("private/grouse.html", root), "utf8") };
for (const f of readdirSync(new URL("private/grouse-data/", root))) files[f] = readFileSync(new URL("private/grouse-data/" + f, root), "utf8");
const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", createHash("sha256").update(key).digest(), iv);
const box = Buffer.concat([c.update(gzipSync(JSON.stringify(files))), c.final()]);
writeFileSync(new URL("data/grouse-sealed.json", root), JSON.stringify({ iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), box: box.toString("base64") }) + "\n");
console.log(process.env.GROUSE_KEY ? "sealed" : "New key: " + key);
