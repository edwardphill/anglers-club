// "Is this your shop?": the owner of a shop or guide on the map asks for its page, and the site admin approves or declines
// it on My shop. Nothing changes hands until then. What a person can ask for: a line in the directory (lib/listings.js),
// or a shop page the admin made that nobody runs yet (fly_shops.managed). Approving a directory line makes a page from it;
// the page remembers the line in its `listing` column, which keeps that line off the lists so nothing shows twice.
import { q } from "./db.js";
import { newId, limit } from "./auth.js";
import { HttpError } from "./http.js";
import { oneLine, slugify, DAY } from "./shops.js";
import { guideSlug, igHandle } from "./guides.js";
import { changes, merged, phone } from "./listings.js";

const key = (s) => String(s).trim().toLowerCase();
const TABLE = { shop: "fly_shops", guide: "guides" };
const kindOf = (v) => { if (!Object.hasOwn(TABLE, v)) throw new HttpError(400, "That isn't a list on this site."); return v; };

// The directory lines that have a page here now, for merged(): {shop: Set, guide: Set} of lowercase names.
export async function paged() {
  const rows = await q("select 'shop' as kind, listing from fly_shops where listing <> '' union all select 'guide', listing from guides where listing <> ''");
  return { shop: new Set(rows.filter((r) => r.kind === "shop").map((r) => key(r.listing))), guide: new Set(rows.filter((r) => r.kind === "guide").map((r) => key(r.listing))) };
}
export async function openListing(kind, name) {
  return merged(kind, await changes(), (await paged())[kind]).find((x) => key(x.name) === key(name)) || null;
}

// What is being asked for, as it stands now: {name, page} for a shop page nobody runs, {name, line} for a directory line.
async function target(kind, name, page) {
  if (page) {
    const [s] = kind === "shop" ? await q("select * from fly_shops where slug = $1 and status = 'active'", [page]) : [];
    if (!s) throw new HttpError(404, "That page isn't here anymore.");
    if (!s.managed) throw new HttpError(409, "Someone from the shop already runs this page. Ask them to invite you.");
    return { name: s.name, page: s };
  }
  const line = await openListing(kind, name);
  if (!line) throw new HttpError(404, "That one isn't open to claim. It may have an owner already.");
  return { name: line.name, line };
}

export async function askClaim(user, ip, b) {
  if (!user.g) throw new HttpError(403, "Sign in with Google first, so the page is tied to an account you can get back into.");
  const kind = kindOf(b.kind), page = oneLine(b.page, 60).toLowerCase();
  const who = oneLine(b.name, 80), role = oneLine(b.role, 60), tel = phone(b.phone);
  if (who.length < 2) throw new HttpError(400, "Add your name.");
  if (!role) throw new HttpError(400, "Add your role.");
  if (!tel) throw new HttpError(400, "Add a phone number.");
  const t = await target(kind, oneLine(b.listing, 80), page);
  const [had] = await q("select 1 as x from shop_claims where user_id = $1 and kind = $2 and page = $3 and lower(listing) = lower($4) and status = 'pending'", [user.id, kind, page, t.name]);
  if (had) throw new HttpError(409, "You already asked for this one. It's waiting to be approved.");
  await limit(`claim:${user.id}`, 5, DAY, "That's a lot for one day. Try again tomorrow.");
  await limit(`claimip:${ip}`, 15, DAY, "Too many from here today. Try again tomorrow.");
  await q(`insert into shop_claims (id, kind, listing, page, user_id, name, role, phone, status, at) values ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9) on conflict do nothing`,
    [newId("clm"), kind, t.name, page, user.id, who, role, tel, Date.now()]);
  return { ok: true, name: t.name };
}

// The person's own claims that aren't theirs yet. The admin's list carries who asked; nobody else is ever sent that.
export const myClaims = async (user) => (await q("select kind, listing, status from shop_claims where user_id = $1 and status <> 'approved' order by at desc limit 10", [user.id])).map((c) => ({ kind: c.kind, listing: c.listing, status: c.status }));
export const waiting = async () => (await q(
  `select c.id, c.kind, c.listing, c.page, c.name, c.role, c.phone, c.at, u.email from shop_claims c join users u on u.id = c.user_id where c.status = 'pending' order by c.at limit 100`,
)).map((c) => ({ id: c.id, kind: c.kind, listing: c.listing, page: c.page, name: c.name, role: c.role, phone: c.phone, email: c.email, at: Number(c.at) }));

async function freeSlug(table, slug) {
  const [taken] = await q(`select 1 as x from ${table} where slug = $1`, [slug]);
  return taken ? `${slug.slice(0, 35)}-${newId("", 2)}` : slug;
}
// A website that is really an Instagram link goes where Instagram names go.
const split = (u) => { const h = /^https?:\/\/(www\.)?instagram\.com\//i.test(u || "") ? igHandle(u) : ""; return h ? { website: "", ig: h } : { website: u || "", ig: "" }; };

async function shopFromLine(x, by, now) {
  const { website, ig } = split(x.website), id = newId("shp");
  let slug = slugify(x.name) || "shop"; if (slug.length < 3) slug += "-fly-shop";
  await q(`insert into fly_shops (id, slug, name, city, state, lat, lon, website, instagram, phone, address, listing, managed, created_by, at)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $3, false, $12, $13)`,
  [id, await freeSlug("fly_shops", slug), x.name, x.city, x.state, x.approx ? null : x.lat, x.approx ? null : x.lon, website, ig, x.phone || "", [x.address, x.zip].filter(Boolean).join(", "), by, now]);
  return id;
}

export async function approveClaim(id) {
  const now = Date.now();
  // Taken in one statement, so a double tap can't make two pages. Put back if the page can't be made.
  const [c] = await q("update shop_claims set status = 'approved', decided_at = $2 where id = $1 and status = 'pending' returning *", [id, now]);
  if (!c) throw new HttpError(404, "That claim was already answered.");
  try {
    const t = await target(c.kind, c.listing, c.page);
    if (c.kind === "shop") {
      const shop = t.page ? t.page.id : await shopFromLine(t.line, c.user_id, now);
      await q("insert into shop_members (shop_id, user_id, role, at) values ($1, $2, 'owner', $3) on conflict (shop_id, user_id) do update set role = 'owner'", [shop, c.user_id, now]);
      await q("update fly_shops set managed = false where id = $1", [shop]);
    } else {
      const x = t.line, { website, ig } = split(x.website);
      await q("delete from guides where user_id = $1 and name = ''", [c.user_id]);   // what is left of a page that was taken down and then deleted
      const [g] = await q("select id, listing from guides where user_id = $1", [c.user_id]);
      if (g && g.listing) throw new HttpError(409, `This person already runs ${g.listing}. An account can have one guide page.`);
      // They may have made their own page already: then the directory line just gives way to it.
      if (g) await q("update guides set listing = $2, phone = case when phone = '' then $3 else phone end, updated = $4 where id = $1", [g.id, x.name, x.phone || "", now]);
      else await q(`insert into guides (id, slug, user_id, name, city, state, website, instagrams, waters, phone, listing, status, at, updated) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $4, 'active', $11, $11)`,
        [newId("gd"), await freeSlug("guides", guideSlug(x.name)), c.user_id, x.name, x.city, x.state, website, JSON.stringify(ig ? [ig] : []), x.waters || "", x.phone || "", now]);
    }
  } catch (e) {
    await q("update shop_claims set status = 'pending', decided_at = null where id = $1", [c.id]);
    throw e;
  }
  return { ok: true };
}

// The details go when a claim is declined; what stays is that this account asked and was told no.
export async function declineClaim(id) {
  const r = await q("update shop_claims set status = 'declined', name = '', role = '', phone = '', decided_at = $2 where id = $1 and status = 'pending' returning id", [id, Date.now()]);
  if (!r.length) throw new HttpError(404, "That claim was already answered.");
  return { ok: true };
}
