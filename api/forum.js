// The forum's API. Reading is open (the pages are server-rendered in api/page.js); posting needs a name.
//   GET  /api/forum?op=me                        what the caller may do (admin buttons, which posts are theirs)
//   GET  /api/forum?op=latest                    the two threads last posted in, the newest Fly Board photo and the newest thing for sale, for the home page (open to everyone)
//   GET  /api/forum?op=reported                  admin: hidden and reported posts
//   POST /api/forum { op: "thread", category, title, body, photos, website }     body may be empty; photos: up to four JPEGs, base64
//   POST /api/forum { op: "reply", thread, body, photos, website }               with a photo, the words are optional
//   POST /api/forum { op: "report", kind, id, reason }
//   POST /api/forum { op: "remove", kind, id }   the author hides their own post (an admin may too)
//   POST /api/forum { op: "mod", kind, id, action: hide|unhide|delete|pin|unpin|lock|unlock }   admin only
//   POST /api/forum { op: "mod", kind: "photo" | "profile", id, action: approve|delete }   admin only
//   GET  /forum/photo/<id>.jpg                   a photo (?on=forumphoto)
//   anything with ?on=board is the Fly Board's (lib/board-api.js), which shares this function; ?on=master is the Master Angler tracker's, ?on=visit the daily visitor count's, ?on=errors what broke for a visitor (lib/errors.js), ?on=live the count of people on the site now, ?on=chat the live chat's, ?on=admin the admin page's, ?on=weekly the week's totals for the log (lib/weekly.js), ?on=profile people's profiles (lib/profiles.js), ?on=feedback visitors' suggestions (lib/feedback.js), ?on=cast the Cast Map (lib/castmap.js), ?on=news upvotes on the News page (lib/news-votes.js)
// "website" is a field people never see: anything written in it is a bot, and the post is dropped without an error.
import { boardApi } from "../lib/board-api.js";
import { masterApi } from "../lib/master-api.js";
import { troutApi } from "../lib/trout.js";
import { visitApi } from "../lib/visits.js";
import { errorsApi } from "../lib/errors.js";
import { liveApi } from "../lib/live.js";
import { chatApi } from "../lib/chat.js";
import { adminApi } from "../lib/admin.js";
import { weeklyApi } from "../lib/weekly.js";
import { feedbackApi } from "../lib/feedback.js";
import { castApi } from "../lib/castmap.js";
import { newsApi } from "../lib/news-votes.js";
import { profileApi, heldProfiles, judgeProfile, ownStatus } from "../lib/profiles.js";
import { photosInput, screen, savePhotos, heldPhotos, judge, photoResponse } from "../lib/forum-photos.js";
import { route, readBody, str, clientIp, HttpError, photoRoute } from "../lib/http.js";
import { ensureSchema, q } from "../lib/db.js";
import { requireUser, currentUser, limit, keyed } from "../lib/auth.js";
import { isAdmin } from "../lib/shops.js";
import { latestPins, latestUs, pinPath, altText } from "../lib/board.js";
import { trim } from "../lib/pages.js";
import { threadInput, replyInput, createThread, createReply, report, removeOwn, moderate, reported, threadPath, listThreads } from "../lib/forum.js";

const forumApi = route(["GET", "POST"], async (req, res) => {
  await ensureSchema();
  if (req.method === "GET") {
    const op = str(req.query && req.query.op, 20);
    if (op === "latest") {
      // No names, on the threads or the photo (Edward, 2026-12-30). The first post counts as a comment, so a new thread says 1.
      const [{ threads }, pins, us] = await Promise.all([listThreads(), latestPins(), latestUs(4)]);
      res.setHeader("Cache-Control", "public, s-maxage=30");
      return {
        threads: threads.slice(0, 2).map((t) => ({ url: threadPath(t), title: t.title, text: trim(t.body, 140), comments: t.replies + 1, lastAt: t.lastAt })),
        pins: pins.map((p) => ({ url: pinPath(p), photo: p.w ? `/fly-board/photo/${p.id}.jpg?w=640` : "", ...(p.kind === "sale" ? { sale: true, name: p.title, text: [p.price, p.place].filter(Boolean).join(", "), alt: "Photo on the flyer: " + p.title } : { name: p.fish || "A catch", text: p.river, alt: altText({ ...p, name: "" }) }) })),
        // For the US Fly Board's card: three, without the photo already shown above it.
        us: us.filter((p) => !pins.some((x) => x.id === p.id)).slice(0, 3).map((p) => `/fly-board/photo/${p.id}.jpg?w=400`),
      };
    }
    const user = await currentUser(req);
    if (op === "me") {
      const own = user ? {
        threads: (await q("select id from forum_threads where author_id = $1 and not hidden order by at desc limit 200", [user.id])).map((r) => r.id),
        posts: (await q("select id from forum_posts where author_id = $1 and not hidden order by at desc limit 400", [user.id])).map((r) => r.id),
      } : { threads: [], posts: [] };
      return { user: user ? { name: user.name } : null, admin: isAdmin(user), own, profile: user && user.g ? await ownStatus(user) : "" };
    }
    if (op === "reported") {
      if (!isAdmin(user)) throw new HttpError(403, "Only the site admin can see that.");
      return { ...(await reported()), photos: await heldPhotos(), profiles: await heldProfiles() };
    }
    throw new HttpError(400, "That isn't something the forum does.");
  }
  const b = readBody(req);
  const op = str(b.op, 20);
  const user = await requireUser(req);
  if (op === "thread" || op === "reply") {
    // A hidden field that only a script fills in.
    if (typeof b.website === "string" && b.website.trim()) return { ok: true, url: "/forum" };
    // New names are free, so the address is limited too.
    await limit(`forum-ip:${op}:${clientIp(req)}`, op === "thread" ? 10 : 80, 24 * 3600e3, "That's a lot of posts from this connection today. Try again tomorrow.");
    if (op === "thread") {
      const photos = photosInput(b), t = await createThread(user, threadInput(b), () => screen(user, photos));
      return { ok: true, url: threadPath(t), held: await savePhotos(user, "thread", t.id, t.photos) };
    }
    const id = str(b.thread, 40);
    const photos = photosInput(b), input = replyInput(b, photos.length);
    const r = await createReply(user, id, input, () => screen(user, photos)), held = await savePhotos(user, "post", r.id, r.photos);
    const [t] = await q("select id, title from forum_threads where id = $1", [id]);
    return { ok: true, url: threadPath(t) + "#" + r.id, held };
  }
  if (op === "report") return await report(user, str(b.kind, 10), str(b.id, 40), b.reason, keyed("report:" + clientIp(req)));
  if (op === "remove") return await removeOwn(user, str(b.kind, 10), str(b.id, 40));
  if (op === "mod" && (b.kind === "photo" || b.kind === "profile")) {
    if (!isAdmin(user)) throw new HttpError(403, "Only the site admin can do that.");
    return await (b.kind === "photo" ? judge : judgeProfile)(str(b.id, 40), str(b.action, 20), b.v);
  }
  if (op === "mod") return await moderate(user, b);
  throw new HttpError(400, "That isn't something the forum does.");
});

const forumPhoto = photoRoute(async (req, res) => { await ensureSchema(); await photoResponse(req, res); });

// Everything this function serves, by the ?on= that vercel.json's rewrites add. No ?on= is the forum itself.
const APIS = { board: boardApi, master: masterApi, trout: troutApi, visit: visitApi, errors: errorsApi, live: liveApi, chat: chatApi, admin: adminApi, weekly: weeklyApi, feedback: feedbackApi, profile: profileApi, cast: castApi, news: newsApi, forumphoto: forumPhoto };

export default (req, res) => {
  const on = req.query && req.query.on;
  return (typeof on === "string" && Object.hasOwn(APIS, on) ? APIS[on] : forumApi)(req, res);
};
