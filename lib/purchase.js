// The Trout Map purchase, for testing only: three fish are free, then one payment lets the list keep growing.
// It runs only where TROUT_PURCHASE=test, and never on the live site (see PURCHASE_TEST in lib/db.js, which also keeps
// everything done there in database tables of its own, away from real people's lists).
// With STRIPE_SECRET_KEY set to a Stripe test key, paying goes through Stripe's own checkout page. With no key, a stand-in
// page at /api/trout?checkout=<id> plays that part. A live Stripe key is refused.
// Coming back from paying is never taken as proof: Stripe is asked whether the payment went through, then and each time the
// list loads, so someone who pays and closes the page is still unlocked. That is why there is no webhook.
import { q, PURCHASE_TEST } from "./db.js";
import { HttpError, str } from "./http.js";
import { newId, limit } from "./auth.js";

export { PURCHASE_TEST };
export const FREE = 3;
const CENTS = () => { const n = Number(process.env.TROUT_PRICE_CENTS); return Number.isInteger(n) && n >= 50 ? n : 999; };
const money = (c) => "$" + (c / 100).toFixed(2).replace(/\.00$/, "");
const stripeKey = () => {
  const k = String(process.env.STRIPE_SECRET_KEY || "").trim();
  if (k && !/^(sk|rk)_test_/.test(k)) throw new HttpError(503, "The Stripe key here isn't a test key, so nothing was charged. Use one that starts with sk_test_.");
  return k;
};

async function stripe(path, form) {
  let res, out;
  try {
    res = await fetch("https://api.stripe.com/v1/" + path, {
      method: form ? "POST" : "GET", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + stripeKey(), ...(form ? { "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": form.client_reference_id } : {}) },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    out = await res.json();
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(503, "Couldn't reach Stripe. Try again in a moment.");
  }
  if (!res.ok) { console.error("stripe", res.status, out && out.error && out.error.message); throw new HttpError(502, "Stripe turned that down. Nothing was charged."); }
  return out;
}

const markPaid = (id) => q("update trout_purchases set status = 'paid', paid_at = $2 where id = $1 and status = 'open'", [id, Date.now()]);
const isPaid = async (user) => (await q("select 1 as yes from trout_purchases where user_id = $1 and status = 'paid' limit 1", [user.id])).length > 0;

// Asks Stripe about the payments this person started in the last two days (its pages close after one).
async function settle(user) {
  const open = await q("select id, session_id from trout_purchases where user_id = $1 and status = 'open' and session_id <> '' and at > $2 order by at desc limit 3", [user.id, Date.now() - 48 * 3600e3]);
  for (const p of open) {
    const s = await stripe("checkout/sessions/" + encodeURIComponent(p.session_id));
    if (s.payment_status === "paid" && s.client_reference_id === p.id && s.livemode === false) { await markPaid(p.id); return; }
  }
}

// What the page shows. `check` also asks Stripe first; if Stripe can't be reached the list still loads.
export async function plan(user, check) {
  const base = { free: FREE, price: money(CENTS()), paid: false, used: 0, card: !!process.env.STRIPE_SECRET_KEY };
  if (!user) return base;
  let paid = await isPaid(user);
  if (!paid && check) { try { await settle(user); paid = await isPaid(user); } catch (e) { console.error(e); } }
  const [c] = await q("select count(*)::int as n from catches where user_id = $1", [user.id]);
  return { ...base, paid, used: c.n };
}

// Before a new fish is saved. Fish already on a list are never touched, however many there are.
export async function allowAdd(user) {
  const p = await plan(user);
  if (!p.paid && p.used >= FREE) throw new HttpError(402, `Your first ${FREE} fish are free. Pay ${p.price} once to log more.`);
}

// Starts a payment and answers with the page to send the person to.
export async function startPurchase(user, req, species) {
  if (await isPaid(user)) throw new HttpError(409, "You've already paid. Log as many as you want.");
  await limit(`trout-buy:${user.id}`, 20, 3600e3, "That's a lot of tries in an hour. Try again later.");
  const key = stripeKey(), id = newId("p", 16), cents = CENTS();
  // Back to the address they came from (a preview), not the main site.
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) throw new HttpError(400, "That address doesn't look right.");
  const origin = (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http://" : "https://") + host;
  const back = (how) => `${origin}/trout?${how}=${id}${species ? "&fish=" + species : ""}`;
  await q("insert into trout_purchases (id, user_id, species, cents, at) values ($1, $2, $3, $4, $5)", [id, user.id, species, cents, Date.now()]);
  if (!key) return { url: "/api/trout?checkout=" + id };
  const s = await stripe("checkout/sessions", {
    mode: "payment", client_reference_id: id, success_url: back("paid"), cancel_url: back("unpaid"),
    "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(cents),
    "line_items[0][price_data][product_data][name]": "Trout Map: log as many trout as you want",
    ...(user.email ? { customer_email: user.email } : {}),
  });
  if (s.livemode !== false || !/^https:\/\/checkout\.stripe\.com\//.test(s.url || "")) throw new HttpError(502, "Stripe didn't answer with a test page, so nothing was charged.");
  await q("update trout_purchases set session_id = $2 where id = $1", [id, s.id]);
  return { url: s.url };
}

// The stand-in for Stripe's page. Only its own rows can be paid this way: never one that has a Stripe page.
export async function pretendPay(user, id) {
  if (stripeKey()) throw new HttpError(400, "Pay on Stripe's page.");
  const rows = await q("update trout_purchases set status = 'paid', paid_at = $3 where id = $1 and user_id = $2 and status = 'open' and session_id = '' returning id", [id, user.id, Date.now()]);
  if (!rows.length) throw new HttpError(404, "That payment isn't open anymore. Go back and start again.");
}
export const startOver = async (user) => {
  await q("delete from catches where user_id = $1", [user.id]);
  await q("delete from trout_purchases where user_id = $1", [user.id]);
};

export async function pretendPage(req, res) {
  const [p] = await q("select id, cents, species from trout_purchases where id = $1 and status = 'open' and session_id = ''", [str(req.query.checkout, 60)]);
  res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Robots-Tag", "noindex");
  if (!p) { res.statusCode = 404; return res.end(`<!doctype html><meta name="viewport" content="width=device-width"><p style="font:1rem system-ui;padding:24px">That payment isn't open anymore. <a href="/trout">Back to the Trout Map</a></p>`); }
  const fish = p.species ? "&fish=" + p.species : "", back = `/trout?unpaid=${p.id}${fish}`;
  res.statusCode = 200;
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test payment</title>
<style>body{margin:0;background:#F6F8F6;color:#0C1A14;font:1rem/1.5 Inter,system-ui,sans-serif}main{max-width:420px;margin:0 auto;padding:28px 20px;display:grid;gap:16px}
.t{background:#EBC07A;border-radius:8px;padding:12px 14px}h1{font-size:1.35rem;line-height:1.25;margin:0}.p{font-size:2.4rem;font-weight:700;line-height:1}.b{background:#fff;border:1px solid #D5DDD8;border-radius:12px;padding:18px;display:grid;gap:12px}
.b div{border:1px solid #D5DDD8;border-radius:8px;padding:11px 12px;color:#55645C;font-variant-numeric:tabular-nums}button,a.x{font:600 1rem/1 inherit;font-family:inherit;min-height:48px;border-radius:8px;cursor:pointer}
button{background:#0F3D2E;color:#fff;border:0}button:disabled{opacity:.6}a.x{display:grid;place-items:center;color:#0F3D2E}#e{color:#A8321F;margin:0}#e:empty{display:none}</style></head><body><main>
<p class="t" style="margin:0"><b>Test payment.</b> This page stands in for Stripe's. The card is made up and no money moves.</p>
<h1>Trout Map: log as many trout as you want</h1><div class="p">${money(p.cents)}</div>
<div class="b"><div>4242 4242 4242 4242</div><div>12 / 34 &nbsp;&nbsp; 123</div><p id="e" role="alert"></p><button id="pay" type="button">Pay ${money(p.cents)}</button></div>
<a class="x" href="${back}">Back without paying</a></main>
<script>document.getElementById("pay").onclick = async function () {
  var b = this, e = document.getElementById("e"), t = ""; b.disabled = true; e.textContent = "";
  try { t = JSON.parse(localStorage.getItem("nac-auth")).token; } catch (x) {}
  try {
    var r = await fetch("/api/trout", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + t }, body: JSON.stringify({ op: "pretend-pay", id: "${p.id}" }) }), o = await r.json();
    if (!r.ok) throw new Error(o.error); location.replace("/trout?paid=${p.id}${fish}");
  } catch (x) { e.textContent = x.message || "That didn't go through. Try again."; b.disabled = false; }
};</script></body></html>`);
}
