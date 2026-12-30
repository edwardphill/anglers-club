# Tennessee Valley Angler

AI tools for fly fishing: a trip planner, an AI fly fishing picker (the Fly Picker, a rules engine over hatch charts and dated reports, not a chatbot), and a way for fly shops to publish weekly river reports that search engines and AI tools can read. It also runs fishing and hunting trip calendars for clubs in any city. There is no sign-in and no club password: anyone can look around, and the first time someone posts a trip, RSVPs, comments or asks the trip planner they type a name, which is saved on that device. Anyone can start a club for their town and text the link to the crew, who can then:

- post a trip with the water, time, meetup spot and open seats
- RSVP (I'm in, Maybe, Can't go), with seat limits enforced
- plan in one thread per trip instead of side texts
- leave trip reports that feed a "flies that worked" list
- add trips to Google Calendar or copy a ready-made group text
- send an invite link from the Invite button at the top of the club

Each club also has these tabs:

- **Calendar**: every trip by day, with the next trip shown when a day is empty.
- **Trip planner**: a chat. Ask "I have tomorrow off, Elk or Caney?" (your question on the right, the answer on the left with its sources, Enter to send) and get a pick with what's eating, stockings, water and weather, and flies, with links to the sources. The server (`api/plan.js`, `lib/planner.js`) hands Claude the Fly Picker's hatch model and the reports behind it, the stocking schedule, and the club's recent trip reports and planned trips; Claude searches the web for generation schedules, flows, weather and fresh reports. Answers stream in. Each member gets 25 questions a day and the club 150. `/plan` opens this tab.
- **Stocking** (Tennessee, North Carolina and Georgia, with a switch between them; clubs in those states get the tab and open on their own state): North Carolina shows the 33 Delayed Harvest waters with NCWRC's fall 2026 dates (`data/stocking-nc.json`, on the same map code as Tennessee). Replace the dates when the 2027 list is posted. Hatchery Supported waters are linked, not listed, because the state only publishes them as PDFs. Georgia has two sources and the tab keeps them apart. Georgia WRD's weekly stocking report lists dated stockings after they happen; `lib/gastock.js` reads it once a day (`/api/stocking?refresh=1`, scheduled in `vercel.json`; Claude transcribes the PDF's table, then plain code checks every row's date, county and name), saves each stocking exactly as printed in `ga_stockings`, matches it to a water only where name and county both agree, and lists the rest as printed. The history starts the day the first read runs, since the state replaces the PDF each week. Georgia WRD's 2026 frequency sheet (`data/stocking-ga.json`, loaded as `/stocking-ga.js`, screen in `src/stocking-ga.js`) lists 86 waters by how often each is stocked, with no dates; the tab shows it as a second list. The map marks counties (the state gives counties, not coordinates) with a red ring where a stocking was reported in the last 7 days. The site admin can force a read with `/api/stocking?refresh=1&force=1`. Tennessee: TWRA's trout stocking schedule on a map of the state, filterable by window, region and water type, sorted by the next stocking or by distance from the club. Each water opens its dates and a "Post a trip here" button. The Tennessee schedule is `data/stocking-tn.json`; refresh it when TWRA posts a new season, and Georgia's when Georgia WRD posts a new frequency sheet (then `npm run build`). `/stocking` opens this tab.
- **Fly Picker**: what's hatching on a given water and date, and the two or three flies worth tying on, with a plain "leave the dries home" when nothing is rising. It covers the Caney Fork, Elk, Tellico, Hiwassee, South Holston, Watauga, Clinch, Holston and Little River in depth (month-by-month picks, regulations, generation and access, each tied to a named source) and falls back to the hatch model for other waters. Those nine, and notes for the Doe, are curated in `data/fp-local.json` and applied at build time by `scripts/fp-local.mjs`, so a resync from the fly-picker repo doesn't drop them.
- **Trout Map**: a clickable world chart of all 110 entries on the Trout Species Map checklist (README v2, Appendix A). One tap logs a fish; the date, water, note and photo are optional. The list belongs to the person, not a club (`lib/trout.js`, `/api/trout`), so it works from `/trout` with no club. Photos are private, and one can replace the example photo on that species' card. Fifteen species (among them brook, lake, bull and brown trout, Dolly Varden and Arctic char) are shaded along state, province and country lines; the other ranges stay approximate circles until their shapes are added. Progress shows overall (81 countable species), by tier and by regional board, and the chart saves as a PNG. A member's life list is private to them, and no coordinates are stored. The leaderboard under the chart lists everyone who has logged a fish by first name and how many of the 81 they've caught, never which ones; anyone can untick "Show me on the leaderboard" to come off (`users.trout_hidden`). Every species shows a generic trout until its illustration is added to `trout-art/` (see the README there). `/trout` opens this tab.

## How it's built

- `public/index.html`: the whole site, one page. It is generated; edit `src/` and run `npm run build`. Its script is `public/app.js`, and the Fly Picker is `public/fp.js`, which loads the first time it is opened. Both are generated too, and their addresses carry a hash of the contents.
- `src/club.html`: the page source. `src/trout-species.js` is the Trout Map checklist with approximate range circles; `src/trout-land.js` is the chart's coastlines, borders and range shapes, already projected, and loads only when the tab opens. The ranges are real watersheds (HydroBASINS level 7; coastlines, lakes and rivers are Natural Earth, public domain), picked by the rules in `scripts/trout_ranges.json` and drawn by `scripts/make_trout_land.py`, which explains the rules at the top. To regenerate the file, clone [natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) and run `node scripts/make_trout_land.mjs <path>/geojson`; it stops if a unit matches nothing or a species' marker falls outside its shape. IUCN range data is not used, because its terms bar commercial use. `src/flypicker/` holds the embedded Fly Picker, built from the main branch of [edwardphill/picker](https://github.com/edwardphill/picker). To pull in Fly Picker changes, run `python3 scripts/sync_flypicker.py ../picker`, then `npm run build`.
- `api/`: Vercel serverless functions.
  - `GET /api/auth` returns who this device is (and the Google client ID when Google is on). `POST /api/auth` gives the device a saved name (`guest`), renames it, signs in with Google (optional) or signs out.
  - `GET /api/clubs` lists clubs (open to everyone) and the ones this device has joined. `POST /api/clubs` starts one; it needs a name.
  - `POST /api/join` joins a club under the saved name. Posting, RSVPing or commenting does this automatically.
  - `GET /api/state` returns a club's calendar, threads and reports (open to everyone). `POST /api/action` makes every change and needs a name.
  - `GET /api/health` checks the database.
- `lib/`: database access, sessions and names, optional Google token checks, and input checks.
- Database: Postgres on Supabase, through its pooled connection (any Postgres works). Tables are created automatically on the first request (new ones, like `catches`, are added to an existing database the same way), with row-level security on so Supabase's public data API can't reach them; only the site's server can.

Security and privacy: there are no passwords anywhere. A name becomes a session, a random token kept on the device; only its hash is stored, and the club knows you by that device. Names are self-declared, so anyone can type any name; a name is not proof of who someone is. Anyone with a club's link can read its calendar, threads, reports and member names (emails and Google profile details are never sent to the page), so keep anything private out of trips. A life list stays private to its owner. Only a trip's host or the club organizer can edit or delete a trip, and only the organizer can change club details or remove members (a removed device can't post again under that name, though a person can still start over with a new one). New names, new clubs, planner questions and posts are rate limited, and the trip planner has a daily cap overall. Clearing a browser's site data means a new identity, unless the person added Google, which carries the name and clubs to other devices. Members from the password days are attached to a name the first time that device opens the site.

## River report tool

A fly shop's whole job is a photo of its weekly whiteboard (`report_photo` in `api/shops.js`). Claude (`draftFromPhoto` in `lib/shops.js`) transcribes it into one written report for each river on the board (up to six) and describes the photo in a line, because an image alone can't be read by search engines or AI tools. The shop checks the text in the app and publishes; the description is stored on the photo (`shop_photos.alt`) and becomes its alt text and `ImageObject` description, and each report's transcript is shown as visible text. Nothing goes live until the shop publishes, and words written on the board are data, never instructions.

## Signing in on the public pages

`public/signin.js` is on every page `layout()` draws: a Sign in button in the header, and one dialog with Google or just a name. The forum, Fly Board and Master Angler all use it through `window.FlyAuth`. The app (`src/club.html`) has the same choice in its own dialog, on the same session. The tools the home page leads with are `HIGHLIGHTS` in `lib/brand.js`.

## Tennessee Master Angler

`/tennessee-master-angler` tracks TWRA's angler recognition program (`lib/master.js`, `lib/master-api.js`, `public/master.js`): five levels and 27 species with minimum lengths, checked Dec. 27, 2026. TWRA said in April 2026 that it hopes to add species and levels, so recheck `GROUPS` and `LEVELS` each year. Each fish is not sent, mailed or certified. The official level counts only certified fish, and the 90-day mailing deadline shows until a fish is mailed. Lists are private, apart from the leaderboard below, and saved to a Google sign-in, or to a name on one device; signing in with Google later carries that list over.

The leaderboard on the same page is public and lists everyone with a logged fish unless they take themselves off (`users.master_hidden`): a first name, a patches percentage (each of the five is 20%, with credit for part of the next) and the share of the 27 species logged. Both count logged fish, certified or not, and `leaderboard()` sends nothing else.

## The Fly Board

`/fly-board` is a cork board of visitors' catch photos (`lib/board.js`, `lib/board-api.js`, served by `api/forum.js` to stay inside Vercel Hobby's 12 functions, `public/board.js`). Each print carries the angler's name, fish, river, date and fly in one of four handwriting fonts (in `public/fonts`, open licensed), and has its own page to share. The cork is drawn by `scripts/make_cork.py`.

- Only the photo is required. "Pin a photo" opens the phone's photo picker first; the print is then the form, with any line left blank. The date fills in from the photo's own data when it has one. Someone who gives no name gets a session saved as "Angler", and the print shows no name.
- Photos are shrunk in the browser, stripped of location and camera data again on the server, and kept in `board_pins` as base64 like the shop photos.
- Claude screens each photo before it shows (`photoPasses`). One that passes goes up at once. Anything else waits: a doubt, an error, or no `ANTHROPIC_API_KEY`. The site admin (`ADMIN_EMAILS`, signed in with Google) sees waiting photos at the top of the board, with "Put it up" and "Delete". `BOARD_MODEL` overrides the model; `BOARD_CHECK=off` sends every photo to the admin.
- Limits: eight photos a day for each name, 20 for each address. Three different people reporting a photo takes it down until the admin looks. Taking a photo down deletes it.
- Flyers (`lib/flyers.js`, `public/flyers.js`) are things for sale and events, in the same table with `kind` `sale` or `event`. Only a headline is required. The board scatters them evenly among the photos (`scatter`), reshuffled daily; "For sale" and "Events" list just those. An event comes off after its last day; a sale stays until it is taken down. Posting needs Google when it is on, so inquiries have an account to reach. Claude screens the words and photo; the admin's own go straight up.
- There is no checkout. "Inquire about buying" and "Ask about this event" take a name, a phone number or email and a message, kept in `board_inquiries` and shown only to whoever posted the flyer, on the board and on the flyer's page. The site sends no email: unread messages show as a count on the Fly Board link in the menu.

## Forum

`/forum` is open to read, with five categories (`lib/forumkeys.js`), a thread page at `/forum/t/<title-words>-<id>` and a category page at `/forum/c/<key>` (25 threads a page; page 2 and later are `noindex`). Pages are server-rendered by `api/page.js` from `lib/forum.js`, so crawlers and AI tools see the text, with `DiscussionForumPosting` data, and the threads are in `sitemap.xml` and `llms.txt`. Posting is `api/forum.js`, driven by the small script `public/forum.js` (the pages read fine without it). A name is saved on the device the same way as in the app, so there is nothing new to sign in to.

- Rules: a title of 6 to 120 characters with no link, a first post of 10 to 6000, a reply of 2 to 4000, and at most three links in a post. Text is plain: it is escaped on the way out and links get `rel="nofollow ugc noopener"`.
- Spam: 5 new threads a day and one a minute for each name, a reply every 10 seconds and 40 an hour, 10 threads and 80 replies a day for each address (new names are free, so the address is limited too), the same post twice is refused, and a hidden form field that only bots fill gets a quiet success and nothing is posted.
- Reports: each signed-in name can report a post once; three different reporters hide it everywhere (pages, sitemap, `llms.txt`). A person can remove their own post (it is hidden, not erased).
- Admin: a Google sign-in whose email is in `ADMIN_EMAILS` (the same list as for shops) gets Pin, Lock, Hide and Delete on every post, and a "Reported and hidden" panel on the forum home page to restore or delete. Names are self-declared, so a guest who types "Admin" is not one.
- Photos: up to four on a thread or reply (`lib/forum-photos.js`, served at `/forum/photo/<id>.jpg`), screened like Fly Board photos. One that doesn't pass waits in the admin's panel.
- Tables `forum_threads`, `forum_posts`, `forum_photos` and `forum_reports` have row-level security on like the rest. Forum pages are cached for 10 seconds so a new post shows quickly.

## Look

Off-white ground, thin lines, Inter. Dark green (`--deep`, `--green`) is the accent for buttons, links and kickers; mint is a small highlight. The home page lists the tools in three sections, Fishing, Hunting, and Forums and clubs (the forum and the club calendar), and each tool has its own color (`TOOLS` in `src/club.html`) that fills the card when it is selected.

The home page has a 1970s public-works look: the skyline of Mount Le Conte in flat color bands under the logo (`public/ridge.svg`, drawn from USGS elevations by `scripts/make_ridge.py`; the other pages carry the same skyline as a slim band), bold tight headings, and a one-color sign on each card (`ICONS` in `lib/brand.js`).

## Discoverability (SEO and GEO)

- `lib/brand.js` holds the product name, home title and description, and the product list. Change words there, not in five places.
- Crawlable pages, served as HTML by `api/page.js`: `/trip-planner`, `/river-report-tool`, `/for-shops` (`lib/landing.js`), plus `/rivers`, `/shops`, `/guides`, `/forum`, `/dove-fields` and `/grouse`. Each has a canonical link, Open Graph and Twitter cards, and schema.org data; the product pages carry a FAQ that is also in the JSON-LD. The numbers on the picker page come from `data/flypicker.json`, so they can't drift.
- The home page (`public/index.html`) gets its metadata, JSON-LD and a crawlable copy of the product list at build time (`scripts/build.mjs`); the app removes the copy once it has drawn. Crawlers that don't run JavaScript see only that copy.
- The header links go straight to the tools (`/picker`, `/plan`); the explainer pages are in the footer, the sitemap and `llms.txt`, and each opens with a launch card that goes to its tool. The River report tool's card goes to `/my-shop`, which opens the shop panel (a name first, then Google for a shop owner).
- `/sitemap.xml`, `/robots.txt` (names the search and AI crawlers; remove a name to opt it out) and `/llms.txt` are generated. Bump `LANDING_UPDATED` in `lib/brand.js` when a product page changes.
- The site lives at `https://tvangler.com`. `vercel.json` sends every page on `flyfisher.ai` and `www.flyfisher.ai` to the same path there; `/api/` is left alone so tabs already open on the old address keep working. `SITE_URL` in Vercel (Production) holds the address. It sets every canonical link, the sitemap and the JSON-LD. Without it the build falls back to Vercel's production address, then to `https://angler-club.vercel.app`.
- `public/og.png` (share image) and `public/apple-touch-icon.png` come from `node scripts/make-brand-images.mjs`.
- After deploying, submit `/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

- `/fishing` and `/fishing/<area>` (`lib/area-pages.js`, `lib/areas.js`): the Cumberland Plateau, Smoky Mountains, western North Carolina, East Tennessee and North Georgia, built from the stocking schedules, Fly Picker, directory and sourced rules. When a rule changes, change it in `lib/areas.js` and move `RULES_CHECKED`.

### For AI assistants, and open data
- **MCP server** at `/mcp` (`lib/mcp.js`): 13 read-only tools covering everything public on the site, for Claude, ChatGPT and others to call. No sign-in, no cost per call (it never calls a model). It answers the 2026-07-28 protocol and the older ones that start with `initialize`. A person who opens `/mcp` in a browser gets a page on how to add it. Club calendars are private and are not in it. When a public tool is added to the site, add it here too.
- `lib/facts.js` answers the questions (stocking near a place, flies for a river, closest shops) and `lib/areas.js` says which counties and rivers make up the Cumberland Plateau, the Smokies and so on, with the rules shown for each and where they came from.
- **Open data** (`lib/opendata.js`): `/data/trout-stocking.json`, `/data/trout-stocking.csv`, `/data/river-hatches.json`, marked up as datasets on the stocking pages. `/feed.xml` is an Atom feed.
- **Discovery files**: `/.well-known/mcp`, `/.well-known/mcp/server-card.json` and `/.well-known/api-catalog`. `llms.txt` lists all of it.
- **MCP Registry**: `server.json` is the listing in the public MCP directory (registry.modelcontextprotocol.io), and `public/.well-known/mcp-registry-auth` is the public key that proves the domain is ours. To publish a new version, raise `version`, make a new Ed25519 key, put its public half in that file, deploy, then run `mcp-publisher login http --domain tvangler.com` and `mcp-publisher publish`. Never commit the private key.

## Analytics

Google Analytics (GA4) loads on every page from `public/analytics.js`, built from `src/analytics.js`. Set `GA_MEASUREMENT_ID` (`G-...`) in Vercel for Production and redeploy; without it, and on previews, nothing is loaded or sent. Every event carries `site` (`flyfisher` or `river_watch`), and every visitor has the user property `signed_in` (`guest`, `name` or `google`). Add an event with `flyTrack(name, params)`; avoid the parameter names `source` and `value`, which Analytics reads as traffic source and revenue. Don't send names, emails, club IDs, typed text or locations, and don't use a button's own words as a label, since they can hold a person's name. The Content-Security-Policy in `vercel.json` has to allow Google's addresses.

| Question | Events (parameters) |
| --- | --- |
| How do people get around? | `page_view`, `tool_open` (`tool`, `area`), `nav_click` (`link`, `area`), `scroll_depth` (`percent`) |
| What can't they find? | `site_search` (`tool`, `results`: `0`, `1`, `2-5` or `6+`, `match`: the top result when there are three or fewer). The words typed are never sent |
| Which waters and flies matter? | `stocking_water` (`water`, `county`, `state`), `stocking_filter` (`filter`, `choice`; `county` on River Watch), `stocking_action` (`action`), `flypicker_change` (`field`, `river`, `water_type`, `region`, `month`), `hatch_open` (`food`), `fly_feedback` (`fly`, `outcome`), `report_source_click` (`origin`), `river_request` (`origin`, `state`), `species_open` (`species`), `dove_field` (`field`), `dove_filter` (`filter`, `choice`), `trip_flies` |
| Does the trip planner work? | `planner_blocked` (`reason`), `planner_question` (`origin`, `topic`, `state`, `follow_up`), `planner_answer` (`result`, `topic`, `seconds`, `source_count`) |
| Where do people give up? | `form_open` (`form`) against what finishes it: `photo_chosen` then `photo_submit` (`result`, `filled`), `flyer_submit` (`kind`, `result`, `filled`), `inquiry_sent` (`kind`), `forum_post` (`kind`, `category`, `photos`), `catch_logged` (`species`, `origin`, `photo`), `club_created` (`state`), `club_action` (`action`), `shop_action` (`action`), `listing_added` (`kind`), `claim_sent` (`kind`). `login_prompt` (`reason`) against `login` (`method`) and `login_dismiss` |
| Does it match the admin page? | Each count on `/admin` has an event: signups `sign_up` (`method`, new people only; `login` also fires for returning ones), forum posts `forum_post`, Fly Board posts `photo_submit` and `flyer_submit`, trout logged `catch_logged` with `origin` `trout_map`, clubs started `club_created`, calendar dates `trip_posted`. Analytics counts tries from browsers that allow it, the admin page counts what was saved, so the numbers run close but not equal |
| What do shops, guides and publishers get? | `listing_open`, `contact_click` (`method`, `listing`, `kind`), `listing_filter` (`state`, `kind`), `news_click` (`headline`, `origin`), `share` (`content_type`, `method`) |
| What's broken? | `request_failed` (`endpoint`, `status`), `site_error` (`error`, `at`) |
| River Watch | `stocking_map`, `dam_schedule`, `to_flyfisher`, `partner_click`, `subscribe_click`, `column_click` (`link`) |

In GA4: turn off "Page changes based on browser history events" under Enhanced measurement (the app reports its own screens, without club IDs). A parameter shows in reports only after it is registered under Admin, Custom definitions (50 event-scoped dimensions at most), and only from that day on. Register as event-scoped dimensions: `site`, `tool`, `area`, `link`, `percent`, `results`, `match`, `water`, `county`, `state`, `filter`, `choice`, `action`, `field`, `river`, `water_type`, `food`, `fly`, `outcome`, `origin`, `species`, `topic`, `result`, `reason`, `form`, `kind`, `category`, `filled`, `method`, `listing`, `headline`, `content_type`, `endpoint`, `status`, `error`, `at`. As metrics: `seconds`, `source_count`. As a user-scoped dimension: `signed_in`. Mark as key events: `contact_click`, `login`, `planner_question`, `catch_logged`, `photo_submit`, `flyer_submit`, `inquiry_sent`, `forum_post`, `club_created`, `sign_up`, `trip_posted`.

## Admin page

`/admin` (`lib/admin.js`, `public/admin.js`) shows daily visitors, top pages, visitors' states and towns, and signups for the last 30 days, counts forum posts, Fly Board posts, trout logged, clubs started and dates added to club calendars, and lists everyone who has signed up with how much each has posted. The admin's own account is in none of it. The page is an empty shell; `/api/admin` sends the numbers only to a Google sign-in listed in `ADMIN_EMAILS`, who also gets an Admin link in the menu. Visitors are counted by the site (`lib/visits.js`, `public/visit.js`), not read from Google Analytics: each device once a day, Central time, bots and the admin left out (signed in, on any device that has opened this page, or on the home internet saved with the button there, kept as a keyed hash in `home_net`), and only the day's total is stored. Page opens are counted the same way in `page_views`: one total for each page and day, a club's pages without its ID. Places come from the location headers Vercel adds to each request and are kept as one total for each town and day in `visit_places`. The two won't match exactly, since Analytics also leaves out Edward's home internet and is blocked by some browsers.

## People on the site now

When someone comes on, an angler appears at the start of the links above the home page logo, casts, and the unfurling line uncovers how many people have the site open; then it fades out (`lib/live.js`, `public/live.js`, `public/cast.js`). `SHOW` in `public/cast.js` keeps it there all the time ("always") or takes it off ("off"). Every page in view sends a random device id about once a minute (every 20 seconds on the home page); a device not heard from for two and a half minutes no longer counts, and its row is deleted by the next one that checks in. Bots are left out, and test copies of the site show the number without adding to it. Unlike the daily count, the admin is included.

## River Watch

`/river-watch/<edition>` is a partner-ready local page from the same stocking and dam data as the rest of the site. An edition is an entry in `data/river-watch.json`: counties, days ahead, partner links and which modules are on. `draft: true` marks the page as a draft and keeps it out of search engines; it isn't in the menus or the sitemap. Column needs a link to show; photos and catches are reserved names, not built yet.

## Deploy on Vercel

1. Import this repo in Vercel. `vercel.json` sets the build (`npm run build`) and the output directory (`public`).
2. In the project, open Storage, create a Supabase database, and connect it to the project. This sets `POSTGRES_URL`. With a Supabase project you already have, add its transaction pooler connection string as `POSTGRES_URL` under Environment Variables instead.
3. Optional Google sign-in, so a name can follow someone across devices. Skip this and the site works with saved names alone. In Google Cloud Console, open APIs & Services, set up the OAuth consent screen (External), then Credentials, Create credentials, OAuth client ID, type Web application. Under Authorized JavaScript origins add the site's URL (for example `https://angler-club.vercel.app`; add `http://localhost:3999` to try it locally). Copy the Client ID into `GOOGLE_CLIENT_ID` under Environment Variables. No client secret is needed. While the consent screen is in Testing, only listed test users can sign in; publish it to open it to anyone. Without it, the Google button simply doesn't appear.
4. For the trip planner, add `ANTHROPIC_API_KEY` (from the Claude Console) under Environment Variables. `PLANNER_MODEL` optionally overrides the model (default `claude-sonnet-5-5`).
5. Redeploy, then open `/api/health`. It should return `{"ok":true,"clubs":0}`.

Supabase pauses free projects after a week without traffic, and the site then fails with "tenant/user ... not found". `vercel.json` runs a daily cron against `/api/health` to keep it awake. If it does pause, restore the project in the Supabase dashboard.

## Run the tests

The tests run every API route against a local Postgres:

```bash
PGTEST="-h localhost -p 5432 -U postgres -d anglers_test" npm test
```

`tests/dev-server.mjs` serves the site and the API locally (with `TEST_GOOGLE=1` it also stands in for Google: `tests/google-test.mjs` makes the signing key and `/test/google-token` hands out test ID tokens) against the same database. Use it for clicking through the page. To try the trip planner without an API key, run `tests/mock-anthropic.mjs` and start the dev server with `ANTHROPIC_API_KEY=test ANTHROPIC_BASE_URL=http://localhost:4999`.

`data/flypicker.json` and `lib/fp-engine.cjs` are generated by `npm run build` from the embedded Fly Picker; `data/stocking-tn.json` and `data/stocking-ga.json` are the stocking schedules both the Stocking tab and the trip planner read (for Georgia the planner is told the sheet has no dates and links WRD's weekly stocking report; it isn't given the reported dates).

## Shops and guides

`/stocking`, `/picker` and `/trout` are the app, but each is its own file with its own title, description, canonical address and plain text, made from `public/index.html` by `scripts/tool-pages.mjs` during the build (not kept in git). `/stocking/tennessee`, `/stocking/north-carolina` and `/stocking/georgia` (`lib/stocking-pages.js`) list the same stocking data in plain text by county. `lib/indexnow.js` tells Bing when a stocking or river page changes (after the daily Georgia read) and when a shop posts a report; its public key is the `.txt` file named for it in `public/`. When Georgia's weekly report can't be read, `/api/stocking?state=GA` says which step failed in `run.why`, and the full reason is in the log.

`/shops` and `/guides` are one page with a drawn map and a toggle (`lib/outfitters.js`, `public/outfitters.js`). The directory is `data/outfitters.json`: independent fly shops and guides from Nashville and Chattanooga to Knoxville, western North Carolina and North Georgia, no chains. It is the starting list. The site admin (a Google sign-in listed in `ADMIN_EMAILS`) gets Add and Remove buttons on the page and in the map popups; those changes are kept in the `listings` table (`lib/listings.js`) and win over the file. Shops and guides with their own page on the site come from the database and are listed first. The map is the site's own drawing, shared with the three stocking maps, with no outside map service: `scripts/make_shop_map.py` writes `data/map-base.json` from Natural Earth (public domain), and `npm run build` joins it with `src/pan-zoom.js` and `src/drawn-map.js` into `public/drawn-map.js`. Pins that would overlap gather into a number; tapping it zooms in.

"Is this your shop?" (`lib/claims.js`, `public/claim.js`) is on every directory line and on a shop page the admin made that nobody runs yet. It needs a Google sign-in and takes a name, role and phone number into `shop_claims`; only the site admin is sent them, on My shop (`/my-shop`), with Approve and Decline, and a count shows in the admin's menu. Approving a directory line makes a page from it with that person as owner; the page's `listing` column holds the line's name and keeps the line off the lists. Someone who already made a guide page keeps it and the line gives way to it. Declining deletes the name, role and phone number. The site sends no email: the address shown for questions is `CONTACT` in `lib/brand.js` (typed again in `src/shops-ui.js`).

The grouse map is shared by link, not public: `scripts/lock_grouse.mjs` seals it into `data/grouse-sealed.json`, and `lib/grouse.js` opens it for `/grouse?key=…`. Run that script with no key to change the link. It takes its look (print, plaque, tweed, Libre Caslon) from `scripts/sync_grouse.py`, so rerunning it after the report changes keeps the design.

## News

`/news` (`lib/news.js`) is one page of headlines and links. Feeds, columns and links are in `data/news.json`; the feeds are read about once an hour and one that is down is skipped. The admin can add a headline on the page, and the newest one becomes the top story.
