// The words, title and structured data of the three tools that are pages of their own (/stocking, /picker, /trout).
// scripts/build.mjs puts them into a copy of the app. The text here shows until the app has drawn, and is what a reader
// without JavaScript gets; anything with a date in it belongs on the server-rendered pages these link to.
import { createRequire } from "node:module";
import { BRAND, orgLd, siteLd } from "../lib/brand.js";
import { STOCKING_STATES } from "../lib/stocking-pages.js";
const FP = createRequire(import.meta.url)("../data/flypicker.json");

export function toolPages({ E, SITE, species }) {
  const wrap = (h1, body) => `<section id="seo-static" class="home"><section class="hero"><h2>${E(h1)}</h2>${body}</section></section>`;
  const list = (rows) => `<ul>${rows.map((r) => `<li>${r}</li>`).join("")}</ul>`;
  const rivers = Object.entries(FP.rivers).filter(([, r]) => !/, ME$/.test(r.place)).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const counted = species.filter((r) => !r[8]);
  const pages = [
    { path: "/stocking", name: "Trout stocking map", title: `Trout stocking map for Tennessee, North Carolina and Georgia | ${BRAND}`,
      desc: "Stocked trout waters in Tennessee, North Carolina and Georgia on one map. Tap a water for its stocking dates, or see how often it is stocked.",
      body: `<p>Stocked trout waters in Tennessee, North Carolina and Georgia on one map. Tap a water for its dates.</p><p>The same information as plain lists:</p>${list(STOCKING_STATES.map((s) => `<a href="/stocking/${s.slug}">${E(s.name)} trout stocking</a>: ${E(s.text)}`))}` },
    { path: "/picker", name: "Fly Picker", title: `Fly Picker: what flies to use by river and date | ${BRAND}`,
      desc: "Pick a trout river and a date and see which flies to tie on, ranked from hatch charts and local reports for Tennessee, North Carolina and Georgia water.",
      body: `<p>Pick your river and date. The Fly Picker ranks flies using hatch charts and local reports, and links where each one came from.</p><p>Flies and hatches by month for each river:</p>${list(rivers.map(([k, r]) => `<a href="/rivers/${k.replace(/_/g, "-")}">${E(r.name)}</a>`))}` },
    { path: "/trout", name: "Trout map", title: `Trout species map and life list | ${BRAND}`,
      desc: `A map of ${counted.length} native trout, char, taimen and lenok around the world. Track every species of trout you've caught.`,
      body: `<p>Track every species of trout you've caught. Type the fish and the places, such as cutthroat on the Lamar River, and it works out which trout they most likely were. The map shows where ${counted.length} kinds of trout, char, taimen and lenok are native.</p>${list(species.map((r) => `${E(r[1])} (<i>${E(r[2])}</i>): ${E(r[3])}`))}` },
  ];
  return pages.map((p) => ({ path: p.path, title: p.title, desc: p.desc, html: wrap(p.name, p.body),
    ld: { "@context": "https://schema.org", "@graph": [orgLd(SITE), siteLd(SITE),
      { "@type": "WebPage", "@id": SITE + p.path, url: SITE + p.path, name: p.title, description: p.desc, inLanguage: "en-US", isPartOf: { "@id": SITE + "/#site" }, mainEntity: { "@id": SITE + p.path + "#app" } },
      { "@type": "WebApplication", "@id": SITE + p.path + "#app", name: `${BRAND} ${p.name}`, url: SITE + p.path, description: p.desc, applicationCategory: "SportsApplication", operatingSystem: "Any (web browser)", isAccessibleForFree: true, publisher: { "@id": SITE + "/#org" } }] } }));
}
