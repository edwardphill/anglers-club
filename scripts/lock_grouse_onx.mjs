// Seals the onX file for people with the grouse link: a GPX of the sightings (never committed as it is) becomes
// data/grouse-onx-sealed.json. Its key is GROUSE_ONX_KEY in Vercel, apart from the key in the shared link, so changing one leaves the other alone.
// Takes out places named as private, and says which spots are in the Smokies park, where hunting isn't allowed.
//   GROUSE_ONX_KEY=<key> node scripts/lock_grouse_onx.mjs <file.gpx>
import { readFileSync, writeFileSync } from "node:fs";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
const key = process.env.GROUSE_ONX_KEY; if (!/^[A-Za-z0-9_-]{16,64}$/.test(key || "")) throw new Error("Set GROUSE_ONX_KEY");
let gone = 0, park = 0;
const gpx = readFileSync(process.argv[2], "utf8").replace(/\s*<wpt[\s\S]*?<\/wpt>/g, (w) => {
  const name = /<name>([^<]*)/.exec(w)[1];
  if (/\bprivate\b/i.test(name)) { gone++; return ""; }
  if (/GSMNP|Smoky Mountains|Cades Cove|Clingman|Newfound gap|Gatlinburg/i.test(w)) { park++; return w.replace("<desc>", "<desc>In the national park, no hunting.\n"); }
  return w;
});
const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", createHash("sha256").update(key).digest(), iv), box = Buffer.concat([c.update(gzipSync(gpx)), c.final()]);
writeFileSync(new URL("../data/grouse-onx-sealed.json", import.meta.url), JSON.stringify({ iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), box: box.toString("base64") }) + "\n");
console.log(`${gpx.split("<wpt ").length - 1} spots sealed, ${gone} private taken out, ${park} marked as in the park`);
