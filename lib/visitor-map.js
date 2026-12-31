// Where a visitor's town goes on the admin page's map. Visits are kept by town name only (lib/visits.js), never with a position,
// so the name is looked up here: our three states in data/towns.json, the ones around them in data/nearby-towns.json (GeoNames,
// CC BY 4.0). A town outside the map, or one neither list knows, has no spot and stays in the page's list.
import { createRequire } from "node:module";
import { town } from "./listings.js";

let near;   // read the first time it's asked for; only the admin page needs it
// What the map shows, in degrees. public/admin.js draws the same box.
export const AREA = { x0: -90.3, x1: -78.3, y0: 31.7, y1: 38.9 };
export function spot({ country, region, city }) {
  if (country !== "US" || !city) return null;
  near ||= createRequire(import.meta.url)("../data/nearby-towns.json");
  const k = city.normalize("NFD").toLowerCase().replace(/^(mt\.?|mount) /, "mount ").replace(/[^a-z]+/g, " ").trim(), own = Object.hasOwn(near, region) && near[region];
  const at = town(city, region) || (own && Object.hasOwn(own, k) && own[k]) || null;
  return at && at[0] >= AREA.y0 && at[0] <= AREA.y1 && at[1] >= AREA.x0 && at[1] <= AREA.x1 ? [at[0], at[1]] : null;
}
