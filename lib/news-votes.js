// Upvotes on the News page's stories. One per person for each story, signed in with Google, so each belongs to a profile: what
// someone upvoted shows on their profile card (lib/profiles.js) if they have one. Everyone sees the number and never who it was.
// Most stories come from other sites' feeds and are kept nowhere, so the page hands each button the story with a stamp only this
// server can make. A vote has to bring it back, which keeps anyone from putting a headline or a link of their own on a profile.
//   GET  /api/news                                        { votes: { address: number }, mine: [address] }
//   POST /api/news { up: true, url, title, source, stamp }   { votes, profile: whether they have one }
//   POST /api/news { up: false, url }                        { votes }
import { route, readBody, str, clientIp, HttpError } from "./http.js";
import { ensureSchema, q } from "./db.js";
import { requireUser, currentUser, limit, keyed } from "./auth.js";

const SHOWN = 500, DAY = 24 * 3600e3;
export const stampOf = (x) => keyed("news-story:" + JSON.stringify([x.url, x.title, x.source || ""]));

// The stories upvoted most recently, by address. The page never shows anywhere near this many.
export async function newsVotes() {
  return Object.fromEntries((await q(`select url, count(*)::int as n from news_votes group by url order by max(at) desc limit ${SHOWN}`)).map((r) => [r.url, r.n]));
}
const count = async (url) => (await q("select count(*)::int as n from news_votes where url = $1", [url]))[0].n;

// For a profile card, newest first. A headline the admin took off the News page comes off here too.
const MINE = "from news_votes v where v.user_id = $1 and not exists (select 1 from listings l where l.kind = 'news' and l.hidden and l.data->>'website' = v.url)";
export async function upvotedBy(userId, n) {
  const rows = await q(`select v.url, v.title ${MINE} order by v.at desc limit $2`, [userId, n]), [{ n: all }] = await q(`select count(*)::int as n ${MINE}`, [userId]);
  return { rows, count: all };
}

export const newsApi = route(["GET", "POST"], async (req) => {
  await ensureSchema();
  if (req.method === "GET") {
    const user = await currentUser(req);
    return { votes: await newsVotes(), mine: user ? (await q(`select url from news_votes where user_id = $1 order by at desc limit ${SHOWN}`, [user.id])).map((r) => r.url) : [] };
  }
  const user = await requireUser(req), b = readBody(req), story = { url: str(b.url, 2000), title: str(b.title, 300), source: str(b.source, 200) };
  if (!user.g) throw new HttpError(403, "Sign in with Google to upvote a story.");
  await limit(`news-vote:${user.id}`, 200, DAY, "That's a lot of upvotes for one day. Try again tomorrow.");
  await limit(`news-vote-ip:${clientIp(req)}`, 600, DAY, "That's a lot of upvotes from this connection today. Try again tomorrow.");
  if (b.up === false) await q("delete from news_votes where user_id = $1 and url = $2", [user.id, story.url]);
  else {
    if (b.up !== true || str(b.stamp, 64) !== stampOf(story)) throw new HttpError(409, "That story changed. Reload the page and try again.");
    await q("insert into news_votes (user_id, url, title, source, at) values ($1, $2, $3, $4, $5) on conflict do nothing", [user.id, story.url, story.title, story.source, Date.now()]);
  }
  const [p] = await q("select 1 as x from profiles where user_id = $1 and status <> 'down'", [user.id]);
  return { votes: await count(story.url), profile: !!p };
});
