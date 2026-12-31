// Orders for a private trip site, from payment to the link the group opens: the buyer's page is /trip-site/order
// (public/trip-order.js), Edward's is /admin/trips (public/trip-desk.js), and both talk to /api/trips (through api/forum.js).
// We host the site. The buyer opens no accounts and is never given the code.
//
//   open      started, not paid             paid     paid; the buyer has the form to fill in
//   queued    answers in, not begun         building being built (the answers are locked)
//   review    the buyer has it to try       changes  the buyer's one round of changes is being made
//   live      approved; the buyer has the address and trip code to send the group
//   canceled  stopped or taken down; money goes back by hand in Stripe
//
// Real money needs all of: TRIP_SALES=live, a live STRIPE_SECRET_KEY, the production site, and PLAN.priceSet. Short of
// that only the site admin can order, as a trial run: on Stripe's test page if the key is a test key, else on a stand-in.
// Coming back from paying proves nothing. Stripe is asked, then and whenever the buyer's page or the desk loads, so there is no webhook.
//   GET  /api/trips            { open, trial, price, months, looks, orders }   the caller's own orders
//   GET  /api/trips?desk=1     { orders }                                      everyone's, for the admin
//   POST /api/trips { op, id, ... }   buyer: start, pretend-pay, details, approve, changes     admin: begin, send, cancel
import { route, readBody, str, HttpError } from "./http.js";
import { q, ensureSchema } from "./db.js";
import { currentUser, isAdmin, newId, limit } from "./auth.js";
import { PLAN, LOOKS, money } from "./trip-plan.js";

const key = () => String(process.env.STRIPE_SECRET_KEY || "").trim();
export const selling = () => process.env.TRIP_SALES === "live" && process.env.VERCEL_ENV === "production" && PLAN.priceSet && /^(sk|rk)_live_/.test(key());
const testKey = () => /^(sk|rk)_test_/.test(key());

async function stripe(path, form) {
  let res, out;
  try {
    res = await fetch("https://api.stripe.com/v1/" + path, {
      method: form ? "POST" : "GET", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + key(), ...(form ? { "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": form.client_reference_id } : {}) },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    out = await res.json();
  } catch { throw new HttpError(503, "Couldn't reach Stripe. Nothing was charged. Try again in a moment."); }
  if (!res.ok) { console.error("stripe", res.status, out && out.error && out.error.message); throw new HttpError(502, "Stripe turned that down. Nothing was charged."); }
  return out;
}

// Asks Stripe about unpaid orders from the last three days (its pages close after one). `who`: one buyer, or everyone for the desk.
async function settle(who) {
  if (!key()) return;
  const rows = await q("select id, session_id, cents, live from trip_orders where status = 'open' and session_id <> '' and at > $1 and ($2 = '' or user_id = $2) order by at desc limit 10", [Date.now() - 3 * 864e5, who || ""]);
  for (const o of rows) {
    if (o.live !== /^(sk|rk)_live_/.test(key())) continue;   // the other kind of key can't see it
    try {
      const s = await stripe("checkout/sessions/" + encodeURIComponent(o.session_id));
      if (s.payment_status === "paid" && s.client_reference_id === o.id && s.livemode === o.live && s.amount_total === o.cents)
        await q("update trip_orders set status = 'paid', paid_at = $2, moved_at = $2, payment_id = $3 where id = $1 and status = 'open'", [o.id, Date.now(), str(s.payment_intent, 80)]);
    } catch (e) { console.error(e); }   // the page still loads
  }
}

const parse = (s) => { try { return JSON.parse(s) || {}; } catch { return {}; } };
// Whose turn it is: "us", "you" (the buyer) or "" when there's nothing left to do.
export const turn = (status) => (["queued", "building", "changes"].includes(status) ? "us" : ["paid", "review"].includes(status) ? "you" : "");
// A year (PLAN.months) from the last day of the trip.
function until(o) { const d = new Date((o.ends || o.starts) + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + o.months); return d.toISOString().slice(0, 10); }
function out(o, desk) {
  const ready = o.status === "review" || o.status === "live";
  return {
    id: o.id, status: o.status, trial: !o.live, price: money(o.cents), at: Number(o.at), paidAt: Number(o.paid_at), region: o.region, starts: o.starts, ends: o.ends, until: until(o),
    details: parse(o.details), site: ready || desk ? o.site : "", code: ready || desk ? o.code : "", changes: o.changes, turn: turn(o.status),
    ...(desk ? { name: o.name || "", email: o.email, payment: o.payment_id } : {}),
  };
}
const COLS = "o.*, u.name from trip_orders o left join users u on u.id = o.user_id";

// For the count in the admin's menu.
export async function waitingOrders() {
  const [r] = await q("select count(*)::int as n from trip_orders where status in ('queued', 'building', 'changes')");
  return r.n;
}

const pick = (v, from, what) => { if (typeof v !== "string" || !Object.hasOwn(from, v)) throw new HttpError(400, what); return v; };
const line = (v, max) => str(typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ") : "", max);
function regionIn(v) { const r = line(v, 120); if (r.length < 2) throw new HttpError(400, "Type the river or area you want covered."); return r; }
function detailsIn(b) {
  const rivers = [...new Set(String(typeof b.rivers === "string" ? b.rivers : "").slice(0, 2000).split(/[\n,;]+/).map((r) => line(r, 60)).filter(Boolean))].slice(0, 6);
  if (!rivers.length) throw new HttpError(400, "Name at least one river, creek or lake.");
  return { rivers, name: line(b.name, 60), look: pick(b.look, LOOKS, "Pick a look."), notes: str(b.notes, 1500) };
}
// The trip's dates. The last day can be left out for a day trip. Yesterday still counts, since the buyer may be behind us, and once it's paid for a trip under way is fine (`late`).
const DATE = /^\d{4}-\d{2}-\d{2}$/, real = (d) => DATE.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
function datesIn(b, late) {
  const starts = str(b.starts, 10), ends = str(b.ends, 10) || starts, day = (ms) => new Date(Date.now() + ms).toISOString().slice(0, 10);
  if (!real(starts) || !real(ends)) throw new HttpError(400, "Pick the day your trip starts.");
  if (!late && starts < day(-864e5)) throw new HttpError(400, "That start date has passed.");
  if (ends < starts) throw new HttpError(400, "The last day is before the first.");
  if (starts > day(730 * 864e5) || Date.parse(ends) - Date.parse(starts) > 92 * 864e5) throw new HttpError(400, "Check the dates. A trip can be up to three months long and two years away.");
  return [starts, ends];
}
function webLink(v) {
  let u; try { u = new URL(str(v, 500)); } catch { u = null; }
  if (!u || u.protocol !== "https:" || u.username) throw new HttpError(400, "Paste the whole address, starting with https://");
  return u.href;
}

// Moves an order on, only from where it is expected to be, so a second tap or an old tab changes nothing.
async function move(id, from, set, params = []) {
  const rows = await q(`update trip_orders set ${set}, moved_at = $3 where id = $1 and status = any(string_to_array($2, ',')) returning id`, [id, from, Date.now(), ...params]);
  if (!rows.length) throw new HttpError(409, "This order has already moved on. Refresh the page.");
}

async function start(user, req, b) {
  const live = selling();
  if (!live && !isAdmin(user)) throw new HttpError(403, "Ordering isn't open yet.");
  if (!user.g || !user.email) throw new HttpError(401, "Sign in with Google first, so you can get back to your order.");
  const region = regionIn(b.region), [starts, ends] = datesIn(b);
  await limit(`trip-buy:${user.id}`, 10, 3600e3, "That's a lot of tries in an hour. Try again later.");
  const id = newId("r", 16), page = !live && !testKey() ? "" : "stripe";
  await q("insert into trip_orders (id, user_id, email, live, cents, months, region, starts, ends, at, moved_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)", [id, user.id, user.email, live, PLAN.cents, PLAN.months, region, starts, ends, Date.now()]);
  if (!page) return { url: "/trip-site/order?pay=" + id };
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) throw new HttpError(400, "That address doesn't look right.");
  const at = (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http://" : "https://") + host + "/trip-site/order";
  const s = await stripe("checkout/sessions", {
    mode: "payment", client_reference_id: id, customer_email: user.email, success_url: `${at}?paid=${id}`, cancel_url: `${at}?unpaid=${id}`,
    "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(PLAN.cents),
    "line_items[0][price_data][product_data][name]": "Private trip site: " + region,
    "payment_intent_data[description]": "Trip site order " + id, "payment_intent_data[receipt_email]": user.email,
  });
  if (s.livemode !== live || !/^https:\/\/checkout\.stripe\.com\//.test(s.url || "")) throw new HttpError(502, "Stripe didn't answer as expected, so nothing was charged.");
  await q("update trip_orders set session_id = $2 where id = $1", [id, s.id]);
  return { url: s.url };
}

const BUYER = {
  // The stand-in for Stripe's page: trial orders only, and never one that has a Stripe page.
  "pretend-pay": async (o) => {
    if (o.live || o.session_id) throw new HttpError(400, "Pay on Stripe's page.");
    await move(o.id, "open", "status = 'paid', paid_at = $3");
  },
  details: async (o, b) => move(o.id, "paid,queued", "status = 'queued', region = $4, starts = $5, ends = $6, details = $7", [regionIn(b.region), ...datesIn(b, true), JSON.stringify(detailsIn(b))]),
  approve: async (o) => move(o.id, "review", "status = 'live'"),
  changes: async (o, b) => {
    const text = str(b.text, 3000);
    if (text.length < 3) throw new HttpError(400, "Say what you'd like changed.");
    if (o.changes) throw new HttpError(409, "Your round of changes is already used.");
    await move(o.id, "review", "status = 'changes', changes = $4", [text]);
  },
};
const yes = (b, names, text) => { if (!names.every((n) => b[n] === true)) throw new HttpError(400, text); };
const DESK = {
  begin: async (o) => move(o.id, "queued", "status = 'building'"),
  send: async (o, b) => {
    yes(b, ["rules", "dates", "phone"], "Tick all three checks first.");
    const code = str(b.code, 40);
    if (!/^[A-Za-z0-9-]{4,40}$/.test(code)) throw new HttpError(400, "Type the trip code that opens the site: 4 letters or numbers at least, no spaces.");
    await move(o.id, "building,changes,review", "status = 'review', site = $4, code = $5", [webLink(b.url), code]);
  },
  cancel: async (o) => move(o.id, "paid,queued,building,review,changes,live", "status = 'canceled'"),
};

export const tripApi = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  const user = await currentUser(req), admin = isAdmin(user);
  const mine = async () => (user && user.g ? (await q(`select ${COLS} where o.user_id = $1 and o.status <> 'open' order by o.at desc limit 20`, [user.id])).map((o) => out(o)) : []);
  const desk = async () => (await q(`select ${COLS} where o.status <> 'open' or o.at > $1 order by o.at desc limit 200`, [Date.now() - 14 * 864e5])).map((o) => out(o, true));
  if (req.method === "GET") {
    if (req.query && req.query.desk) {
      if (!user) throw new HttpError(401, "Sign in with Google to see this page.");
      if (!admin) throw new HttpError(403, "This page is only for the person who runs the site.");
      await settle();
      return { selling: selling(), priceSet: PLAN.priceSet, card: testKey(), orders: await desk() };
    }
    if (user && user.g) await settle(user.id);
    const open = selling();
    // No price until people can order, or until the admin tries it.
    return { open: open || admin, trial: !open, price: open || admin ? money(PLAN.cents) : "", months: PLAN.months, looks: LOOKS, orders: await mine() };
  }
  if (!user) throw new HttpError(401, "Sign in with Google first.");
  const b = readBody(req), op = str(b.op, 20);
  if (op === "start") return await start(user, req, b);
  const forDesk = Object.hasOwn(DESK, op);
  if (!forDesk && !Object.hasOwn(BUYER, op)) throw new HttpError(400, "That isn't something an order does.");
  if (forDesk && !admin) throw new HttpError(403, "Only the site admin can do that.");
  await limit(`trip-order:${user.id}`, 200, 3600e3, "That's a lot of changes in an hour. Try again later.");
  const [o] = await q("select * from trip_orders where id = $1", [str(b.id, 60)]);
  if (!o || (!forDesk && o.user_id !== user.id)) throw new HttpError(404, "That order isn't here.");
  await (forDesk ? DESK : BUYER)[op](o, b);
  return { orders: forDesk ? await desk() : await mine() };
});
