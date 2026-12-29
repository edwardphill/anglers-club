// Shops and guides anyone signed in with Google adds, and what a site admin adds or removes, on the page itself. The starting list is
// data/outfitters.json; this table holds the changes and wins over it. Removing only hides, so it can be put back.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { q } from "./db.js";
import { HttpError } from "./http.js";
import { oneLine } from "./shops.js";

const read = (f) => JSON.parse(readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
export const OUTFITTERS = read("outfitters.json");
const TOWNS = read("towns.json");
export const KINDS = { shop: "shops", guide: "guides", news: "news" };
const key = (s) => String(s).trim().toLowerCase();

export function town(city, state) {
  const k = key(city).replace(/^(mt\.?|mount) /, "mount ").replace(/[^a-z]+/g, " ").trim();
  return (Object.hasOwn(TOWNS, state) && Object.hasOwn(TOWNS[state], k) && TOWNS[state][k]) || null;
}
// The part of the country the drawn map shows (public/outfitters.js). A pin outside it would never be seen.
export const onMap = (at) => !!at && at[0] != null && at[1] != null && at[0] >= 33.6 && at[0] <= 37 && at[1] >= -87.45 && at[1] <= -81.2;
const placed = (x) => { if (x.lat != null) return x; const [lat, lon] = town(x.city, x.state) || [null, null]; return { ...x, lat, lon }; };

export async function changes() { return q("select kind, name, data, hidden, at from listings order by at desc limit 1000"); }

// The list the page shows: the file, minus what was removed, with what was added.
// paged: the names that have a page of their own here (lib/claims.js); the page is listed instead of the line.
export function merged(kind, rows, paged = new Set()) {
  const mine = rows.filter((r) => r.kind === kind), by = new Map(mine.map((r) => [key(r.name), r]));
  const base = (OUTFITTERS[KINDS[kind]] || []).filter((x) => !by.has(key(x.name)));
  const added = mine.filter((r) => !r.hidden).map((r) => ({ ...r.data, name: r.name }));
  return [...base, ...added].filter((x) => !paged.has(key(x.name))).map(placed);
}

export const phone = (v) => { const d = oneLine(v, 40).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); if (d && d.length !== 10) throw new HttpError(400, "A phone number has 10 digits."); return d && `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`; };
function link(v, what) {
  let u = oneLine(v, 400); if (!u) return "";
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { const p = new URL(u); if (!/^https?:$/.test(p.protocol) || !p.hostname.includes(".")) throw 0; return p.href; } catch { throw new HttpError(400, `Check the ${what}.`); }
}
export function listingFields(kind, b) {
  const name = oneLine(b.name, kind === "news" ? 160 : 80);
  if (!name) throw new HttpError(400, kind === "news" ? "Write a headline." : "Add a name.");
  if (kind === "news") { const website = link(b.website, "link"); if (!website) throw new HttpError(400, "Add a link."); return { name, data: { website } }; }
  const city = oneLine(b.city, 60), state = oneLine(b.state, 2).toUpperCase(), at = town(city, state);
  if (!at) throw new HttpError(400, "That town isn't on the map. Check the spelling, or use the nearest bigger town.");
  if (!onMap(at)) throw new HttpError(400, "That town is outside the area the map covers: Middle and East Tennessee, western North Carolina and North Georgia.");
  const data = { city, state, phone: phone(b.phone), website: link(b.website, "website"), lat: at[0], lon: at[1], approx: true };
  if (!data.phone && !data.website) throw new HttpError(400, "Add a phone number or a website.");
  if (kind === "guide") data.waters = oneLine(b.waters, 160); else data.address = oneLine(b.address, 100);
  return { name, data };
}
export const ownListings = (user) => q("select kind, name from listings where by_user = $1 and not hidden and kind <> 'news'", [user.id]);
export async function addListing(user, kind, b, admin) {
  const { name, data } = listingFields(kind, b), rows = await changes();
  if (kind !== "news" && (await q(`select 1 as x from ${kind === "shop" ? "fly_shops" : "guides"} where (lower(name) = lower($1) and status = 'active') or lower(listing) = lower($1)`, [name])).length) throw new HttpError(409, "That one already has a page here.");
  if (kind !== "news" && merged(kind, rows).some((x) => key(x.name) === key(name))) throw new HttpError(409, "That one is already on the map.");
  // What the admin took down stays down; people can put back only their own.
  const was = rows.find((r) => r.kind === kind && r.hidden && key(r.name) === key(name));
  if (was && !admin && !(await q("select 1 as x from listings where kind = $1 and lower(name) = lower($2) and by_user = $3", [kind, name, user.id])).length) throw new HttpError(409, "That name was taken off the map. Ask about it in the forum.");
  await q(`insert into listings (id, kind, name, data, hidden, by_user, at) values ($1, $2, $3, $4::jsonb, false, $5, $6)
    on conflict (kind, lower(name)) do update set name = excluded.name, data = excluded.data, hidden = false, by_user = excluded.by_user, at = excluded.at`,
  [randomUUID(), kind, name, JSON.stringify(data), user.id, Date.now()]);
}
export async function removeListing(user, kind, name) {
  const x = kind === "news" ? { name } : merged(kind, await changes()).find((y) => key(y.name) === key(name));
  if (!x) throw new HttpError(404, "That one is already gone.");
  const { name: n, ...data } = x;
  await q(`insert into listings (id, kind, name, data, hidden, by_user, at) values ($1, $2, $3, $4::jsonb, true, $5, $6)
    on conflict (kind, lower(name)) do update set hidden = true, by_user = excluded.by_user`, [randomUUID(), kind, n, JSON.stringify(data), user.id, Date.now()]);
}
export async function restoreListing(kind, name) {
  if (!(await q("update listings set hidden = false where kind = $1 and lower(name) = lower($2) and hidden returning id", [kind, String(name)])).length) throw new HttpError(404, "That one isn't in the removed list.");
}
