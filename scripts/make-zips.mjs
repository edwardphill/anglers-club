#!/usr/bin/env node
// Makes public/zips/<first digit>.json: the middle of every ZIP code, for the ZIP box on /festivals. They are split by first digit
// so a phone loads only its part of the country, and our server learns no more of the ZIP than that digit.
// The places are the Census Bureau's (public domain, from the us-zips package). Post office box ZIPs, which the Census leaves out,
// come from GeoNames (CC BY 4.0, from the zipcodes-us package); the page credits it.
// Run by hand; ZIP codes seldom change.
//   npm pack us-zips@2022 zipcodes-us@1, unpack both, then: node scripts/make-zips.mjs <us-zips folder> <zipcodes-us folder>
import fs from "node:fs";
import { join } from "node:path";

const [census, geonames] = process.argv.slice(2), at = {}, put = (zip, lat, lon) => { if (/^\d{5}$/.test(zip) && Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon)) at[zip] = [+lat.toFixed(2), +lon.toFixed(2)]; };
for (const line of fs.readFileSync(join(geonames, "data/US.txt"), "utf8").split("\n")) { const c = line.split("\t"); if (c.length > 10) put(c[1], parseFloat(c[9]), parseFloat(c[10])); }
for (const [, zip, lat, lon] of fs.readFileSync(join(census, "object.js"), "utf8").matchAll(/"?(\d{5})"?:\s*\{\s*"?latitude"?:\s*(-?[\d.]+),\s*"?longitude"?:\s*(-?[\d.]+)/g)) put(zip, +lat, +lon);
fs.mkdirSync("public/zips", { recursive: true });
for (let d = 0; d < 10; d++) fs.writeFileSync(`public/zips/${d}.json`, JSON.stringify(Object.fromEntries(Object.keys(at).filter((z) => z[0] === String(d)).sort().map((z) => [z, at[z]]))) + "\n");
console.log(Object.keys(at).length + " ZIP codes");
