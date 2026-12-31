// The forum's categories and addresses, apart from the database and the pages so both can use them.
import { slugify } from "./shops.js";

// Keys are older than the names: "rivers" and "flies" keep their addresses and threads.
export const CATEGORIES = [
  { key: "rivers", name: "Freshwater", text: "Trout, bass, musky: rivers, lakes, conditions and technique." },
  { key: "salt", name: "Saltwater", text: "Reds, specks, tarpon and the flats." },
  { key: "gear", name: "Gear", text: "Rods, reels, lines, waders and the rest." },
  { key: "flies", name: "Fly tying", text: "Patterns, materials, hatches and what worked." },
  { key: "shops", name: "Shops and guides", text: "Ask about a shop or guide, or tell people about one you liked." },
];
export const catOf = (key) => CATEGORIES.find((c) => c.key === key) || null;

// A thread's address is /forum/t/<title words>-<id>; only the id matters, the words are for people and search.
export const threadSlug = (title) => slugify(title).slice(0, 60).replace(/-+$/, "") || "thread";
export const threadPath = (t) => `/forum/t/${threadSlug(t.title)}-${t.id}`;
export const idFromKey = (key) => String(key || "").split("-").pop();

// How many people reported something: one connection counts once, however many names it used.
export const REPORTERS = "count(distinct coalesce(nullif(conn, ''), reporter_id))::int";
