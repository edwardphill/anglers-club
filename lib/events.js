// Fly fishing festivals, shows and film nights in Tennessee, North Carolina and North Georgia, from data/news.json. The festivals
// page, the MCP server, the data file, the feed, llms.txt and the sitemap all read them here, so a new row reaches them all.
import { readFileSync } from "node:fs";
import { town as at } from "./listings.js";

const D = JSON.parse(readFileSync(new URL("../data/news.json", import.meta.url), "utf8"));
export const EVENTS_CHECKED = D.events_checked;
// A festival's last value is its size: "show" is a two-day show in an expo hall or convention center, "town" is a town's own
// outdoor festival. The events don't post how many people come, so the building decides, not a guess at the crowd.
export const SIZES = { show: "big show", town: "town festival", film: "film night" };
const rows = (list, kind) => list.map(([name, url, from, to, town, place, hours, listed, size = kind]) => ({ listed, kind, size, name, url, from, to, town, place, at: at(town.slice(0, -4), town.slice(-2)), hours: kind === "film" ? hours + " p.m." : hours }));
export const EVENTS = [...rows(D.festivals, "festival"), ...rows(D.films, "film")];
// What hasn't ended yet, soonest first. Days are Central, so a festival stays up through its last evening.
export const coming = (now = Date.now(), kind = "") => {
  const today = new Date(now).toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  return EVENTS.filter((x) => x.to >= today && (!kind || x.kind === kind)).sort((p, q) => p.from.localeCompare(q.from));
};
export const eventLabel = (x) => `${x.name}, ${x.town}, ${x.from}`;
const event = (x) => ({ kind: x.kind === "film" ? "film night" : "festival", size: SIZES[x.size], name: x.name, starts: x.from, ends: x.to, hours: x.hours, town: x.town.slice(0, -4), state: x.town.slice(-2), place: x.place, url: x.url });
export const eventsOut = (list) => list.map(event);
// schema.org events, for the festivals page's hidden details.
export const eventsLd = (list) => ({ "@type": "ItemList", name: "Fly fishing festivals and film nights in Tennessee, North Carolina and North Georgia", itemListElement: list.map((x, i) => ({ "@type": "ListItem", position: i + 1,
  item: { "@type": x.kind === "film" ? "ScreeningEvent" : "Festival", name: x.name, startDate: x.from, endDate: x.to, url: x.url, description: `${x.name}, ${x.place}, ${x.town}. ${x.hours}`.replace(/\.?$/, "."), eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: x.place === "downtown" ? "Downtown " + x.town.slice(0, -4) : x.place, address: { "@type": "PostalAddress", addressLocality: x.town.slice(0, -4), addressRegion: x.town.slice(-2), addressCountry: "US" } } } })) });
