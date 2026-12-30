// Every fly shop and guide the site knows, read from the database, for the MCP server and the area pages.
import { q, ensureSchema } from "./db.js";
import { shopOut } from "./shops.js";
import { changes, merged } from "./listings.js";
import { paged } from "./claims.js";
import { HOME_RIVERS, findTown } from "./facts.js";

// The directory plus the shops and guides that have a page of their own, in one list.
export async function directory(kind) {
  await ensureSchema();
  const list = merged(kind, await changes(), (await paged())[kind]);
  const own = kind === "shop"
    ? (await q("select s.*, null as last_report from fly_shops s where s.status = 'active' order by s.name limit 300")).map(shopOut).map((s) => ({ name: s.name, city: s.city, state: s.state, address: s.address, phone: s.phone, website: s.website, lat: s.lat, lon: s.lon, page: "/shops/" + s.slug }))
    : (await q("select slug, name, city, state, website, lat, lon, rivers from guides where status = 'active' order by name limit 300")).map((g) => ({ name: g.name, city: g.city, state: g.state, website: g.website, lat: g.lat, lon: g.lon, waters: (g.rivers || []).map((k) => (HOME_RIVERS.find((r) => r.key === k) || {}).name).filter(Boolean).join(", "), page: "/guides/" + g.slug }));
  const have = new Set(own.map((x) => x.name.toLowerCase()));
  return [...own, ...list.filter((x) => !have.has(x.name.toLowerCase()))].map((x) => { if (x.lat != null) return x; const at = findTown(`${x.city}, ${x.state}`); return at ? { ...x, lat: at.lat, lon: at.lon } : x; });
}
