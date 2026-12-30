// The About page (/about): who runs the site, in Edward's words, taken from his first Times Free Press column.
// It also says plainly what he does for a living and that he guides, because the site lists guides.
import { layout, esc } from "./pages.js";
import { BRAND, CONTACT, orgLd, siteLd } from "./brand.js";
import { NEWS } from "./news.js";

const GUIDING = "/guides/edward-hill-guided-trips";
const PRESS = "https://www.blueridgeoutdoors.com/fly-fishing/fridays-on-the-fly-how-two-friends-are-changing-fishing/";
const day = (d) => new Date(d + "T18:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
const a = (url, text) => `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>`;

export function aboutPage({ base }) {
  const url = base + "/about", me = url + "#edward-hill";
  const title = `About Edward Hill, who runs the site | ${BRAND}`;
  const description = "Edward Hill runs Tennessee Valley Angler. He writes about East Tennessee fishing for the Chattanooga Times Free Press and guides on the Caney Fork.";
  const body = `<h1>About</h1>
<p class="lede">I'm Edward Hill, and I run ${BRAND}. I'm a fly fisher and trout lover, and I write a column on East Tennessee freshwater fishing for the Chattanooga Times Free Press.</p>
<p>I grew up in central Virginia reading my dad's Eastern Fly Fishing and Gray's Sporting Journals. I wanted to be Daniel Boone or Davy Crockett, and I still have my coonskin cap. John Gierach and Thomas McGuane are legends in my eyes.</p>
<p>In college I worked at a fly shop in Boulder. Later I founded Fisher Guiding, a website for booking fly-fishing guides, and got to work with hundreds of guides and charters. Blue Ridge Outdoors ${a(PRESS, "wrote about it in 2018")}. Our motto was "accessible angling," and I still go by it.</p>
<p>My wife is from Chattanooga, and I've lived south of Nashville the past six years. I fish East Tennessee and the rest of the state: cold water, tailwaters and freestone creeks.</p>
<p>I built a drift boat that badly needs epoxy work. I have a plastic bin of broken rod tips waiting to be sent in for repair. I'm a bad fly tyer and can only confidently tie a squirmy wormy. But I love it all.</p>
<h2>My column</h2>
<ul class="plain">${NEWS.columns.map(([t, u, d]) => `<li>${a(u, t)} <span class="muted">${esc(day(d))}</span></li>`).join("")}</ul>
<h2>My other work in fishing</h2>
<p>This site lists guides and shops, so you should know where I work. Fisher Guiding was acquired by Boatsetter, a boat-rental company, in 2021. I work there now with fishing charters, fly guides and boat owners around the U.S. I also guide on the Caney Fork, and <a href="${GUIDING}">my trips</a> are listed here with the other guides.</p>
<h2>Where the information comes from</h2>
<p><a href="/stocking">Stocking dates</a> come from the state wildlife agencies in Tennessee, North Carolina and Georgia. The <a href="/picker">Fly Picker</a> uses hatch charts and dated reports from shops, guides and blogs. Contact details for <a href="/shops">shops and guides</a> come from their own pages and public directories.</p>
<h2>Write to me</h2>
<p>If something here is wrong, or you want to talk fishing, email <a href="mailto:${CONTACT}">${CONTACT}</a>. Tight lines!</p>`;
  const org = { ...orgLd(base), email: CONTACT, founder: { "@id": me } };
  const person = { "@type": "Person", "@id": me, name: "Edward Hill", url, jobTitle: "Fishing columnist and fly fishing guide", email: CONTACT,
    description: "Runs Tennessee Valley Angler, writes about East Tennessee freshwater fishing for the Chattanooga Times Free Press and guides on the Caney Fork.",
    worksFor: [{ "@id": base + "/#org" }, { "@type": "Organization", name: "Boatsetter" }],
    knowsAbout: ["Fly fishing", "Trout fishing", "Fishing in Tennessee"], subjectOf: NEWS.columns.map(([headline, u, d]) => ({ "@type": "NewsArticle", headline, url: u, datePublished: d, author: { "@id": me } })) };
  return layout({ base, path: "/about", title, description, body, note: "", ld: { "@context": "https://schema.org", "@graph": [org, siteLd(base), person,
    { "@type": "AboutPage", "@id": url + "#page", url, name: title, description, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, about: { "@id": base + "/#org" }, mainEntity: { "@id": me } }] } });
}
