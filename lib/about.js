// The About page (/about). WORDS are Edward's own sentences from the first Times Free Press column, word for word except one
// doubled period fixed at Edward's request. Edward asked for no edits: leave sentences out if need be, but don't reword, join or add any.
import { layout, esc } from "./pages.js";
import { BRAND, CONTACT, EDWARD, orgLd, siteLd } from "./brand.js";
import { NEWS } from "./news.js";

export const WORDS = [
  "I grew up in central Virginia reading my dad’s Eastern Fly Fishing and Gray’s Sporting Journals. Fishing was an avenue for exploration, and reading allowed me to travel. I wanted to be Daniel Boone or Davy Crockett. I still have my coonskin cap. I loved John Gierach and Thomas McGuane. These angler poets were and are legends in my eyes. They touched the spiritual, tied in the personal and shared usable information to make me a better angler. It’s a true honor to follow in their footsteps as a fishing correspondent and writer.",
  "While in college I worked at a fly shop in Boulder. Later, I founded a website, Fisher Guiding, to book fly-fishing guides. I got to meet and work with hundreds of guides and charters. I loved getting people out on the water to experience fishing. Our business motto was “accessible angling” and it’s still personally applicable.",
  "Fisher Guiding was acquired by Boatsetter, a boat-rental startup in 2021. I work there now, still connecting with fishing charters, fly guides and boat owners all over the U.S.",
  "My wife is from Chattanooga, and I’ve lived south of Nashville the past six years. I love fishing in East Tennessee and across the state. I love its cold water, tailwaters and freestone creeks. I’m a fly fisher and trout lover.",
  "I built a drift boat that badly needs epoxy work before cast-and-blast season. I have a plastic bin of broken rod tips still waiting to get sent in and repaired. I’m a bad fly tyer and can really only confidently tie a squirmy wormy. But I love it all.",
  "My goal is for this column to highlight the different lanes fishing holds for us while exploring East Tennessee freshwater fishing.",
  "Fishing works across the political aisle, across socioeconomic lines and is a central thread in the fabric of American history. Tennessee needs anglers, and I want this column to lower the barriers to entry to fishing in East Tennessee.",
  "I want to keep the column current. I want to provide useful information to help you be a better angler and find new places to fish in Tennessee. I'll write from a fly-fishing primary angle, with a focus on cold-water trout fishing, but not limited to that. I also want to cover topics that reach beyond just fishing, what Gierach and McGuane did so well. Fishing and technology, the hobbies within the hobby, fishing as a way to fight isolation. The craftsmanship it encourages, the importance of being bad at things, conservation, exploration and more.",
  "I joke with friends about the “tight lines\" sign-off that’s popular in the industry. I mean it here genuinely. Tight lines!",
];
// The column the words come from: the oldest one in data/news.json.
const FIRST = [...NEWS.columns].sort((a, b) => a[2].localeCompare(b[2]))[0];
const BIO = "Edward Hill writes about freshwater fishing in East Tennessee.";
const day = (d) => new Date(d + "T18:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

export function aboutPage({ base }) {
  const url = base + "/about", me = url + "#edward-hill", title = `About Edward Hill | ${BRAND}`;
  const body = `<h1>About Edward Hill</h1>
<h2>From Edward’s first column in the Chattanooga Times Free Press</h2>
<p class="muted"><a href="${esc(FIRST[1])}" rel="noopener">${esc(FIRST[0])}</a>, ${esc(day(FIRST[2]))}</p>
${WORDS.map((p) => `<p>${esc(p)}</p>`).join("\n")}
<p><a href="mailto:${CONTACT}">${CONTACT}</a></p>
<h2>Times Free Press columns</h2>
<ul class="plain">${NEWS.columns.map(([t, u, d]) => `<li><a href="${esc(u)}" rel="noopener">${esc(t)}</a> <span class="muted">${esc(day(d))}</span></li>`).join("")}</ul>`;
  const org = { ...orgLd(base), email: CONTACT, founder: { "@id": me } };
  const person = { "@type": "Person", "@id": me, name: "Edward Hill", url, sameAs: EDWARD, email: CONTACT, description: BIO, jobTitle: "Columnist", worksFor: { "@type": "Organization", name: "Boatsetter" },
    subjectOf: NEWS.columns.map(([headline, u, d]) => ({ "@type": "NewsArticle", headline, url: u, datePublished: d, author: { "@id": me } })) };
  return layout({ base, path: "/about", title, description: BIO, body, note: "", head: "<style>main p{margin:0 0 14px}main h1{margin-bottom:14px}main h1+h2{margin-top:0;margin-bottom:4px}</style>", ld: { "@context": "https://schema.org", "@graph": [org, siteLd(base), person,
    { "@type": "AboutPage", "@id": url + "#page", url, name: title, description: BIO, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, about: { "@id": base + "/#org" }, mainEntity: { "@id": me } }] } });
}
