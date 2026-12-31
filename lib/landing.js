// The three product pages search engines and AI tools should find Tennessee Valley Angler by: the AI fly fishing picker, the trip planner and
// fly shop discoverability. Server-rendered HTML with the facts in the text (nothing here needs JavaScript to read),
// a FAQ, and schema.org data.
// Pure functions; api/page.js serves them.
import { layout, esc } from "./pages.js";
import { LIVE_DAYS } from "./shops.js";
import { BRAND, LANDING_UPDATED, orgLd, siteLd, faqLd } from "./brand.js";

const faqHtml = (items) => `<h2>Questions</h2>\n${items.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${a}</p>`).join("\n")}`;
const plain = (html) => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// The first thing on each explainer page is a way into the tool itself: a big button, a line on who it is for, and links to related pages.
const launchHtml = (l) => l ? `<div class="launch"><a class="cta" href="${esc(l.href)}">${esc(l.label)} <span aria-hidden="true">&rarr;</span></a><p>${esc(l.note)}</p>${(l.alt || []).map(([h, t]) => `<a class="cta ghost" href="${esc(h)}">${esc(t)}</a>`).join(" ")}</div>` : "";
const page = ({ base, path, title, description, h1, body, faq, launch, extra = [] }) => {
  const url = base + path;
  const data = { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base),
    { "@type": "WebPage", "@id": url, url, name: title, description, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, dateModified: LANDING_UPDATED,
      breadcrumb: { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: BRAND, item: base + "/" }, { "@type": "ListItem", position: 2, name: h1, item: url }] } },
    ...extra, faqLd(faq.map(([q, a]) => [q, plain(a)]))] };
  return layout({ base, path, title, description, ld: data, body: `<h1>${esc(h1)}</h1>\n${launchHtml(launch)}\n${body}\n${faqHtml(faq)}` });
};
const app = (base, name, desc, path, features) => ({ "@type": "SoftwareApplication", "@id": base + path + "#app", name, description: desc, url: base + path, applicationCategory: "SportsApplication", operatingSystem: "Any (web browser)", featureList: features, publisher: { "@id": base + "/#org" } });

// ---------- AI fly fishing picker ----------


// ---------- Trip planner ----------

export function tripPlannerPage({ base }) {
  const faq = [
    ["What is the trip planner?", `Software that answers trip questions: where to fish, when, and what to expect. For a guided day, see the <a href="/guides">fly fishing guides</a> on ${BRAND}.`],
    ["What does it look at?", "What is hatching, the state's trout stocking schedule, dam generation schedules for the tailwaters it knows, the weather, a club's recent trip reports when you ask inside a club, and guides who list themselves near you. It may also search the web. The sources it used are listed under the answer."],
    ["Does it show where its facts came from?", "Yes. Answers list the sources they used. It names guides who signed up on Tennessee Valley Angler first and labels anyone else as not on Tennessee Valley Angler, and it is told never to guess a guide's prices."],
    ["Can it be wrong?", "Yes. Check flows, closures and regulations with the agency or the dam operator before you go. Tennessee stocking comes from the state's dated schedule. Georgia lists dates after each stocking and says how often each water is stocked. Dam generation covers Tennessee only."],
    ["Where do I use it?", `At <a href="/plan">/plan</a>: pick the state you fish in, add the nearest town if you like, and ask. It is open to everyone. Inside a <a href="/clubs">club</a> it also reads the club's own trip reports.`],
    ["Is there a limit?", "Yes. It is capped each day per device so it stays free for everyone; adding a name raises your allowance."],
  ];
  const body = `<p class="lede">Ask where and when to fish in plain words. The answer weighs what's hatching, the stocking schedule, dam generation, the weather and recent reports, and links where each fact came from.</p>
<h2>Questions it answers</h2>
<ul class="plain"><li>I have tomorrow off. Should I fish the Elk or the Caney Fork?</li><li>Where should I fish this Saturday?</li><li>What's eating on the South Holston this week?</li><li>Anything stocked within an hour in the next 10 days?</li><li>Is there a guide who floats the Watauga?</li></ul>
<h2>What goes into an answer</h2>
<ul class="plain">
<li><strong>Hatches and flies</strong> from the <a href="/picker">Fly Picker</a>.</li>
<li><strong>Stocking</strong> from the state schedules: dates for Tennessee and North Carolina, and how often each water is stocked for Georgia.</li>
<li><strong>Dam generation</strong> schedules for the tailwaters it knows, linked to the operator.</li>
<li><strong>Weather and water</strong> for the day you ask about.</li>
<li><strong>A club's reports</strong> from recent trips, when you ask from inside a club.</li>
<li><strong>Guides near you</strong> who listed themselves and take messages here.</li>
</ul>
<h2>Built on sources</h2>
<p>The planner is the language-model part of ${BRAND}. It is told to cite its sources, to name signed-up guides first and label everyone else, and never to guess a guide's prices. Confirm the plan with the agency, the dam operator or a local shop.</p>`;
  const description = "Ask where and when to fish. Answers weigh hatches, stocking, dam generation, weather and recent reports, and link the source of each fact.";
  return page({ base, path: "/trip-planner", title: `Trip planner: ask where and when to fish | ${BRAND}`, description, h1: "Trip planner", body, faq, launch: { href: "/plan", label: "Open the trip planner", note: "Free. Pick your state and ask.", alt: [["/picker", "Open the Fly Picker"]] },
    extra: [app(base, `${BRAND} trip planner`, description, "/trip-planner", ["Answers where and when to fish", "Weighs hatches, stocking, dam generation, weather and recent reports", "Links the source of each fact", "Names guides who list themselves"])] });
}

// ---------- river report tool ----------

export function riverReportToolPage({ base }) {
  const faq = [
    ["Who can post for a shop?", `The shop's owner. Find your shop on the <a href="/shops">shops page</a> and tap "Is this your shop?". Once we've approved you, sign in with the same Google account. You can invite staff.`],
    ["What does a fly shop have to do?", "Photograph the weekly whiteboard and upload the photo. Tennessee Valley Angler turns it into text, and the shop checks it and publishes."],
    ["Why turn the photo into words?", "Search engines and AI tools often can't read writing in a photo. The tool types out what the board says and adds a one-line description of the picture."],
    ["Can it read handwriting?", "It reads handwriting and print, and a clear, straight-on photo helps. It can still misread a number, which is why the shop checks every report before it goes live and can fix anything."],
    ["What if the board covers several rivers?", "One photo can make a report for each river on it, up to six. Each report holds only what the board says about that river."],
    ["Does it make anything up?", "It is told to copy numbers, names and sizes as written, to leave a field blank when the board doesn't say, and never to add a fly, hatch, flow or date. Words on the board are only ever treated as the report."],
    ["How long does a report stay current?", `A report is shown as current for ${LIVE_DAYS} days, then moves to the shop's archive with its date.`],
  ];
  const body = `<p class="lede">Many fly shops write a weekly river report on a whiteboard. Photograph it, and ${BRAND} writes a dated report for each river on the board.</p>
<h2>How it works</h2>
<ol class="plain">
<li><strong>Photograph the board.</strong> A whiteboard, a printed sheet, or a screenshot of the shop's email or post.</li>
<li><strong>${BRAND} transcribes it.</strong> For each river on the board: the date, flow, clarity, water temperature, hatches, the flies with sizes, and where and how to fish. It also writes a one-line description of the photo.</li>
<li><strong>The shop checks the text.</strong> Nothing goes live until the shop publishes. Fix a number, delete a line or leave a river out.</li>
<li><strong>It is published as text.</strong> On the shop's page, on each river's page, and in the Fly Picker's results for the river. The date and the shop's name go on every one.</li>
</ol>
<h2>What gets published</h2>
<p>The written report and the photo's description go on the page as plain text, so search engines and AI tools can read them. The photo is shown with its description as alt text. Phone numbers and email addresses are left out of the draft, and the shop can remove anything else before publishing. We don't scrape Instagram or other sites.</p>`;
  const description = "Photograph your weekly whiteboard and Tennessee Valley Angler writes a dated river report for each river on it. You check the text, then publish.";
  const feat = ["Transcribes a whiteboard or printed report photo into text", "One report per river on the board", "Describes the photo in words so it can be read", "Shop checks and publishes every report", "Published on the shop page, the river page and the Fly Picker"];
  return page({ base, path: "/river-report-tool", title: `River report tool for fly shops, from a whiteboard photo | ${BRAND}`, description, h1: "River report tool", body, faq, launch: { href: "/my-shop", label: "Open the River report tool", note: "For fly shops: claim your shop on the shops page first, then sign in and photograph your whiteboard.", alt: [["/shops", "Find your shop"], ["/for-shops", "Why it helps shops get found"]] },
    extra: [app(base, `${BRAND} River report tool`, description, "/river-report-tool", feat)] });
}

// ---------- club calendar ----------

export function clubsPage({ base }) {
  const faq = [
    ["What is a club on Tennessee Valley Angler?", "A shared trip calendar for a group of friends, a club or a crew in one city: someone posts a day and a water, people RSVP, and each trip has one thread. People add a name when they post, RSVP or comment."],
    ["Do I need a club to use Tennessee Valley Angler's tools?", `No. The <a href="/picker">Fly Picker</a>, the <a href="/plan">Trip planner</a>, the <a href="/stocking">stocking calendar</a> and the <a href="/trout">trout map</a> are open to everyone. A club adds the shared calendar, and the tools inside it start from your club's city.`],
    ["How do I start one?", "Pick your city, give it a name, and send the link to your crew by text. The organizer signs in with Google or a saved name and can remove members."],
    ["Is it only for fishing?", "No. A club can be fishing, hunting or both; hunting trips have season notes and harvest reports instead of flies."],
    ["What happens after a trip?", "Past trips keep their catch reports, the flies that worked and the conditions, so the next crew can see what happened on that water."],
    ["Who can see a club?", "Anyone with the link can read the calendar. To post, RSVP or comment they add a name. Only the organizer can change club settings."],
  ];
  const body = `<p class="lede">A shared trip calendar for your fishing or hunting crew. Post the day and the water, see who's in, and keep the plan, the catch reports and the flies that worked in one place.</p>
<h2>What a club gives you</h2>
<ul class="plain">
<li><strong>A calendar of trips</strong> with seats, a start time and a meeting place. People RSVP in, out or maybe.</li>
<li><strong>One thread per trip</strong> so the plan stays with the trip.</li>
<li><strong>Catch and harvest reports</strong> from past trips: what worked, how many, the conditions.</li>
<li><strong>The tools, tuned to your club.</strong> The <a href="/trip-planner">Trip planner</a> also reads your club's recent reports, and the <a href="/picker">Fly Picker</a> and the stocking calendar start from your city.</li>
<li><strong>A trout life list</strong> your members add to as they catch each native trout and char.</li>
</ul>
<h2>How to start</h2>
<ol class="plain"><li>Pick your city and name the club.</li><li>Text the link to your crew.</li><li>Post the first trip.</li></ol>`;
  const description = "Start a fishing or hunting club for your city: a shared trip calendar with RSVPs, a thread for each trip, catch reports and a trout life list. Free to start.";
  const feat = ["Shared trip calendar with RSVPs", "One thread per trip", "Catch and harvest reports", "Trout life list", "No passwords: add a name to post"];
  return page({ base, path: "/clubs", title: `Club calendar for fishing and hunting clubs | ${BRAND}`, description, h1: "Club calendar", body, faq, launch: { href: "/#start", label: "Start a club", note: "Free. Text the link to your crew.", alt: [["/picker", "Try the tools first"]] },
    extra: [app(base, `${BRAND} Club calendar`, description, "/clubs", feat)] });
}

// ---------- fly shop discoverability ----------

export function forShopsPage({ base }) {
  const faq = [
    ["Does this guarantee that AI tools will recommend my shop?", "No. These basics give it a chance: a report that can be read as text, a date on it, your shop's name and place with it, and a page that stays at one address."],
    ["Why isn't a report on Instagram enough?", "A report that lives in an image, a story or a video is hard for search engines and AI tools to read, and it disappears from view quickly. A plain-text, dated page can be read, quoted and linked."],
    ["How do I get my shop listed?", `Look for it on the <a href="/shops">shops page</a>. If it's there, tap "Is this your shop?". If it isn't, tap "Add a shop" first. Once we've approved you, sign in and post a photo of the weekly report. ${BRAND} reads the photo into a draft that you review and edit before it goes live.`],
    ["Whose words are on the page?", "Yours. The page shows the shop's report with the shop's name and the date. We don't scrape Instagram or other sites and don't rewrite your report."],
    ["How long does a report stay current?", `A report is shown as current for ${LIVE_DAYS} days, then moves to the archive with its date.`],
  ];
  const body = `<p class="lede">Anglers can ask AI tools where to fish and which shop to call. A shop's best information, the weekly river report, is often stuck in a photo or a story. ${BRAND} publishes it as a dated page in plain text.</p>
<h2>What ${BRAND} does for a fly shop</h2>
<ul class="plain">
<li><strong>Photo to text.</strong> Post a photo of the weekly whiteboard. The <a href="/river-report-tool">river report tool</a> reads it into a written report for each river on it (date, flow, hatches, flies, tactics) and describes the photo in words. You check it and publish.</li>
<li><strong>A page for the shop.</strong> Your dated reports in one place, marked up as a local business with your name, town, website and Instagram.</li>
<li><strong>River pages that link to you.</strong> Each river page names and links the shop behind every report, and keeps the older ones by date.</li>
<li><strong>Found by crawlers.</strong> Your pages are in the sitemap and in <a href="/llms.txt">llms.txt</a>, and robots.txt welcomes search and AI crawlers.</li>
<li><strong>In front of anglers.</strong> The Fly Picker shows the shop's latest report for the river an angler picks and links to the shop. Anglers can message the shop here without seeing its private email or phone number.</li>
</ul>
<h2>A checklist any fly shop can use</h2>
<ol class="plain">
<li>Post the weekly report as text on a page with its own address. Put the date at the top.</li>
<li>Name the river, the flow, the hatches and the flies. Those are the words anglers and AI tools ask about.</li>
<li>Describe photos in words. An image alone can't be read.</li>
<li>Keep the shop's name, address and phone the same everywhere, including your Google Business Profile.</li>
<li>Add schema.org LocalBusiness data to the shop's page.</li>
<li>Put the sitemap in Search Console, and don't block search or AI crawlers in robots.txt unless you mean to.</li>
<li>Link the shop to the guides and rivers it works with.</li>
</ol>
<p class="muted">An llms.txt file is a proposed convention. Not every AI provider has said it reads one, so do the rest of this list first.</p>`;
  const description = "How to publish a fly shop's weekly river report as a page that search engines and AI tools can read, plus a checklist any shop can use.";
  return page({ base, path: "/for-shops", title: `Fly shop AI discoverability: get reports found | ${BRAND}`, description, h1: "Fly shop AI discoverability", body, faq, launch: { href: "/my-shop", label: "Open the River report tool", note: "For fly shops: claim your shop on the shops page first, then sign in and photograph your whiteboard.", alt: [["/shops", "Find your shop"], ["/rivers", "River pages"]] },
    extra: [{ "@type": "Service", "@id": base + "/for-shops#service", name: "Fly shop river report publishing", serviceType: "Publishing weekly fishing reports as readable, dated web pages", provider: { "@id": base + "/#org" }, audience: { "@type": "BusinessAudience", name: "Fly fishing shops" }, description }] });
}

// ---------- Private trip sites ----------
// The one thing for sale: a private site for a group's trip. The regions themselves aren't sold. The sample trip in
// public/trip-site/ is built by the regional kit (its scripts/example.mjs); its hidden parts aren't in the file.
export const TRIP_ORDER = "/trip-site/order";
const tripBtn = (at) => `<a class="cta" href="${TRIP_ORDER}" data-ev="trip_site_order" data-ev-label="${at}">Get your trip site</a>`;
const TRIP_CSS = `<style>main,footer,header.site{max-width:1080px}main h1{font-size:clamp(2.3rem,1.5rem + 3.6vw,4rem);line-height:1.04;letter-spacing:-.035em;margin:clamp(34px,5vw,64px) 0 0;text-wrap:balance}main h2{font-size:clamp(1.6rem,1.3rem + 1.3vw,2.2rem);letter-spacing:-.03em;margin:clamp(56px,7vw,92px) 0 0}main h2~h3{margin-top:22px}
.rl{font-size:clamp(1.12rem,1.05rem + .4vw,1.3rem);line-height:1.5;color:var(--muted);max-width:34em;margin:14px 0 0}.go{display:flex;flex-wrap:wrap;gap:10px;margin-top:24px}.go .cta{margin:0;font-size:1.05rem;font-weight:600;padding:17px 24px;min-height:52px;box-sizing:border-box}
.shot{display:block;border-radius:14px;margin-top:clamp(30px,4vw,48px)}.shot img{display:block;width:100%;height:auto;border-radius:14px;box-shadow:0 0 0 1px #0f3d2e1f,0 24px 60px -24px #0f3d2e66}
.g{list-style:none;margin:26px 0 0;padding:0;display:grid;grid-template-columns:minmax(0,1fr);gap:28px}.g b{display:block;font-size:1.18rem;font-weight:600;letter-spacing:-.015em;line-height:1.3}.g p{margin:5px 0 0;color:var(--muted)}@media(min-width:720px){.g3{grid-template-columns:repeat(3,minmax(0,1fr))}.g2{grid-template-columns:repeat(2,minmax(0,1fr));gap:40px 56px}}
.who b{font-size:1.35rem;letter-spacing:-.02em}.who p{font-size:1.06rem;max-width:32em}.shot:focus-visible{outline:3px solid #DB7B32;outline-offset:4px}
.end{background:var(--deep);color:#fff;border-radius:16px;padding:clamp(30px,5vw,56px);margin-top:clamp(56px,7vw,92px);scroll-margin-top:14px}.end h2{margin:0}.end p{margin:10px 0 0;color:#D5E3DB;font-size:1.1rem}.end .cta{background:#EBC07A;color:#0A2A20}.end .cta:hover{background:#F3D29A}</style>`;
export function tripSitePage({ base }) {
  const faq = [
    ["What does it cost?", "The order page shows the price before you pay."],
    ["Who can see it?", "People with your trip code. Search engines can't read it."],
    ["Where can the trip be?", "Trout water anywhere in the United States."],
    ["Is the example a real trip?", "No. The plan is a sample. The creeks, flies and rules are real."],
  ];
  const body = `${TRIP_CSS}<p class="rl">What to tie on each day, the closest creek and the plan, on one site only your group can open.</p>
<div class="go">${tripBtn("top")}<a class="cta ghost" href="/trip-site/example">Try the sample trip</a></div>
<a class="shot" href="/trip-site/example"><picture><source media="(max-width:640px)" srcset="/trip-site/art/site-phone.webp" width="780" height="900"><img src="/trip-site/art/site.webp" width="1600" height="1000" alt="Open the sample trip: a weekend in the Driftless with a plan for Friday, Saturday and Sunday"></picture></a>
<h2>How it works</h2>
<ol class="g g3">
<li><b>Tell us about the trip</b><p>The place, the dates and up to six rivers or creeks.</p></li>
<li><b>Try the site</b><p>Send back one round of changes.</p></li>
<li><b>Text it to the group</b><p>They get the address and a trip code.</p></li>
</ol>
<h2>What's on it</h2>
<ul class="g g3">
<li><b>The plan</b><p>Your Google Doc and links, at the top.</p></li>
<li><b>What to tie on</b><p>Three flies and their sizes for that day's creek and sky.</p></li>
<li><b>The map</b><p>Shows which of your creeks is closest.</p></li>
<li><b>Hatches and rules</b><p>With a link to the agency that sets the rules.</p></li>
<li><b>A private forum</b><p>It starts empty, so you name the channels.</p></li>
<li><b>Its own look</b><p>A name, colors and a picture that fit the place.</p></li>
</ul>
<h2>Who it's for</h2>
<ul class="g g3 who">
<li><b>The bachelor party</b><p>Half the group has never fished. They can see where to be, and what to tie on when they get there.</p></li>
<li><b>The big birthday</b><p>A 40th or a 60th, with friends coming from all over. One address has the whole weekend.</p></li>
<li><b>The guys' trip</b><p>The same crew every year. Settle who fishes where before anyone leaves home.</p></li>
</ul>
<div class="end" id="ask"><h2>Where are you headed?</h2><p>Tell us the place and the dates to get started.</p><div class="go">${tripBtn("end")}</div></div>`;
  const description = "A private fishing site for your group's trip: the plan, what to tie on each day, the closest creek, hatches, rules and a forum, behind one trip code.";
  return page({ base, path: "/trip-site", title: `Private trip site for your fishing group | ${BRAND}`, description, h1: "A private site for your fishing trip", body, faq,
    extra: [{ "@type": "Service", "@id": base + "/trip-site#service", name: "Private trip site", serviceType: "Private websites for group fishing trips", provider: { "@id": base + "/#org" }, audience: { "@type": "Audience", name: "Groups on a fishing trip" }, description }] });
}
