// The rivers someone can pick on the US Cast Map: every state's, from the US Geological Survey's names (data/us-waters.json, made by
// scripts/make_us_map.py). Read from disk the first time it's needed, since most requests never ask. A river's id is "mt.madison-river";
// the three home states keep the Cast Map's own ids for the rivers it already has, so one trip shows on both maps.
import { readFileSync } from "node:fs";
import { WATERS } from "./castmap.js";
import { miles } from "./dovedata.js";
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const STATES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
// The rivers people travel for, by state. They come first when a state is tapped from far off; closer in, the nearest ones do.
const KNOWN = Object.fromEntries(Object.entries({
  AL: "Sipsey Fork|Coosa River|Tallapoosa River|Cahaba River", AK: "Kenai River|Russian River|Kvichak River|Copper River|Naknek River", AZ: "Colorado River|Oak Creek|Salt River|Black River", AR: "White River|Little Red River|North Fork River|Buffalo River|Spring River",
  CA: "Sacramento River|Truckee River|Trinity River|Hat Creek|Owens River", CO: "South Platte River|Fryingpan River|Arkansas River|Roaring Fork River|Gunnison River", CT: "Farmington River|Housatonic River|Willimantic River|Salmon River", DE: "Brandywine Creek|White Clay Creek|Christina River|Nanticoke River",
  FL: "Suwannee River|Saint Johns River|Peace River|Santa Fe River", GA: "Chattahoochee River|Toccoa River|Soque River|Noontootla Creek|Flint River", HI: "Waimea River|Hanalei River|Wailuku River", ID: "Henrys Fork|South Fork Snake River|Silver Creek|Big Wood River|Salmon River", IL: "Fox River|Kankakee River|Apple River|Kishwaukee River",
  IN: "Saint Joseph River|Whitewater River|Tippecanoe River|Blue River", IA: "Upper Iowa River|Yellow River|Turkey River|Maquoketa River", KS: "Kansas River|Arkansas River|Neosho River|Smoky Hill River", KY: "Cumberland River|Green River|Licking River|Elkhorn Creek", LA: "Atchafalaya River|Sabine River|Pearl River|Bogue Chitto",
  ME: "Kennebec River|Penobscot River|Androscoggin River|Rapid River|Magalloway River", MD: "Gunpowder Falls|Savage River|Youghiogheny River|Potomac River", MA: "Deerfield River|Swift River|Westfield River|Millers River", MI: "Au Sable River|Pere Marquette River|Manistee River|Muskegon River|Boardman River", MN: "Whitewater River|Root River|Mississippi River|Saint Croix River",
  MS: "Pascagoula River|Pearl River|Bogue Chitto|Leaf River", MO: "Current River|North Fork White River|Crane Creek|Niangua River|Meramec River", MT: "Madison River|Missouri River|Bighorn River|Yellowstone River|Gallatin River", NE: "Niobrara River|Snake River|Long Pine Creek|Platte River", NV: "Truckee River|East Walker River|Carson River|Humboldt River",
  NH: "Androscoggin River|Connecticut River|Saco River|Pemigewasset River", NJ: "South Branch Raritan River|Musconetcong River|Pequest River|Delaware River", NM: "San Juan River|Rio Grande|Cimarron River|Pecos River", NY: "Delaware River|West Branch Delaware River|Beaver Kill|Willowemoc Creek|West Branch Ausable River",
  NC: "Davidson River|Tuckasegee River|Nantahala River|French Broad River", ND: "Sheyenne River|Missouri River|Little Missouri River|James River", OH: "Mad River|Chagrin River|Rocky River|Grand River", OK: "Mountain Fork|Illinois River|Blue River", OR: "Deschutes River|McKenzie River|Rogue River|North Umpqua River|Metolius River",
  PA: "Penns Creek|Letort Spring Run|Spring Creek|Little Juniata River|Yellow Breeches Creek", RI: "Wood River|Pawcatuck River|Blackstone River", SC: "Saluda River|Chattooga River|Chauga River|Edisto River", SD: "Rapid Creek|Spearfish Creek|Castle Creek|Missouri River", TN: "Tellico River|Clinch River|South Holston River|Hiwassee River|Caney Fork",
  TX: "Guadalupe River|Llano River|San Marcos River|Devils River|Brazos River", UT: "Green River|Provo River|Weber River|Logan River", VT: "Batten Kill|White River|Winooski River|Lamoille River", VA: "Mossy Creek|Rapidan River|South River|Jackson River|Smith River", WA: "Yakima River|Skagit River|Hoh River|Klickitat River|Methow River",
  WV: "Elk River|Cranberry River|North Branch Potomac River|Seneca Creek", WI: "Bois Brule River|Kickapoo River|Timber Coulee Creek|Wolf River", WY: "North Platte River|Snake River|Bighorn River|Green River|Firehole River",
}).map(([st, s]) => [st, s.split("|")]));
// Where a name is shared, the one that's meant.
const WHICH = { "AZ Oak Creek": { lat: 34.85, lon: -111.84 }, "ID Silver Creek": { lat: 43.26, lon: -114.09 }, "MO Crane Creek": { lat: 36.91, lon: -93.54 }, "PA Spring Creek": { lat: 40.86, lon: -77.75 }, "WI Wolf River": { lat: 44.88, lon: -88.84 } };
const place = (county, st) => (!county ? st : /\(city\)/i.test(county) || st === "AK" ? `${county.replace(/ \(city\)/i, "")}, ${st}` : `${county} ${st === "LA" ? "Parish" : "County"}, ${st}`);
export { KNOWN };
let kept = null;
function all() {
  if (kept) return kept;
  const D = JSON.parse(readFileSync(new URL("../data/us-waters.json", import.meta.url), "utf8")), by = {}, ids = new Map();
  for (const st of Object.keys(STATES)) {
    const home = WATERS.filter((w) => w.st === st), used = new Set();
    by[st] = home.map((w) => ({ id: w.id, name: w.name, st, where: place(w.county.split(" and ")[0], st), lat: w.lat, lon: w.lon }));
    for (const [name, county, lat, lon] of D[st]) {
      if (home.some((w) => w.name === name && miles(w, { lat, lon }) < 60)) continue;
      const base = `${st.toLowerCase()}.${slug(name)}`; let id = used.has(base) ? `${base}-${slug(county) || "2"}` : base; for (let n = 2; used.has(id); n++) id = `${base}-${slug(county)}-${n}`;
      used.add(id); by[st].push({ id, name, st, where: place(county, st), lat, lon });
    }
    KNOWN[st].forEach((name, i) => { const w = by[st].filter((x) => x.name === name).sort((a, b) => (WHICH[st + " " + name] ? miles(a, WHICH[st + " " + name]) - miles(b, WHICH[st + " " + name]) : 0))[0]; if (w) w.known = i + 1; });
    for (const w of by[st]) ids.set(w.id, w);
  }
  return (kept = { by, ids });
}
// The outline of a state on the drawing, to light it on the home page's card.
let drawn = null;
export const usShape = (st) => (drawn = drawn || JSON.parse(readFileSync(new URL("../data/us-map.json", import.meta.url), "utf8")).states)[st];
export const usWater = (id) => all().ids.get(id) || null;
export const usList = (st) => (Object.hasOwn(STATES, st) ? all().by[st] : null);
// By name, the ones that start with what was typed first. "madison mt" or "madison montana" narrows it to the state.
export function usFind(text, limit = 6) {
  let t = String(text).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(), only = "";
  for (const [st, name] of Object.entries(STATES)) { const m = [name.toLowerCase(), st.toLowerCase()].find((x) => t.endsWith(" " + x)); if (m) { only = st; t = t.slice(0, -m.length - 1); break; } }
  if (t.length < 2) return [];
  const hit = [];
  for (const st of only ? [only] : Object.keys(STATES)) for (const w of all().by[st]) { const n = w.name.toLowerCase(), i = n.indexOf(t); if (i >= 0) hit.push([i === 0 ? (/^( (river|creek))?$/.test(n.slice(t.length)) ? 0 : 1) : n[i - 1] === " " ? 2 : 3, / river$/.test(n) ? 0 : 1, w]); }
  return hit.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].name.length - b[2].name.length || a[2].st.localeCompare(b[2].st)).slice(0, limit).map((x) => x[2]);
}
