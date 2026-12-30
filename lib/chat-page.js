// The chat's own page (/chat): what it is, for people and for search and AI tools, with a button that opens it (public/chat.js).
// It never holds a message, a name or a count, so nothing anyone says in the chat reaches search engines, llms.txt, the feed or the MCP server.
import { layout, esc } from "./pages.js";
import { BRAND, orgLd, siteLd, faqLd } from "./brand.js";

export const CHAT_DESC = "Chat with other anglers who are on the site now about trout and fly fishing in Tennessee, western North Carolina and North Georgia. Free, no account needed.";
const FAQ = [
  ["Do I need an account?", "No. Type a name and start talking. If you sign in with Google, your one-to-one messages are saved."],
  ["When is the chat open?", "The group chat is open whenever two or more people are on the site. A Chat button shows in the corner of the page."],
  ["Can I message one person?", "Yes. Tap a name in the chat to message that person. Only the two of you see it, unless one of you reports a message; then the person who runs the site can read that message."],
  ["How long are messages kept?", "Group messages are deleted after a day. So are one-to-one messages, unless one of you is signed in with Google."],
  ["What if someone is rude?", "Tap their name to report the message or block them. People who misuse the chat are banned."],
];
export function chatPage({ base }) {
  const url = base + "/chat", title = `Fly fishing chat for Tennessee, NC and Georgia | ${BRAND}`;
  const body = `<h1>Fly fishing chat</h1>
<p class="lede">Talk with other anglers who are on the site right now. Ask who has been on the river this week, what they caught and what it ate.</p>
<p><button type="button" class="cta" data-chat style="border:0;cursor:pointer;min-height:46px">Open the chat</button></p>
<noscript><p class="muted">The chat needs JavaScript.</p></noscript>
<p>If nobody is on, <a href="/forum">ask on the forum</a>. Questions stay up there and people answer when they come by.</p>
${FAQ.map(([q, a]) => `<h2>${esc(q)}</h2><p>${esc(a)}</p>`).join("\n")}`;
  return layout({ base, path: "/chat", title, description: CHAT_DESC, body, note: "Visitors write what's in the chat and nobody checks it for accuracy. Check flows and regulations before you go.", ld: { "@context": "https://schema.org", "@graph": [orgLd(base), siteLd(base),
    { "@type": "WebPage", "@id": url + "#page", url, name: title, description: CHAT_DESC, inLanguage: "en-US", isPartOf: { "@id": base + "/#site" }, about: { "@id": url + "#app" } },
    { "@type": "WebApplication", "@id": url + "#app", name: "Tennessee Valley Angler chat", url, description: CHAT_DESC, applicationCategory: "SocialNetworkingApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, publisher: { "@id": base + "/#org" } },
    { ...faqLd(FAQ), "@id": url + "#faq" }] } });
}
