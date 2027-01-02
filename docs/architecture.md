# How it fits together

```
visitor ──► Vercel ──► public/          files: the app, scripts, pictures (made by npm run build)
                  └──► api/  ──► lib/    pages drawn on the server, and the JSON APIs
                                  ├──► Supabase Postgres   everything people post
                                  ├──► data/*.json         stocking, hatches, shops, seasons, fields
                                  └──► Claude              trip planner, photo screening, whiteboards
```

**Two kinds of page.** `/`, `/picker`, `/stocking`, `/trout`, `/plan` and the club calendars are one app, `src/club.html`, built into `public/index.html` and `public/app.js`. Everything else is HTML drawn on the server by `api/page.js`, readable with no JavaScript, with a small script in `public/` where someone can post.

**One path for a request.** `vercel.json` turns a clean address into a function and a query (`/rivers/elk` is `/api/page?kind=river&key=elk`). The function checks its input, then who is asking, then the limits, then runs SQL. `route()` in `lib/http.js` turns errors into plain sentences and logs the ones that are ours as one line of JSON.

**The database looks after itself.** `ensureSchema()` compares a fingerprint of the `SCHEMA` list with the ones already run, and runs the list once when it's new, in one transaction and under a lock. There is no separate migration step. `q()` runs at most three statements at once and gives each a time limit, because Supabase's pooler goes silent otherwise. `tx()` saves several writes together or not at all.

**Data in files, posts in the database.** Schedules, seasons and the directory change a few times a year and are reviewed like code, so they are in `data/`. If the database is down, the stocking, hunting, area and Fly Picker pages still work.

**Taps react at once.** Every page loads `public/tap.js`: whatever is touched dims, the next page is fetched while the finger is down, a line runs along the top until it arrives, and Android phones buzz. iPhones only buzz for Apple's own switch control, so `public/buzz.js` is a trial that puts one over each button; `?buzz=1` turns it on for that device, `?buzz=0` off. Posted photos take `?w=400`, `640` or `960` for a smaller copy. On a deploy, script addresses carry `?v=<commit>` (`stamp` in `lib/analytics.js`), so browsers keep them; `vercel.json` sets how long everything else is kept. `tests/speed.test.mjs` covers these.

**Things that cost money are capped.** Each call to Claude is behind a limit by person, by connection and for the whole site.

## api/

| File | What it serves |
| --- | --- |
| `page.js` | every server-drawn page, the sitemap, robots, feed, open data and the MCP server, by `kind` |
| `forum.js` | the forum, and by `on`: the Fly Board, Master Angler, trout list, chat, profiles, visits, live count, the Cast Map, news upvotes and admin |
| `shops.js` | shops, guides, river reports, claims and messages, by `op` |
| `auth.js` | who this device is; names, Google sign-in, signing out |
| `clubs.js`, `join.js`, `state.js`, `action.js` | clubs: list and start, join, read, change |
| `plan.js` | the trip planner's streamed answer |
| `rivers.js` | the Fly Picker's river waitlist |
| `stocking.js` | Georgia's weekly report: reading it, and the daily refresh |
| `health.js` | whether the database answers |

## lib/

**Groundwork**

| File | What it is |
| --- | --- |
| `db.js`, `db-ca.js` | the database: `q()`, `tx()`, the table list; the authority that signs its certificate |
| `auth.js`, `google.js` | sessions, names, who may do what, limits; checking a Google token |
| `http.js` | routes, request bodies, connections, logging |
| `jpeg.js`, `resize.js` | strips a photo down to its picture; smaller copies of one |
| `pages.js`, `brand.js`, `analytics.js` | the frame every page shares, river and shop pages; names and words; the tracking tag |

**Community**

| File | What it is |
| --- | --- |
| `forum.js`, `forumkeys.js`, `forum-photos.js` | the forum, its categories and addresses, its photos |
| `board.js`, `board-api.js`, `flyers.js` | the Fly Board, its API, flyers and inquiries |
| `chat.js`, `chat-page.js`, `live.js` | live chat, its page, who is on now |
| `profiles.js` | member profiles |
| `feedback.js` | visitors' suggestions for what to build |
| `cast-picture.js` | the picture a Cast Map link shows in a text, with the river's name on it |
| `castmap.js`, `castmap-css.js` | the Cast Map and the US Cast Map: who is going to which river; their styles |
| `us-states.js` | the 50 states and their letters, for the US Cast Map and the US Fly Board |
| `us-waters.js`, `us-proj.js` | the rivers of all 50 states for the US Cast Map; where a place lands on its drawing |
| `clubs.js` | club input checks |
| `challenge.js`, `challenge-badge.js`, `challenge-art.js` | the Three-State Trout Challenge and its badge |
| `master.js`, `master-api.js` | the Master Angler tracker |
| `trout-chat.js` | the Trout Map's chat: what someone caught and where, turned into the likely fish by Claude |
| `trout.js`, `trout-ids.js` | the Trout Map's life list; its species, generated |

**Fishing and hunting facts**

| File | What it is |
| --- | --- |
| `fp-engine.cjs` | the Fly Picker's engine, generated |
| `facts.js`, `areas.js`, `places.js` | answers about stocking, flies and shops; what counts as each area; the states |
| `planner.js` | the trip planner: what Claude is told, and its stream |
| `seasons.js` | which trout waters are in a special season or closed on a day, with dates from the agencies, for the trip planner |
| `gastock.js`, `stocking-pages.js` | Georgia's weekly report; stocking lists by state |
| `stocking-dates.js` | stocking calendars to subscribe to, and the box for other sites |
| `town-pages.js` | trout near a town |
| `area-pages.js`, `rivers.js`, `riverwatch.js` | area pages; matching river names; River Watch |
| `hunting.js`, `hunting-pages.js`, `bird-look.js`, `dove.js`, `dovedata.js`, `grouse.js` | seasons, their pages and look, dove fields, the grouse report |

**Shops, guides and news**

| File | What it is |
| --- | --- |
| `shops.js`, `guides.js` | rules for shops and their reports; for guides |
| `directory.js`, `listings.js`, `claims.js`, `outfitters.js` | everyone listed; adding and removing; "Is this your shop?"; the map page |
| `news-votes.js` | upvotes on news stories |
| `news.js`, `events.js`, `festivals.js` | headlines; the list of festivals and film nights; the page that shows it |

**Being found, and running the site**

| File | What it is |
| --- | --- |
| `landing.js`, `about.js` | product pages; the About page |
| `mcp.js`, `opendata.js`, `indexnow.js` | the MCP server; data files and feed; telling Bing |
| `visitor-map.js` | where a visitor's town goes on the admin page's map |
| `admin.js`, `visits.js`, `errors.js`, `search-console.js`, `mcp-count.js`, `weekly.js` | the admin page; visitor counts; what broke for visitors; what people searched on Google; how much the MCP server is used; the week's totals, written to the log for the weekly note |

## The rest

- `src/`: the app's source. `src/flypicker/` is copied from [edwardphill/picker](https://github.com/edwardphill/picker).
- `public/`: what visitors download. Some of it is generated (the list is in [AGENTS.md](../AGENTS.md)).
- `data/`: facts with sources. `*-sealed.json` is encrypted.
- `scripts/`: the build, and one-time tools that draw maps and pictures.
- `tests/`: see [testing.md](testing.md).
