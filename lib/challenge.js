// The Three-State Trout Challenge: catch a trout in Tennessee, North Carolina and Georgia in one calendar year and pin a
// photo of each on the Fly Board. There is nothing to join. A photo counts when it is up on the board and has a trout, one of
// the three states and a day in the year (`counts`), so everything here is read from board_pins and nothing is stored twice.
// Someone finishes when the last of their three states went up, and the first to finish gets the gold badge.
// The year, the page's address and the first finisher's prize are CHALLENGE in lib/brand.js; the drawing is lib/challenge-badge.js.
import { q } from "./db.js";
import { HttpError, str } from "./http.js";
import { validDay, ymd, oneLine } from "./shops.js";
import { limit } from "./auth.js";
import { esc, layout, crumbs, dateLong } from "./pages.js";
import { boardName } from "./master.js";
import { today } from "./flyers.js";
import { HAS_LINK, STATES, stateIn, PIN_CSS, pinLists, pinPath, fishText } from "./board.js";
import { badgeSvg } from "./challenge-badge.js";
import { CHALLENGE, LANDING_UPDATED, orgLd, siteLd } from "./brand.js";

const { year, path, name: NAME, prize } = CHALLENGE, FROM = `${year}-01-01`, TO = `${year}-12-31`, KEYS = Object.keys(STATES);
export const phase = (day = today()) => (day < FROM ? "soon" : day > TO ? "over" : "on");
// "Speckled trout" is a brook trout in the mountains and a saltwater fish on the coast, so that name counts only with a river we know.
export function isTrout(fish, riverKey = "") {
  const s = String(fish || "").toLowerCase();
  if (/\b(sea ?trout|speck\w*|spotted|weakfish)\b/.test(s)) return !!riverKey && /speck/.test(s);
  return /\b(trout|brookies?|brown(ie)?s?|rainbows?|cutt(hroat|bow)s?)\b/.test(s);
}
export const counts = (p) => p.date >= FROM && p.date <= TO && !!stateIn(p.state) && isTrout(p.fish, p.riverKey);

// The challenge in plain facts, for the page's data, the MCP tool (lib/mcp.js) and the feed (lib/opendata.js).
export const FACTS = { name: `${NAME} ${year}`, starts: FROM, ends: TO, states: Object.values(STATES), page: path,
  how: `Catch a trout in Tennessee, North Carolina and Georgia between January 1 and December 31, ${year}, and pin a photo of each on the Fly Board. Free, with nothing to sign up for.`,
  rules: ["Any trout counts: rainbow, brown, brook, wild or stocked, any size.", "Each photo needs the fish, the state and the day it was caught.", "First to finish goes by when the third photo went up on the board.", "A fishing license is needed for each state."] };

/* ---------- who has what ---------- */
const COLS = "id, author_id, author_name, fish, inches, river, river_key, state, caught_on, status, at, filled_at";
const out = (r) => ({ id: r.id, who: r.author_id, name: r.author_name, fish: r.fish, inches: r.inches, river: r.river, riverKey: r.river_key, state: r.state, date: r.caught_on, status: r.status, at: Math.max(r.at, r.filled_at) });
// Everyone with a state, finishers first in the order they finished. `id` is the photo that finished it, and the badge's address.
export async function standings() {
  const pins = (await q(`select ${COLS} from board_pins where kind = 'photo' and status = 'live' and state <> '' and caught_on between $1 and $2`, [FROM, TO])).map(out).filter(counts)
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  const by = new Map();
  for (const p of pins) {
    const a = by.get(p.who) || { who: p.who, name: "", have: {}, id: "", at: 0, no: 0 };
    if (p.name) a.name = p.name;   // the name on their newest photo; a photo can go up without one
    if (!a.have[p.state]) { a.have[p.state] = p; a.at = p.at; a.id = p.id; }
    by.set(p.who, a);
  }
  const all = [...by.values()].map((a) => ({ ...a, name: boardName(a.name), n: Object.keys(a.have).length }));
  const done = all.filter((a) => a.n === KEYS.length).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  done.forEach((a, i) => { a.no = i + 1; });
  return [...done, ...all.filter((a) => !a.no).sort((a, b) => b.n - a.n || a.at - b.at)];
}

/* ---------- the caller's own ---------- */
const small = (p) => ({ id: p.id, fish: fishText(p), river: p.river, date: p.date });
export async function progress(user) {
  const row = user ? (await standings()).find((r) => r.who === user.id) : null, have = row ? row.have : {};
  const own = user ? (await q(`select ${COLS} from board_pins where author_id = $1 and kind = 'photo' and (caught_on = '' or caught_on between $2 and $3) order by at desc limit 200`, [user.id, FROM, TO])).map(out) : [];
  const waiting = own.filter((p) => p.status === "held" && counts(p) && !have[p.state]).map((p) => p.state);
  // Photos put up this year that would count but for a line left blank. One with a wrong answer in it isn't asked about.
  const fill = own.filter((p) => !counts(p) && p.at >= Date.parse(FROM) && (!p.fish || isTrout(p.fish, p.riverKey)) && !(p.state && (have[p.state] || !stateIn(p.state))) && (p.state || !p.riverKey))
    .slice(0, 6).map((p) => ({ ...small(p), need: [!p.fish && "fish", !p.state && "state", !p.date && "date"].filter(Boolean) }));
  const done = row && row.no ? { no: row.no, id: row.id, on: dayOf(row.at) } : null;
  return { phase: phase(), name: row ? row.name : "", have: Object.fromEntries(Object.entries(have).map(([k, p]) => [k, small(p)])), waiting: [...new Set(waiting)], fill: row && row.no ? [] : fill, done,
    badge: badge(Object.keys(have), done && done.no === 1) };
}
// What a photo just did for its owner, for the page's event counts: null unless it is the one that added its state.
export async function added(user, id) {
  const row = (await standings()).find((r) => r.who === user.id), state = row && KEYS.find((k) => row.have[k] && row.have[k].id === id);
  return state ? { state, step: String(row.n), finish: row.no ? (row.no === 1 ? "first" : "later") : "" } : null;
}
// Only blanks can be filled: what a photo already says stays as it was pinned.
export async function fillIn(user, id, b) {
  await limit(`board-fill:${user.id}`, 40, 24 * 3600e3, "That's a lot of changes for one day. Come back tomorrow.");
  const [r] = await q(`select ${COLS} from board_pins where id = $1 and author_id = $2 and kind = 'photo'`, [id, user.id]);
  if (!r) throw new HttpError(404, "That photo isn't on the board anymore.");
  const p = out(r), state = p.state || stateIn(b.state), date = p.date || str(b.date, 10), fish = p.fish || oneLine(b.fish, 40);
  if (HAS_LINK.test(fish)) throw new HttpError(400, "Leave links off the photo.");
  if (!fish) throw new HttpError(400, "Pick the trout.");
  if (!state) throw new HttpError(400, "Pick the state you caught it in.");
  if (!validDay(date) || date > ymd(Date.now() + 86400e3)) throw new HttpError(400, "Pick the day you caught it.");
  if (!counts({ ...p, state, date, fish })) throw new HttpError(400, `It has to be a trout caught in ${year}.`);
  await q("update board_pins set state = $2, caught_on = $3, fish = $4, filled_at = $5 where id = $1", [id, state, date, fish, Date.now()]);
  return { ...(await progress(user)), added: await added(user, id) };
}
const dayOf = (at) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" }).format(at);

/* ---------- the pages ---------- */
const badge = (have, first) => badgeSvg({ have, first: !!first, year, size: 400, label: have.length === KEYS.length ? `The ${NAME} badge${first ? ", first to finish" : ""}` : `The ${NAME} badge, ${have.length} of 3 states filled in` });
const CSS = `${PIN_CSS}
[hidden]{display:none!important}.tc-top{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:26px 34px;align-items:center;margin:18px 0 30px}.tc-badge svg{display:block;width:100%;height:auto}
.tc-st{list-style:none;margin:0;padding:0;border-top:1px solid var(--hair)}.tc-st li{display:flex;align-items:center;gap:14px;min-height:76px;border-bottom:1px solid var(--hair);padding:8px 0}.tc-st b{display:block;font-weight:600;font-size:1.08rem}.tc-st span{flex:1;min-width:0;overflow-wrap:anywhere}.tc-st small{display:block;font-size:.9rem;line-height:1.4;color:var(--muted)}.tc-st img{width:58px;height:58px;object-fit:cover;flex:none;background:#E3E8E1}
.tc-st .cta,.tc-share .cta,.tc-fill .cta{border:0;cursor:pointer;margin:0;font-size:1rem;min-height:46px;padding:0 18px;flex:none}
.tc-msg{margin:12px 0 0}.tc-share{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 0}.tc-share .cta.ghost{border:1px solid #CAD6CF;display:inline-flex;align-items:center}.tc-link{background:none;border:0;padding:8px 0;font:inherit;color:var(--green);text-decoration:underline;cursor:pointer}
.tc-first{background:#0F3D2E;color:#fff;border-radius:12px;padding:20px 22px;margin:0 0 30px}.tc-first h2{margin:0 0 4px;color:#EBC07A}.tc-first p{margin:4px 0;max-width:60ch}.tc-first a{color:#fff}.tc-first .nm{font:400 2.3rem/1.15 "Anton TV",Impact,sans-serif;text-transform:uppercase;letter-spacing:.03em;overflow-wrap:anywhere}
.tc-t{width:100%;border-collapse:collapse;background:var(--paper);border-top:4px solid #DB7B32}.tc-t th,.tc-t td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--hair)}.tc-t thead th{font-size:.84rem;font-weight:600;color:var(--muted)}.tc-t tbody th{font-weight:600;overflow-wrap:anywhere}.tc-t small{display:block;font-weight:400;font-size:.86rem;color:var(--muted)}.tc-t .rk{width:1%;padding-right:0;color:var(--muted)}
.pip{display:inline-grid;place-items:center;width:42px;height:32px;margin-right:6px;font:600 .88rem/1 var(--sans);border:1px solid #C3CFC6;color:var(--muted);text-decoration:none}.pip.TN{background:#EBC07A;border-color:#EBC07A;color:#0A2A20}.pip.NC{background:#DB7B32;border-color:#DB7B32;color:#0A2A20}.pip.GA{background:#A8321F;border-color:#A8321F;color:#fff}
.tc-fill{border:1px solid var(--hair);background:var(--paper);border-radius:12px;padding:16px 18px;margin:0 0 30px}.tc-fill h2{margin:0 0 4px}.tc-fill form{display:flex;flex-wrap:wrap;gap:12px;align-items:end;border-top:1px solid var(--hair);padding:14px 0 4px;margin-top:12px}.tc-fill img{width:64px;height:64px;object-fit:cover}.tc-fill label{display:grid;gap:4px;font-weight:500;font-size:.9rem}.tc-fill select,.tc-fill input{font:400 1rem var(--sans);border:1px solid #B9C7BF;border-radius:8px;min-height:46px;padding:0 10px;background:#fff;color:var(--ink)}.tc-err{color:#9A2D1F;margin:0;flex-basis:100%}.tc-err:empty{display:none}
.tc-three{list-style:none;margin:18px 0 26px;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.tc-three a{display:block;color:var(--ink);text-decoration:none;font-size:.94rem;line-height:1.4;overflow-wrap:anywhere}.tc-three img{display:block;width:100%;aspect-ratio:1;object-fit:cover;margin-bottom:8px;background:#E3E8E1}.tc-three b{display:block;font-weight:600}.tc-three a:hover b{text-decoration:underline}
.tc-big{max-width:360px;margin:20px auto 8px}.tc-big svg{display:block;width:100%;height:auto}.tc-mid{text-align:center}.tc-mid .tc-share{justify-content:center}
.tc-top :focus-visible,.tc-fill :focus-visible,.tc-share :focus-visible,.pip:focus-visible,.tc-three :focus-visible{outline:3px solid #1F5F8B;outline-offset:2px}
@media(max-width:640px){main{padding:0 18px}.tc-top{grid-template-columns:1fr}.tc-badge{max-width:250px;margin:0 auto}.tc-t th,.tc-t td{padding:12px 8px}.tc-t .rk{padding-right:0}.pip{width:36px;margin-right:3px}.tc-three{gap:9px}}`;
const SCRIPT = `<script src="/board.js" defer></script><script src="/challenge.js" defer></script>`;
const NOTE = `The ${NAME} is run by Tennessee Valley Angler, not by any state agency. Photos are pinned by the anglers themselves.`;
const LICENSE = { TN: ["Tennessee", "https://www.tn.gov/twra/license-sales.html"], NC: ["North Carolina", "https://www.eregulations.com/northcarolina/fishing/fishing-licenses"], GA: ["Georgia", "https://georgiawildlife.com/licenses-permits-passes/choose"] };
const catchLine = (p) => [fishText(p), p.river].filter(Boolean).join(", ");
const pip = (r, k) => (r.have[k] ? `<a class="pip ${k}" href="${pinPath(r.have[k])}" aria-label="${esc(r.name)}'s ${STATES[k]} trout">${k}</a>` : `<span class="pip" aria-label="${STATES[k]}: not yet">${k}</span>`);

export function challengePage({ base, rows, flies, now = phase() }) {
  const title = `${NAME} ${year}: a trout in TN, NC and GA | Tennessee Valley Angler`;
  const description = `Catch a trout in Tennessee, North Carolina and Georgia in ${year}, pin a photo of each on the Fly Board, and get a badge to share. Free to enter.`;
  const first = rows.find((r) => r.no === 1), won = prize ? " " + esc(prize) : "";
  const body = `<h1>${NAME} ${year}</h1>
<p class="lede">Catch a trout in Tennessee, North Carolina and Georgia in ${year}. Pin a photo of each one on the Fly Board and you get this badge to share.</p>
<div class="tc-top"><div class="tc-badge" id="tc-badge">${badge(now === "on" ? [] : KEYS, false)}</div>
<div id="tc-me" aria-live="polite"><ul class="tc-st">${KEYS.map((k) => `<li data-st="${k}"><span><b>${STATES[k]}</b></span>${now === "on" ? `<button type="button" class="cta" data-pin-open="${k}" aria-label="Pin your ${STATES[k]} trout">Pin a photo</button>` : ""}</li>`).join("")}</ul>
${now === "soon" ? `<p class="tc-msg"><b>Starts January 1.</b> Fish caught from that day on count.</p>` : now === "over" ? `<p class="tc-msg">The ${year} challenge is over.</p>` : `<p class="tc-msg muted" id="tc-sign">Been here before? <button type="button" class="tc-link" data-sign>Sign in</button> to see your states.</p>`}</div></div>
<div id="tc-fill"></div>
<section class="tc-first"><h2>First to finish</h2>${first ? `<p class="nm">${esc(first.name)}</p><p>Finished ${dayOf(first.at)}. <a href="${path}/${esc(first.id)}">See the badge and all three fish</a></p>`
    : `<p>${now === "over" ? "Nobody finished." : `Nobody has finished yet. We'll put the first person's name here, and they get the gold badge.${won}`}</p>`}</section>
${rows.length ? `<h2>Everyone so far</h2>
<table class="tc-t"><thead><tr><td class="rk"></td><th scope="col">Angler</th><th scope="col">States</th></tr></thead><tbody>${rows.slice(0, 100).map((r) => `<tr><td class="rk">${r.no || ""}</td><th scope="row">${r.no ? `<a href="${path}/${esc(r.id)}">${esc(r.name)}</a><small>Finished ${dayOf(r.at)}</small>` : esc(r.name)}</th><td>${KEYS.map((k) => pip(r, k)).join("")}</td></tr>`).join("")}</tbody></table>` : ""}
<h2>Rules</h2>
<ul class="plain"><li>Any trout counts: rainbow, brown, brook, wild or stocked, any size.</li>
<li>Catch all three between January 1 and December 31, ${year}.</li>
<li>Each photo needs the fish, the state and the day you caught it.</li>
<li>First to finish goes by when the third photo went up on the board, so pin them as you catch them. Leave all three up.</li>
<li>Your first name and your states show on this page once a photo counts.</li>
<li>You need a license for each state: ${KEYS.map((k) => `<a href="${LICENSE[k][1]}" rel="noopener">${LICENSE[k][0]}</a>`).join(", ")}.</li></ul>
<p>Need a place to go? Look at the <a href="/stocking">stocking dates</a> or <a href="/fishing">fishing by area</a>.</p>
${pinLists(flies)}`;
  const url = base + path, data = { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base),
    { "@type": "WebPage", "@id": url, url, name: title, description, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, dateModified: LANDING_UPDATED, mainEntity: { "@id": url + "#challenge" }, breadcrumb: crumbs(base, ["The Fly Board", "/fly-board"], [NAME, path]) },
    { "@type": "Event", "@id": url + "#challenge", name: FACTS.name, description: FACTS.how, url, startDate: FROM, endDate: TO, eventStatus: "https://schema.org/EventScheduled", isAccessibleForFree: true, image: `${base}/challenge/share-${year}.png`,
      location: FACTS.states.map((name) => ({ "@type": "State", name, address: { "@type": "PostalAddress", addressRegion: name, addressCountry: "US" } })), organizer: { "@id": base + "/#org" } }] };
  return layout({ base, path, title, description, image: `${base}/challenge/share-${year}.png`, ld: data, body, head: `<style>${CSS}</style>`, foot: SCRIPT, note: NOTE });
}

export function badgePage({ base, row }) {
  const first = row.no === 1, title = `${row.name} caught trout in TN, NC and GA in ${year} | Tennessee Valley Angler`;
  const description = `${row.name} ${first ? "was the first to finish" : "finished"} the ${NAME} on ${dayOf(row.at)}: a trout in Tennessee, North Carolina and Georgia in one year.`;
  const body = `<p class="muted"><a href="${path}">${NAME} ${year}</a></p>
<div class="tc-mid"><div class="tc-big">${badge(KEYS, first)}</div>
<h1>${esc(row.name)} caught trout in all three states</h1><p class="muted">${first ? "First to finish" : "Finished"}, ${dayOf(row.at)}</p><div id="tc-own" data-id="${esc(row.id)}"></div></div>
<ul class="tc-three">${KEYS.map((k) => { const p = row.have[k]; return `<li><a href="${pinPath(p)}"><img src="/fly-board/photo/${esc(p.id)}.jpg" alt=""><b>${STATES[k]}</b>${esc(catchLine(p))}<br><span class="muted">${esc(dateLong(p.date))}</span></a></li>`; }).join("")}</ul>
<p class="tc-mid"><a class="cta" href="${path}">See the challenge</a></p>`;
  return layout({ base, path: `${path}/${row.id}`, title, description, image: `${base}/challenge/share-${year}${first ? "-first" : ""}.png`, body, head: `<style>${CSS}</style>`, foot: SCRIPT, note: NOTE, noindex: true });
}
