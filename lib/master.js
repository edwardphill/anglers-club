// Tennessee Master Angler: a private tracker for TWRA's Tennessee Angler Recognition Program (TARP). The state awards a
// certificate for each trophy-length fish and five Master Angler levels with patches. This is not the state's program:
// TWRA only counts fish it has certified, so each catch here is caught, mailed or certified, and the page keeps the
// official level apart from what the logged fish would add up to. The leaderboard shows everyone with a fish
// by first name unless they took themselves off. The hit list is the species someone is going after; it also shows on their
// profile (lib/profiles.js) while they are on the leaderboard. A catch belongs to a user (a saved name or Google).
import { q } from "./db.js";
import { HttpError, clientIp } from "./http.js";
import { newId, limit, firstName } from "./auth.js";
import { oneLine, validDay, ymd } from "./shops.js";
import { esc, layout } from "./pages.js";
import { pinPhoto } from "./board.js";

export const TARP = {
  checked: "2026-12-27", fee: "$5", days: 90,
  page: "https://www.tn.gov/twra/fishing/tennessee-angler-recognition-program.html",
  rules: "https://www.eregulations.com/tennessee/fishing/angler-recognition-program",
  form: "https://www.tn.gov/content/dam/tn/twra/documents/tarp/TWRA-Tennessee-Anglers-Recognition-Program-brochure.pdf",
};
// key, name, minimum inches. Black and white crappie share a row on TWRA's web chart and are two of its 27 species.
export const GROUPS = [
  ["Trout", [["brook", "Brook trout", 10], ["rainbow", "Rainbow trout", 24], ["brown", "Brown trout", 26], ["lake", "Lake trout", 28]]],
  ["Bass", [["largemouth", "Largemouth bass", 22], ["smallmouth", "Smallmouth bass", 20], ["spotted", "Spotted bass", 18], ["striped", "Striped bass", 40], ["hybrid", "Cherokee bass (hybrid striped)", 28], ["white_bass", "White bass", 18], ["yellow_bass", "Yellow bass", 11]]],
  ["Panfish", [["black_crappie", "Black crappie", 14], ["white_crappie", "White crappie", 14], ["bluegill", "Bluegill", 10], ["redear", "Redear sunfish", 11], ["rock_bass", "Rock bass", 10]]],
  ["Walleye, perch and musky", [["walleye", "Walleye", 28], ["sauger", "Sauger", 20], ["yellow_perch", "Yellow perch", 11], ["musky", "Muskellunge", 40]]],
  ["Catfish", [["channel_cat", "Channel catfish", 28], ["blue_cat", "Blue catfish", 36], ["flathead", "Flathead catfish", 36]]],
  ["Everything else", [["carp", "Common carp", 34], ["drum", "Freshwater drum", 28], ["bowfin", "Bowfin", 26], ["gar", "Longnose gar", 45]]],
];
export const SPECIES = Object.fromEntries(GROUPS.flatMap(([, l]) => l.map(([key, name, min]) => [key, { name, min }])));
export const LEVELS = [
  { n: 1, r: "I", need: 5, of: "fish", rule: "Five trophy fish, any species", gets: "Certificate and patch", c: "#1E6B45", c2: "#F2D479" },
  { n: 2, r: "II", need: 5, of: "species", rule: "Five different species", gets: "Certificate and patch", c: "#1F5F8B", c2: "#F1E9D2" },
  { n: 3, r: "III", need: 10, of: "species", rule: "Ten different species", gets: "Certificate, patch and a gift card", c: "#A6491F", c2: "#F6DFA4" },
  { n: 4, r: "IV", need: 15, of: "species", rule: "Fifteen different species", gets: "Certificate, patch and a trophy", c: "#6B2338", c2: "#DDE3E6" },
  { n: 5, r: "V", need: 20, of: "species", rule: "Twenty different species", gets: "Certificate, patch and an engraved plaque", c: "#16201C", c2: "#E3B341" },
];
export const STATUS = { caught: "Not sent yet", mailed: "Mailed to TWRA", certified: "Certified by TWRA" };

/* ---------- the count ---------- */
export function standing(catches) {
  const fish = catches.length, species = new Set(catches.map((c) => c.species)).size;
  const have = (l) => (l.of === "fish" ? fish : species);
  const got = LEVELS.filter((l) => have(l) >= l.need), next = LEVELS.find((l) => have(l) < l.need) || null;
  return { level: got.length ? got[got.length - 1].n : 0, fish, species, next: next ? { n: next.n, r: next.r, left: next.need - have(next), of: next.of } : null };
}
// The leaderboard's two numbers, from logged fish. Each patch is worth 20%, with credit for part of the next one; fish
// caught is species logged out of all 27. Rounded down, so 100% means done.
export function percents(fish, species) {
  const all = Object.keys(SPECIES).length, have = (l) => (l.of === "fish" ? fish : species);
  const i = LEVELS.findIndex((l) => have(l) < l.need), done = i < 0 ? LEVELS.length : i;
  let part = 0;
  if (i >= 0) { const l = LEVELS[i], from = i && LEVELS[i - 1].of === l.of ? LEVELS[i - 1].need : 0; part = (have(l) - from) / (l.need - from); }
  return { patches: done, program: Math.floor((done + part) * 100 / LEVELS.length + 1e-9), species, caught: Math.floor(species * 100 / all) };
}
const addDays = (day, n) => ymd(Date.parse(day + "T12:00:00Z") + n * 86400e3);

/* ---------- what a visitor may send ---------- */
export function catchInput(b, now = Date.now()) {
  const sp = Object.hasOwn(SPECIES, String(b.species)) ? SPECIES[b.species] : null;
  if (!sp) throw new HttpError(400, "Pick the species.");
  const n = Number(String(b.inches ?? "").trim());
  if (!(n > 0 && n <= 120)) throw new HttpError(400, "Enter the length in inches.");
  // The state measures to the nearest quarter inch.
  const inches = Math.round(n * 4) / 4;
  if (inches < sp.min) throw new HttpError(400, `A ${sp.name.toLowerCase()} has to be ${sp.min} inches or longer to count.`);
  const caught_on = String(b.date || "");
  if (!validDay(caught_on) || caught_on > ymd(now + 86400e3) || caught_on < "1950-01-01") throw new HttpError(400, "Pick the day you caught it.");
  return { species: b.species, inches, caught_on, water: oneLine(b.water, 60), status: statusInput(b.status || "caught") };
}
function statusInput(s) { if (!Object.hasOwn(STATUS, String(s))) throw new HttpError(400, "Pick where the application stands."); return s; }

/* ---------- database ---------- */
const COLS = "id, species, inches, caught_on, water, status, at, (b64 <> '') as photo";
export async function mine(user) {
  const rows = await q(`select ${COLS} from master_catches where user_id = $1 order by caught_on desc, at desc limit 500`, [user.id]);
  const catches = rows.map((r) => ({ id: r.id, species: r.species, name: (SPECIES[r.species] || {}).name || r.species, inches: r.inches, date: r.caught_on, water: r.water, status: r.status, photo: r.photo, by: addDays(r.caught_on, TARP.days) }));
  const [u] = await q("select master_hidden, hit_list from users where id = $1", [user.id]);
  return { user: { name: user.name, google: !!user.g }, board: !(u && u.master_hidden), hits: hitKeys(u && u.hit_list), catches, official: standing(catches.filter((c) => c.status === "certified")), logged: standing(catches) };
}
// A photo of the fish, ideally on the ruler. Only the owner can open it, and its location is removed.
async function photoOf(user, raw, req) {
  await limit(`own-photo-ip:${clientIp(req)}`, 150, 24 * 3600e3, "That's a lot of photos from this connection today. Try again tomorrow.");
  const p = pinPhoto(raw);
  await limit(`master-photo:${user.id}`, 40, 24 * 3600e3, "That's the day's limit of 40 photos. Come back tomorrow.");
  return p.buf.toString("base64");
}
export async function setPhoto(user, id, raw, req) {
  const [c] = await q("select id from master_catches where id = $1 and user_id = $2", [id, user.id]);
  if (!c) throw new HttpError(404, "That fish isn't on your list anymore.");
  await q("update master_catches set b64 = $3 where id = $1 and user_id = $2", [id, user.id, await photoOf(user, raw, req)]);
}
export async function photoB64(user, id) {
  const [r] = user ? await q("select b64 from master_catches where id = $1 and user_id = $2 and b64 <> ''", [id, user.id]) : [];
  return r ? r.b64 : null;
}
export async function addCatch(user, c, photo, req) {
  await limit(`master:${user.id}`, 80, 24 * 3600e3, "That's a lot of fish for one day. Come back tomorrow.");
  const [{ n }] = await q("select count(*)::int as n from master_catches where user_id = $1", [user.id]);
  if (n >= 500) throw new HttpError(400, "Your list is full at 500 fish.");
  const b64 = photo ? await photoOf(user, photo, req) : "";
  await q("insert into master_catches (id, user_id, species, inches, caught_on, water, status, b64, at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
    [newId("ma"), user.id, c.species, c.inches, c.caught_on, c.water, c.status, b64, Date.now()]);
}
export async function setStatus(user, id, status) {
  const rows = await q("update master_catches set status = $3 where id = $1 and user_id = $2 returning id", [id, user.id, statusInput(status)]);
  if (!rows.length) throw new HttpError(404, "That fish isn't on your list anymore.");
}
export async function dropCatch(user, id) { await q("delete from master_catches where id = $1 and user_id = $2", [id, user.id]); }

/* ---------- the hit list ---------- */
// The saved list, in the page's order. A species that has left the program drops out.
export const hitKeys = (saved) => { const on = new Set(String(saved || "").split(",")); return Object.keys(SPECIES).filter((k) => on.has(k)); };
// The whole list at once, so picking five fish is one save.
export async function setHits(user, list) {
  if (!Array.isArray(list) || list.length > 60 || !list.every((k) => typeof k === "string" && Object.hasOwn(SPECIES, k))) throw new HttpError(400, "Pick fish from the list.");
  await q("update users set hit_list = $2 where id = $1", [user.id, hitKeys(list.join(",")).join(",")]);
}
// What's left on it once the logged fish come off.
export const hitsLeft = (saved, catches) => { const got = new Set(catches.map((c) => c.species)); return hitKeys(saved).filter((k) => !got.has(k)).map((k) => ({ name: SPECIES[k].name, min: SPECIES[k].min })); };

/* ---------- the leaderboard ---------- */
export async function setBoard(user, on) { await q("update users set master_hidden = $2 where id = $1", [user.id, !on]); }
// The name a public leaderboard shows (this one and the Trout Map's, lib/trout.js): a first name, never an email.
export const boardName = (n) => { const f = firstName(n); return !f || f.includes("@") ? "Angler" : f; };
// Public, so nothing leaves here but a first name and the counts: no ids, full names, emails, dates, waters or photos.
// faces is profilesFor (lib/profiles.js) where a name should open that person's profile; the MCP tools and feeds don't pass it.
export async function leaderboard(user, faces) {
  const rows = await q("select u.id, u.name, count(*)::int as fish, count(distinct c.species)::int as species from master_catches c join users u on u.id = c.user_id where not u.master_hidden group by u.id, u.name");
  const who = faces ? await faces(rows.map((r) => r.id)) : {};
  return { rows: rows.map((r) => ({ name: boardName(r.name), ...(who[r.id] ? { member: who[r.id] } : {}), ...percents(r.fish, r.species), you: !!user && user.id === r.id }))
    .sort((a, b) => b.program - a.program || b.caught - a.caught || a.name.localeCompare(b.name)).slice(0, 50) };
}

/* ---------- the page ---------- */
// Our own drawing of a patch, not the state's.
export const patch = (l) => `<svg viewBox="0 0 200 200" role="img" aria-label="Master Angler ${l.r}"><defs><path id="up${l.n}" d="M34 100a66 66 0 0 1 132 0"/><path id="dn${l.n}" d="M23 100a77 77 0 0 0 154 0"/></defs>
<circle cx="100" cy="100" r="96" fill="${l.c2}"/><circle cx="100" cy="100" r="92" fill="none" stroke="${l.c}" stroke-opacity=".5" stroke-width="7" stroke-dasharray="2 2.2"/><circle cx="100" cy="100" r="86" fill="${l.c}"/><circle cx="100" cy="100" r="54" fill="none" stroke="${l.c2}" stroke-width="2.5" stroke-dasharray="6 3"/>
<g fill="${l.c2}" font-family="Source Sans,sans-serif" font-weight="700" text-anchor="middle"><text font-size="17" letter-spacing="2.2"><textPath href="#up${l.n}" startOffset="50%">MASTER ANGLER</textPath></text><text font-size="15" letter-spacing="3"><textPath href="#dn${l.n}" startOffset="50%">TENNESSEE</textPath></text><text x="100" y="134" font-size="36" font-family="Georgia,serif">${l.r}</text></g>
<path d="M60 86c10-15 30-20 50-13 7 2 13 6 18 10l13-11c-2 9-2 18 1 27l-14-10c-14 12-50 15-68-3z" fill="${l.c2}"/><path d="M92 71l9-8 12 11z" fill="${l.c2}"/><circle cx="71" cy="84" r="2.4" fill="${l.c}"/></svg>`;

const CSS = `
.ma-lede{color:var(--muted);font-size:1.1rem;margin:6px 0 8px}.ma-tarp{margin:0 0 18px}.ma-tarp a{display:inline-block;padding:8px 0;color:#1D5C63;font-weight:600;text-underline-offset:3px}
.ma-me{background:var(--paper);border:1px solid var(--hair);border-radius:12px;padding:18px;margin:0 0 22px}.ma-me h2{margin:0 0 4px}.ma-me p{margin:4px 0}.ma-me .cta{border:0;cursor:pointer;font-size:1rem;margin:12px 0 0;padding:13px 20px}
.ma-sign{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;margin-top:12px}.ma-link{background:none;border:0;padding:10px 0;font:inherit;color:var(--green);text-decoration:underline;cursor:pointer}
.ma-lv{list-style:none;margin:0 0 26px;padding:0;display:grid;grid-template-columns:repeat(5,1fr);gap:16px}.ma-lv li{text-align:center;font-size:.86rem;line-height:1.4}.ma-lv svg{width:100%;max-width:150px;display:block;margin:0 auto 8px;filter:drop-shadow(0 2px 3px rgba(12,26,20,.28))}
.ma-lv b{display:block;font-weight:600;font-size:.95rem}.ma-lv span{display:block;color:var(--muted)}.ma-lv .st{color:var(--green);font-weight:600}
.ma-sp{list-style:none;margin:0 0 18px;padding:0;border-top:1px solid var(--hair)}.ma-sp li{display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--hair);min-height:54px}.ma-sp .n{flex:1;min-width:0}.ma-sp .n small{display:block;color:var(--green);font-size:.84rem}.ma-sp .in{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}.ma-sp li.got .n{font-weight:600}.ma-sp li.got .n small{font-weight:400}
.ma-sp button{border:1px solid #B9C7BF;background:#fff;border-radius:8px;min-height:44px;padding:0 14px;font:500 .92rem var(--sans);color:var(--ink);cursor:pointer}
.ma-log{list-style:none;margin:8px 0 0;padding:0}.ma-log li{border-top:1px solid var(--hair);padding:12px 0;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.ma-log .d{flex:1 1 200px}.ma-log small{display:block;color:var(--muted)}.ma-log small.due{color:#8A3B12}.ma-log select{font:1rem var(--sans);min-height:44px;border:1px solid #B9C7BF;border-radius:8px;background:#fff;color:var(--ink);padding:0 8px}
.hl{margin:0 0 30px;scroll-margin-top:16px}.hl>p{margin:4px 0 12px;max-width:62ch}.hl .cta{border:0;cursor:pointer;font-size:1rem;margin:0;padding:14px 20px}.hl .ma-sp{border-top:4px solid #A8321F;background:var(--paper);margin-bottom:8px}.hl .ma-sp li{padding:0 12px}.hl li.done .n>span{text-decoration:line-through;text-decoration-color:#A8321F;text-decoration-thickness:2px;font-weight:400}
.ma .pk{border:0;margin:0;padding:0;min-width:0}.ma .pk legend{padding:0 0 6px;font-weight:600;font-size:.92rem}.ma .pk div{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ma .pk label{position:relative;display:flex;align-items:center;min-height:52px;padding:6px 10px;border:1px solid #B9C7BF;border-radius:8px;background:#fff;font-size:.92rem;line-height:1.25;cursor:pointer}.ma .pk small{display:block;font-weight:400;color:var(--muted);font-size:.84rem}
.ma .pk input{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;opacity:0;cursor:pointer}.ma .pk label:has(:checked){background:#0F3D2E;border-color:#0F3D2E;color:#fff}.ma .pk label:has(:checked) small{color:#DCE8E1}.ma .pk label:has(:disabled){background:transparent;color:var(--muted);cursor:default}.ma .pk label:has(:focus-visible){outline:3px solid #1F5F8B;outline-offset:2px}.ma .pk-f .ma-err{min-height:0}.ma .pk-f .ma-err:not(:empty){padding-bottom:10px}.ma .pk-f{position:sticky;bottom:0;margin:0 -18px -18px;padding:12px 18px calc(14px + env(safe-area-inset-bottom,0px));background:var(--ground);border-top:1px solid var(--hair)}
dialog.ma{border:0;border-radius:14px;padding:0;width:min(460px,100vw - 20px);max-height:92dvh;color:var(--ink);background:var(--ground)}dialog.ma::backdrop{background:rgba(10,20,15,.55)}.ma form{padding:18px;display:grid;gap:13px}.ma h2{margin:0}.ma label{display:grid;gap:5px;font-weight:500;font-size:.9rem}.ma input,.ma form select{font:400 1rem var(--sans);border:1px solid #B9C7BF;border-radius:8px;padding:0 11px;min-height:46px;background:#fff;color:var(--ink);width:100%;min-width:0}.ma-pic{display:grid;place-items:center;gap:4px;width:100%;min-height:132px;border:2px dashed #B9C7BF;border-radius:12px;background:#fff;color:var(--ink);font:600 1.05rem/1.3 var(--sans);cursor:pointer;padding:0;overflow:hidden}.ma-pic small{font-weight:400;font-size:.86rem;color:var(--muted)}.ma-pic img{display:block;width:100%;max-height:38dvh;object-fit:contain;background:#0C1A14}.ma-pic.has{border:0}
.ma-th{flex:none!important;width:72px;height:72px;border:0;border-radius:10px;padding:0;overflow:hidden;background:#E8EDEA;color:var(--green);font:500 .8rem/1.2 var(--sans);cursor:pointer}.ma-th img{width:100%;height:100%;object-fit:cover;display:block}
dialog.ma-big{border:0;padding:0;background:none;max-width:96vw;max-height:94dvh}dialog.ma-big img{display:block;max-width:96vw;max-height:84dvh;border-radius:10px}dialog.ma-big::backdrop{background:rgba(6,14,10,.85)}dialog.ma-big .row{display:flex;gap:10px;justify-content:center;padding-top:12px}dialog.ma-big button{min-height:46px;padding:0 20px;border:0;border-radius:8px;background:#fff;font:600 1rem var(--sans);cursor:pointer}
.ma .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.ma .row{display:flex;gap:12px}.ma .cta{border:0;cursor:pointer;font-size:1rem;padding:14px 20px;margin:0}.ma .cta.ghost{border:1px solid #CAD6CF}.ma-err{color:#9A2D1F;margin:0;min-height:1.3em}.hint{color:var(--muted);font-size:.86rem;margin:0}
.lb{margin:0 0 30px}.lb>p{margin:4px 0 12px;max-width:62ch}.lb table{width:100%;border-collapse:collapse;background:var(--paper);border-top:4px solid #DB7B32}.lb th,.lb td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--hair);vertical-align:top}.lb thead th{font-size:.84rem;font-weight:600;color:var(--muted);vertical-align:bottom}.lb .rk{width:1%;padding-right:0;color:var(--muted);font-variant-numeric:tabular-nums}.lb tbody th{font-weight:600;overflow-wrap:anywhere}.lb td:nth-child(n+3){width:32%}.lb td b{font-variant-numeric:tabular-nums}.lb small{display:block;color:var(--muted);font-weight:400;font-size:.84rem}
.lb-p{background:none;border:0;padding:12px 0;margin:-12px 0;font:inherit;color:#0F6B4F;text-decoration:underline;text-underline-offset:3px;cursor:pointer}.lb-bar{display:block;height:8px;background:#E8EDEA;margin:6px 0 4px}.lb-bar i{display:block;height:100%;background:#1D5C63}.lb td:last-child .lb-bar i{background:#DB7B32}.lb tr.you{background:#FBF3E4}.lb-on{display:flex;gap:12px;align-items:flex-start;padding:14px 0 0;cursor:pointer}.lb-on input{width:22px;height:22px;margin:1px 0 0;flex:none;accent-color:#1D5C63}.lb-on small{margin-top:2px}
[hidden]{display:none!important}:is(.ma,.ma-me,.ma-sp,.ma-log,.lb,.hl) :focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}
@media(max-width:640px){.lb th,.lb td{padding:12px 8px}.lb .rk{padding-right:0}.ma-lv{grid-template-columns:1fr;gap:12px}.ma-lv li{display:grid;grid-template-columns:86px 1fr;gap:0 14px;text-align:left;align-items:center}.ma-lv svg{grid-row:1/6;margin:0}}`;

export function masterPage({ base }) {
  const title = "Tennessee Master Angler: levels, lengths and a tracker | Tennessee Valley Angler";
  const description = "The five Tennessee Master Angler levels, the minimum length for all 27 species, and a free tracker that saves your fish and shows how close the next patch is.";
  const body = `<h1>Tennessee Master Angler</h1>
<p class="ma-lede">Catch fish over a set length and the state sends you a patch. There are 27 species and five levels. Log your fish here to see where you stand.</p>
<p class="ma-tarp"><a href="${TARP.page}" rel="noopener">Tennessee Angler Recognition Program (TARP) on the state's website</a></p>
<section class="ma-me" id="ma-me" aria-live="polite"><h2>Keep your list</h2><p>Sign in with Google and your fish are saved on every device you use.</p><noscript><p>Signing in needs JavaScript.</p></noscript>
<div class="ma-sign" id="ma-sign" hidden><div id="ma-g"></div><button type="button" class="ma-link" data-guest>Use just a name on this device</button></div></section>
<section class="hl" id="hit-list"><h2>Your hit list</h2><p>Pick the fish you're going after next.</p><button type="button" class="cta" data-hits>Pick your fish</button></section>
<h2>The five patches</h2>
<ul class="ma-lv">${LEVELS.map((l) => `<li data-level="${l.n}">${patch(l)}<b>Master Angler ${l.r}</b><span>${l.rule}</span><span>${l.gets}</span><span class="st" hidden></span></li>`).join("")}</ul>
<section class="lb" id="lb"><h2>Leaderboard</h2>
<p>Each patch is worth 20%, with credit for part of the next one. Fish caught is how many of the 27 species an angler has logged. Anglers log their own fish, so this isn't TWRA's official standing. Everyone who logs a fish is listed by first name, and you can take yourself off once you sign in.</p>
<div id="lb-rows" aria-live="polite"><noscript><p>The leaderboard needs JavaScript.</p></noscript></div><div id="lb-me"></div></section>
<section id="ma-mine" hidden><h2>Your fish</h2><ul class="ma-log" id="ma-log"></ul></section>
<h2>What counts as a trophy</h2>
${GROUPS.map(([g, list]) => `<h3>${esc(g)}</h3><ul class="ma-sp">${list.map(([k, n, min]) => `<li data-sp="${k}"><span class="n">${esc(n)}<small hidden></small></span><span class="in">${min} in.</span><button type="button" data-log="${k}" aria-label="Log a ${esc(n.toLowerCase())}">Log one</button></li>`).join("")}</ul>`).join("")}
<h2>How to get it certified</h2>
<ul class="plain"><li>Catch it legally in Tennessee, on a rod and reel or a cane pole.</li>
<li>Lay it flat on or beside a ruler and take a photo, or have a witness sign the form. Close the mouth, squeeze the tail together, and measure to the nearest quarter inch.</li>
<li>Mail one <a href="${TARP.form}" rel="noopener">application</a> per fish within ${TARP.days} days. Each costs ${TARP.fee}. The patches are free.</li>
<li>Anglers 13 and older need a license, and put its number on the form.</li></ul>
<p class="muted">Lengths and rules are from <a href="${TARP.page}" rel="noopener">TWRA's program page</a> and its <a href="${TARP.rules}" rel="noopener">regulations guide</a>, checked Dec. 27, 2026. TWRA's application brochure still lists 34 inches for blue and flathead catfish; both of those pages say 36, so this one does too.</p>`;
  const data = { "@context": "https://schema.org", "@type": "WebPage", name: "Tennessee Master Angler", description, url: base + "/tennessee-master-angler", isBasedOn: TARP.page };
  return layout({ base, path: "/tennessee-master-angler", title, description, ld: data, body, head: `<style>${CSS}</style>`, foot: `<script src="/photo.js" defer></script><script src="/master.js" defer></script>`,
    note: "Tennessee Valley Angler isn't part of TWRA. This tracker is your own record, and the leaderboard is ours, not the state's. Only TWRA can certify a fish or award a level. We drew the patches on this page ourselves." });
}
