// The hunting season pages: /hunting lists every bird's season, and /hunting/<bird> has its dates, permits, licenses, rules
// and places. All of it is plain HTML and comes from data/hunting.json through lib/hunting.js. The look is lib/bird-look.js.
import { esc, dateLong, faqHtml, layout } from "./pages.js";
import { BRAND, CONTACT, orgLd, siteLd, faqLd } from "./brand.js";
import { HUNT, BIRDS, birdPath, source, spanText, status, applying, today, openSpans, monthDay, YEAR, ASK } from "./hunting.js";
import { birdBody, BIRD_HEAD, imgs } from "./bird-look.js";

const NOTE = `Seasons, limits and fees come from the Tennessee Wildlife Resources Agency, and ${BRAND} isn't affiliated with it. Check with TWRA before you hunt.`;
// data-ev sends hunt_link to Analytics with the bird and which link it was.
const out = (url, text, bird, what, cls = "") => `<a${cls ? ` class="${cls}"` : ""} href="${esc(url)}"${url.startsWith("http") ? ' rel="noopener"' : ""} data-ev="hunt_link" data-ev-label="${esc(`${bird}: ${what}`)}">${esc(text)}</a>`;
const src = (b, keys) => `<span class="src">${[].concat(keys).map((k) => { const [n, u] = source(k); return out(u, n, b.slug, "source"); }).join(", ")}</span>`;
const table = (head, rows, cls = "") => `<table class="bt${cls ? " " + cls : ""}"><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(([h, ...r]) => `<tr><th scope="row">${h}</th>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const list = (rows) => `<ul class="plain">${rows.map((r) => `<li>${r}</li>`).join("")}</ul>`;
const spans = (s) => s.spans.map((x) => esc(spanText(x))).join("<br>");
const checked = () => `<p class="src">Checked against TWRA on ${esc(dateLong(HUNT.checked))}. TWRA's phone is <a href="tel:+16157816500">${esc(HUNT.phone)}</a>.</p>`;
const crumbs = (base, ...trail) => ({ "@type": "BreadcrumbList", itemListElement: [[BRAND, "/"], ...trail].map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: base + p })) });
const picture = (base, b) => ({ "@type": "ImageObject", url: base + imgs(b).large, name: b.art.title, caption: b.art.alt, creditText: b.art.credit, creator: { "@type": "Person", name: "John James Audubon" }, copyrightNotice: "Public domain" });
const page = ({ base, path, title, description, trail, about, ld, ...rest }) => layout({ base, path, title, description, head: BIRD_HEAD, note: NOTE, ...rest,
  ld: { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base), { "@type": "WebPage", "@id": base + path, url: base + path, name: title, description, inLanguage: "en-US", datePublished: HUNT.posted, dateModified: HUNT.checked, isPartOf: { "@id": base + "/#site" }, publisher: { "@id": base + "/#org" }, breadcrumb: crumbs(base, ...trail), about }, ...ld] } });

// The season as a bar from September to March, with a line at today. The dates are in words beside it, so it's hidden from
// screen readers.
const DAYS = (Date.parse(YEAR[1]) - Date.parse(YEAR[0])) / 864e5, at = (d) => +((Date.parse(d) - Date.parse(YEAR[0])) / 864e5 / DAYS * 100).toFixed(2);
const track = (b) => `<span class="sb">${openSpans(b).map(([a, z]) => `<i style="left:${at(a)}%;width:${+(at(z) - at(a) + 100 / DAYS).toFixed(2)}%"></i>`).join("")}</span>`;
const MON = ["Sep", "Oct", "Nov", "Dec", "Jan", "Feb"];
function seasonBars(list, day, named) {
  const now = day >= YEAR[0] && day < YEAR[1] ? `<span class="st" style="left:${at(day)}%"><b>Today</b></span>` : "";
  return `<div class="sg${named ? " named" : ""}" aria-hidden="true">${named ? `<div class="sn">${list.map((b) => `<span>${esc(b.many)}</span>`).join("")}</div>` : ""}<div class="sp">${list.map(track).join("")}<span class="sm">${MON.map((m) => `<span>${m}</span>`).join("")}</span>${now}</div></div>`;
}
const shortSpans = (b) => { const l = openSpans(b).map((x) => (x[0].slice(0, 7) === x[1].slice(0, 7) ? `${monthDay(x[0])} to ${+x[1].slice(8)}` : `${monthDay(x[0])} to ${monthDay(x[1])}`)); return l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0]; };

// For a page about something else (the dove fields, the grouse map): the season in one line, with a link to the rest.
export const seasonLine = (b, day) => `<p class="now">${esc(`${b.name} season: ${status(b, day).text.toLowerCase().slice(0, 1)}${status(b, day).text.slice(1)}`)}</p>${seasonBars([b], day)}<p>${esc(shortSpans(b))}. <a href="${birdPath(b)}">Season dates, limits and licenses</a></p>`;

export function birdPage({ base, bird: b, now = Date.now() }) {
  const day = today(now), path = birdPath(b), p = imgs(b), main = b.seasons.filter((s) => !s.side), side = b.seasons.filter((s) => s.side);
  const rows = (l) => l.map((s) => [esc(s.name), spans(s), `${esc(s.bag)}<br>${src(b, s.src)}`]);
  const top = `<h1>${esc(b.h1)}</h1>
<p class="now">${esc(status(b, day).text)}</p>${seasonBars([b], day)}
<p>${esc(b.lede)}</p>${b.windows ? `<p>${esc(applying(b, day))}</p>` : ""}`;
  const rest = `<h2 id="dates">Season dates, ${esc(HUNT.season)}</h2>
${table(["Season", "Dates", "Limit"], rows(main), "wide")}
${side.length ? `<h3>Special days</h3>${table(["Season", "Dates", "Limit"], rows(side), "wide")}` : ""}
${b.fieldNote ? `<p>${esc(b.fieldNote)}</p>` : ""}
${(b.links || []).map(([u, t]) => `<p>${out(u, t, b.slug, u.slice(1))}</p>`).join("")}
${b.steps ? `<h2 id="permit">${esc(b.steps.title)}</h2><ol class="bs">${b.steps.list.map(([t, text, url, label]) => `<li><h3>${esc(t)}</h3><p>${esc(text)}</p>${url ? `<p>${out(url, label, b.slug, label)}</p>` : ""}</li>`).join("")}</ol>${src(b, b.steps.src)}` : ""}
${(b.extra || []).map((x) => `<h2>${esc(x.title)}</h2><p>${esc(x.text)}</p>${table(x.head, x.rows.map((r) => r.map(esc)))}${x.after ? `<p>${esc(x.after)}</p>` : ""}${src(b, x.src)}`).join("\n")}
<h2 id="licenses">Licenses you need</h2>
${table(["License", "Who needs it", "Price"], b.licenses.map((r) => r.map(esc)), "price")}
<p>${esc(b.licenseNote).replace(HUNT.phone, `<a class="nw" href="tel:+16157816500">${HUNT.phone}</a>`)}${b.licenseSrc ? " " + src(b, b.licenseSrc) : ""}</p>
<p>Children 12 and under don't need a license. Anyone born in 1969 or later needs a hunter education card. Seniors, juniors and disabled hunters have their own licenses. ${src(b, "fees")}</p>
<p>${out("https://gooutdoorstennessee.com", "Buy a license", b.slug, "Buy a license", "cta")}</p>
<h2 id="rules">Rules</h2>
${list(b.rules.map(([t, k]) => `${esc(t)} ${src(b, k)}`))}
${b.where.length ? `<h2 id="where">Where to go</h2>${list(b.where.map(([t, k]) => `${esc(t)} ${src(b, k)}`))}` : ""}
${faqHtml(b.faq.map((x) => x.map(esc)), "Common questions")}
<h2>More hunting seasons</h2>
${list([...BIRDS.filter((x) => x !== b).map((x) => `<a href="${birdPath(x)}">${esc(x.many)}</a>. ${esc(status(x, day).text)}`), `<a href="/hunting">All seasons in one table</a>`, `Seen any birds lately? <a href="/forum">Tell people on the forum</a>`])}
<figure class="plate"><img src="${p.print}" loading="lazy" width="1100" height="${b.art.ph}" alt="The whole print. ${esc(b.art.alt)}"><figcaption>${esc(b.art.title)}, ${esc(b.art.year)}. Plate ${b.art.plate} of The Birds of America, engraved by Robert Havell after John James Audubon. ${b.art.note ? esc(b.art.note) + " " : ""}${esc(b.art.credit)}</figcaption></figure>
${checked()}`;
  return page({ base, path, title: b.title, description: b.description, image: base + p.share, trail: [["Hunting seasons", "/hunting"], [b.name, path]], about: { "@type": "Thing", name: `${b.name} hunting in Tennessee` },
    ld: [{ ...picture(base, b), "@id": base + path + "#print" }, faqLd(b.faq)], body: birdBody(b, top, rest) });
}

export function huntingIndex({ base, now = Date.now() }) {
  const day = today(now), path = "/hunting", h1 = "Tennessee bird hunting seasons";
  const title = `Tennessee bird hunting seasons ${HUNT.season}: dates and limits`;
  const description = "Dove, duck, grouse and sandhill crane season dates in Tennessee on one page, with daily limits, licenses, permits and which seasons are open today.";
  const open = BIRDS.filter((b) => status(b, day).open).map((b) => b.many.toLowerCase() + (status(b, day).except ? ` (not in the ${status(b, day).except})` : ""));
  const names = open.length > 1 ? open.slice(0, -1).join(", ") + " and " + open[open.length - 1] : open[0];
  const rows = BIRDS.flatMap((b) => b.seasons.map((s) => [`<a href="${birdPath(b)}">${esc(b.many)}</a><br><span class="src">${esc(s.name)}</span>`, spans(s), esc(s.bag)]));
  const top = `<h1>${h1}</h1><p class="now">${names ? `Open today: ${esc(names)}.` : "None of these seasons is open today."}</p><p>Dates, limits and permits for each bird, taken from the Tennessee Wildlife Resources Agency (TWRA).</p>${seasonBars(BIRDS, day, true)}`;
  const rest = `<ul class="bg">${BIRDS.map((b) => `<li><a href="${birdPath(b)}"><img src="${imgs(b).card}" width="800" height="500" alt="${esc(b.art.alt)}"><b>${esc(b.many)}</b><span>${esc(status(b, day).text)}</span></a></li>`).join("")}</ul>
<h2 id="dates">Every season, ${esc(HUNT.season)}</h2>
${table(["Bird", "Dates", "Limit"], rows, "wide")}
<h2>Places to hunt</h2>
${list([`<a href="/dove-fields">Map of every public dove field in Tennessee</a>`, `<a href="/hunting/duck#permit">How to get a public duck blind</a>`, `<a href="/hunting/grouse#where">Public land for grouse</a>`])}
<h2 id="request">Hunt another state or another bird?</h2>
<p>These pages only cover Tennessee so far. Email <a href="${esc(ASK)}" data-ev="hunt_request" data-ev-label="hunting page">${CONTACT}</a> and say which state or bird you'd like to see next.</p>
<p>The season dates are also <a href="/data/hunting-seasons.json">a data file</a>.</p>
${checked()}`;
  return page({ base, path, title, description, image: base + "/birds/audubon-duck-share.jpg", trail: [["Hunting seasons", path]], about: { "@type": "Thing", name: "Bird hunting seasons in Tennessee" },
    ld: [{ "@type": "ItemList", itemListElement: BIRDS.map((b, i) => ({ "@type": "ListItem", position: i + 1, url: base + birdPath(b), name: b.h1 })) },
      { "@type": "Dataset", "@id": base + path + "#data", name: `Tennessee bird hunting seasons, ${HUNT.season}`, description: "Season dates, daily limits, licenses, permits and rules for dove, duck, grouse and sandhill crane hunting in Tennessee, each with its source.", url: base + path, isAccessibleForFree: true, dateModified: HUNT.checked, creator: { "@id": base + "/#org" }, spatialCoverage: { "@type": "State", name: "Tennessee" }, isBasedOn: source("summary")[1], distribution: [{ "@type": "DataDownload", encodingFormat: "application/json", contentUrl: base + "/data/hunting-seasons.json" }] }],
    body: birdBody(BIRDS.find((b) => b.slug === "duck"), top, rest) });
}
