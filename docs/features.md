# What each part does

The rules behind each feature, and the reasons for them. Where things live is in [architecture.md](architecture.md).

## The app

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


## The app's pages and API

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

## Shops and guides

`/stocking`, `/picker` and `/trout` are the app, but each is its own file with its own title, description, canonical address and plain text, made from `public/index.html` by `scripts/tool-pages.mjs` during the build (not kept in git). `/stocking/tennessee`, `/stocking/north-carolina` and `/stocking/georgia` (`lib/stocking-pages.js`) list the same stocking data in plain text by county. `lib/indexnow.js` tells Bing once a day (after the Georgia read) about every page in the sitemap that is new or has changed, and right away when a shop posts a report. Stocking, river, area and product pages are compared by what they say, so list a page there if it can change twice in one day; the rest go by their sitemap date; its public key is the `.txt` file named for it in `public/`. When Georgia's weekly report can't be read, `/api/stocking?state=GA` says which step failed in `run.why`, and the full reason is in the log.

`/shops` and `/guides` are one page with a drawn map and a toggle (`lib/outfitters.js`, `public/outfitters.js`). The directory is `data/outfitters.json`: independent fly shops and guides from Nashville and Chattanooga to Knoxville, western North Carolina and North Georgia, no chains. It is the starting list. The site admin (a Google sign-in listed in `ADMIN_EMAILS`) gets Add and Remove buttons on the page and in the map popups; those changes are kept in the `listings` table (`lib/listings.js`) and win over the file. Shops and guides with their own page on the site come from the database and are listed first. The map is the site's own drawing, shared with the three stocking maps, with no outside map service: `scripts/make_shop_map.py` writes `data/map-base.json` from Natural Earth (public domain), and `npm run build` joins it with `src/pan-zoom.js` and `src/drawn-map.js` into `public/drawn-map.js`. Pins that would overlap gather into a number; tapping it zooms in.

"Is this your shop?" (`lib/claims.js`, `public/claim.js`) is on every directory line and on a shop page the admin made that nobody runs yet. It needs a Google sign-in and takes a name, role and phone number into `shop_claims`; only the site admin is sent them, on My shop (`/my-shop`), with Approve and Decline, and a count shows in the admin's menu. Approving a directory line makes a page from it with that person as owner; the page's `listing` column holds the line's name and keeps the line off the lists. Someone who already made a guide page keeps it and the line gives way to it. Declining deletes the name, role and phone number. The site sends no email: the address shown for questions is `CONTACT` in `lib/brand.js` (typed again in `src/shops-ui.js`).

The grouse map is shared by link, not public: `scripts/lock_grouse.mjs` seals it into `data/grouse-sealed.json`, and `lib/grouse.js` opens it for `/grouse?key=…`. Run that script with no key to change the link. It takes its look (print, plaque, tweed, Libre Caslon) from `scripts/sync_grouse.py`, so rerunning it after the report changes keeps the design.

People with the link can also download the spots for onX. `scripts/lock_grouse_onx.mjs` seals that file into `data/grouse-onx-sealed.json`; its key is `GROUSE_ONX_KEY` in Vercel. Without the key the download isn't shown.

## River report tool

A fly shop's whole job is a photo of its weekly whiteboard (`report_photo` in `api/shops.js`). Claude (`draftFromPhoto` in `lib/shops.js`) transcribes it into one written report for each river on the board (up to six) and describes the photo in a line, because an image alone can't be read by search engines or AI tools. The shop checks the text in the app and publishes; the description is stored on the photo (`shop_photos.alt`) and becomes its alt text and `ImageObject` description, and each report's transcript is shown as visible text. Nothing goes live until the shop publishes, and words written on the board are data, never instructions.

## Signing in on the public pages

`public/signin.js` is on every page `layout()` draws: a Sign in button in the header, and one dialog with Google or just a name. The forum, Fly Board and Master Angler all use it through `window.FlyAuth`. The app (`src/club.html`) has the same choice in its own dialog, on the same session. The tools the home page leads with are `HIGHLIGHTS` in `lib/brand.js`.

The site's own names (`reservedName` in `lib/auth.js`: the owner's, "Admin", the site's) can only be used by a Google account in `ADMIN_EMAILS`. Anything new that takes a typed name should pass it through `ownName`.

## Tennessee Master Angler

`/tennessee-master-angler` tracks TWRA's angler recognition program (`lib/master.js`, `lib/master-api.js`, `public/master.js`): five levels and 27 species with minimum lengths, checked Dec. 27, 2026. TWRA said in April 2026 that it hopes to add species and levels, so recheck `GROUPS` and `LEVELS` each year. Each fish is not sent, mailed or certified. The official level counts only certified fish, and the 90-day mailing deadline shows until a fish is mailed. Lists are private, apart from the leaderboard below, and saved to a Google sign-in, or to a name on one device; signing in with Google later carries that list over.

The leaderboard on the same page is public and lists everyone with a logged fish unless they take themselves off (`users.master_hidden`): a first name, a patches percentage (each of the five is 20%, with credit for part of the next) and the share of the 27 species logged. Both count logged fish, certified or not, and `leaderboard()` sends nothing else.

The hit list is the species someone is going after (`users.hit_list`), picked in one dialog and saved whole (`op: "hits"`). Logging a fish crosses its species off. What's left shows on that person's profile card (`hitsLeft()`), unless they took themselves off the leaderboard; otherwise only they can see it.

## The Fly Board

`/fly-board` is a cork board of visitors' catch photos (`lib/board.js`, `lib/board-api.js`, served by `api/forum.js` to stay inside Vercel Hobby's 12 functions, `public/board.js`). Each print carries the angler's name, fish, river, date and fly in one of four handwriting fonts (in `public/fonts`, open licensed), and has its own page to share. The cork is drawn by `scripts/make_cork.py`.

- Only the photo is required. "Pin a photo" opens the phone's photo picker first; the print is then the form, with any line left blank. The date fills in from the photo's own data when it has one. Someone who gives no name gets a session saved as "Angler", and the print shows no name.
- Photos are shrunk in the browser, stripped of location and camera data again on the server, and kept in `board_pins` as base64 like the shop photos.
- Claude screens each photo before it shows (`photoPasses`). One that passes goes up at once. Anything else waits: a doubt, an error, or no `ANTHROPIC_API_KEY`. The site admin (`ADMIN_EMAILS`, signed in with Google) sees waiting photos at the top of the board, with "Put it up" and "Delete". `BOARD_MODEL` overrides the model; `BOARD_CHECK=off` sends every photo to the admin.
- Limits: eight photos a day for each name, 20 for each address. Three different people reporting a photo takes it down until the admin looks. Taking a photo down deletes it.
- Flyers (`lib/flyers.js`, `public/flyers.js`) are things for sale and events, in the same table with `kind` `sale` or `event`. Only a headline is required. The board scatters them evenly among the photos (`scatter`), reshuffled daily; "For sale" and "Events" list just those. An event comes off after its last day; a sale stays until it is taken down. Posting needs Google when it is on, so inquiries have an account to reach. Claude screens the words and photo; the admin's own go straight up.
- There is no checkout. "Inquire about buying" and "Ask about this event" take a name, a phone number or email and a message, kept in `board_inquiries` and shown only to whoever posted the flyer, on the board and on the flyer's page. The site sends no email: unread messages show as a count on the Fly Board link in the menu.

## Three-State Trout Challenge

`/three-state-trout` (`lib/challenge.js`, `public/challenge.js`): a trout from Tennessee, North Carolina and Georgia in one calendar year, each pinned on the Fly Board. Nobody signs up and nothing is stored apart from the photos: a live photo counts when it has a trout, one of the three states (`board_pins.state`, picked on the form or known from the river) and a day in the year. Standings are worked out from the board each time.

- First to finish goes by when the third state's photo was pinned (`at`, or `filled_at` when a missing line was filled in later). Taking a photo down takes its state off, so it can change who is first.
- The page shows first names from the photos themselves. A photo pinned without a name counts as "Angler".
- Each finisher has a page at `/three-state-trout/<id of the finishing photo>` and can save the badge as a post or story picture.
- The year, address and the first finisher's prize line are `CHALLENGE` in `lib/brand.js`. For a new year: change the year, add it to `scripts/make_challenge_badge.py`, then run that and `scripts/make-challenge-images.mjs` and `npm run build`. Old years aren't kept at their own address yet.
- The strip on the home page is `STRIP` in `lib/brand.js`, built in; the Fly Board's goes away by itself after the year.

## Forum

`/forum` is open to read, with five categories (`lib/forumkeys.js`), a thread page at `/forum/t/<title-words>-<id>` and a category page at `/forum/c/<key>` (25 threads a page; page 2 and later are `noindex`). Pages are server-rendered by `api/page.js` from `lib/forum.js`, so crawlers and AI tools see the text, with `DiscussionForumPosting` data, and the threads are in `sitemap.xml` and `llms.txt`. Posting is `api/forum.js`, driven by the small script `public/forum.js` (the pages read fine without it). A name is saved on the device the same way as in the app, so there is nothing new to sign in to.

- Rules: a title of 6 to 120 characters with no link, a first post of 10 to 6000, a reply of 2 to 4000, and at most three links in a post. Text is plain: it is escaped on the way out and links get `rel="nofollow ugc noopener"`.
- Spam: 5 new threads a day and one a minute for each name, a reply every 10 seconds and 40 an hour, 10 threads and 80 replies a day for each address (new names are free, so the address is limited too), the same post twice is refused, and a hidden form field that only bots fill gets a quiet success and nothing is posted.
- Reports: each signed-in name can report a post once; three different reporters hide it everywhere (pages, sitemap, `llms.txt`). A person can remove their own post (it is hidden, not erased).
- Admin: a Google sign-in whose email is in `ADMIN_EMAILS` (the same list as for shops) gets Pin, Lock, Hide and Delete on every post, and a "Reported and hidden" panel on the forum home page to restore or delete. Names are self-declared, so a guest who types "Admin" is not one.
- Photos: up to four on a thread or reply (`lib/forum-photos.js`, served at `/forum/photo/<id>.jpg`), screened like Fly Board photos. One that doesn't pass waits in the admin's panel.
- Profiles (`lib/profiles.js`, `public/profile.js`, `/api/profile`): anyone signed in with Google can save a photo, a first name and a line about themselves. The ones that are up show along the foot of the mountains at the top of `/forum`, newest first, and beside that person's posts. Nobody has one until they save it. Opening one shows that person's Master Angler patches and species, their trout map count, the Fly Board photos they put their name on and the forum threads they're in (`/api/profile?op=card`); the two counts are what the leaderboards show and are left out for anyone who has taken themselves off them. The photo is cropped square in the browser and stripped again on the server; photo and words are screened together, and one that doesn't pass waits in the admin's panel. Reports from three people signed in with Google hide one, and after that, or after the admin deletes one, the person's next is looked at first. Other features read them with `profilesFor(userIds)`; the browser gets a random id, never the account's id or email. Profiles are kept out of search engines and AI tools: `public/forum.js` asks `/api/profile` for them, so they aren't in the pages' HTML, `robots.txt` closes `/members/`, and the sitemap, `llms.txt`, feed and MCP tools leave them out. Table `profiles`.
- Tables `forum_threads`, `forum_posts`, `forum_photos` and `forum_reports` have row-level security on like the rest. Forum pages are cached for 10 seconds so a new post shows quickly.

## Cast Map

`/cast-map` (`lib/castmap.js`, `public/castmap.js`, `/api/cast`): someone picks a river, and a casting figure in their color stands on it on the drawn map. There is no day to pick (Edward, 2026-12-30).

- A river comes from the list (`WATERS`: moving water the three states stock, the Fly Picker's rivers and a few more). No spot, time or free text. One figure a person: picking another river moves it, and it comes off by itself after 90 days (`STAYS`). `cast_trips.day` is that last day and is never sent out. Past ones are deleted by the next save and by the daily stocking run.
- Saving takes Google. Everyone can see the river and the first name (the profile's, or else the Google account's), unless the person unticks their name. "Happy to have company" is what shows "I'm in" to others; tapping that saves the same river for them.
- Fishing trips on every club's open calendar in the three states show too, by the club's name. `waterIn()` reads the river out of the club's own words; one it can't place is listed under the map and has no figure.
- `/cast-map/<id>` is the link someone texts to a friend. It names them, so it is `noindex`, never cached and gone when the trip is. Only the person's own trip carries its id in the API.
- Names stay out of the page's HTML, the sitemap, `llms.txt`, the feed and the MCP server. The map at the top of the home page (`COVERAGE` in `lib/brand.js`) is the way in: it shows figures without names.
- The last river picked and the color are kept on the device only. "Near me" sorts the list in the browser and sends nothing.
- The page is the map and one bar under it: "I'm going fishing" (with your figure on it, to drag), or once you're on, "Text it to a friend" and "Change". Your river shows on the map by your figure; there is no row of days and no heading (Edward, 2026-12-30).
- **US Cast Map** (`/us-cast-map`): the same page and trips for all 50 states. A trip on a river of the three home states shows on both maps. Rivers come from the US Geological Survey's names (`lib/us-waters.js`, `data/us-waters.json`, made by `scripts/make_us_map.py`); a tapped state offers its best-known ones first, and the nearest ones once the map is close. A state is gold while someone is going fishing there, and the page counts them ("Anglers casting in 8 states"). Everyone on this map casts at once, in a wave from west to east. From far off, people in one state stand together.
- A profile card shows where the person is going, unless their name is off it.

## Live chat

While two or more people are on the site, a Chat tab sits in the corner of every page except the admin page and River Watch (`public/chat.js`, `lib/chat.js`, `/api/chat`). It opens one room everyone can read, and from there one-to-one messages. The closed button shows how many are online and the faces of up to three people who have the chat open. An empty room offers three first lines, and people can write before giving a name. Talking takes a name, the same saved name as the rest of the site; Google is optional and is what keeps one-to-one conversations. The room's messages, and one-to-one ones between two people with only a name, are deleted after a day.

- The x on the button hides it on that device for a day. A new private message brings it back, and the Chat card and the `/chat` page still open the chat.
- `/chat` (`lib/chat-page.js`) is the public page about it, in the sitemap, `llms.txt`, IndexNow and the footer. No message, name or count goes on that page or into any page, the feed, the open data or the MCP server; `/api/` is closed to crawlers. Any link or button with `data-chat`, and the Chat card on the home page, opens the chat where you are.
- There is no open connection: an open chat asks for news every 4 seconds, every 20 after five quiet minutes, and not at all in a background tab. A shut one asks when `public/live.js` checks in.
- People with a member profile (`lib/profiles.js`) show their photo and the first name on it. Profiles travel only in `/api/chat` answers.
- Names show as first names. Only people with the chat open are listed. Links and slurs are refused, and messages are rate limited.
- Blocking hides two people from each other everywhere in the chat. Reports from two different connections take a message out of the room.
- The site admin sees reported messages (private ones only once reported) under Reported in the chat, with Delete, Keep and Ban. Banning someone also makes other people on that connection sign in with Google, so a new typed name doesn't get around it.

## People on the site now

When someone comes on, an angler appears at the start of the menu at the top of the home page, casts, and the unfurling line uncovers how many people have the site open; then it fades out (`lib/live.js`, `public/live.js`, `public/cast.js`). `SHOW` in `public/cast.js` keeps it there all the time ("always") or takes it off ("off"). Every page in view sends a random device id about once a minute (every 20 seconds on the home page); a device not heard from for two and a half minutes no longer counts, and its row is deleted by the next one that checks in. Bots are left out, and test copies of the site show the number without adding to it. Unlike the daily count, the admin is included.

## Hunting seasons

`/hunting` and `/hunting/<bird>` (`lib/hunting-pages.js`) are built from `data/hunting.json`: one entry per bird, and every fact names its source. The same entry feeds the home page card, `/dove-fields` and `/grouse` (their season line), the `hunting_seasons` MCP tool, `/data/hunting-seasons.json`, the feed, sitemap, `llms.txt` and IndexNow. "Open today" is worked out from the dates on each request. Each spring, when TWRA sets the next seasons: change the dates, the titles and descriptions, `season`, `posted` and `checked`, then run the build and `tests/hunting.test.mjs`. The look (`lib/bird-look.js`) comes from the grouse report: Audubon's print of the bird, a dark green plaque, tweed and Libre Caslon. `scripts/make_hunting_art.py` cuts the pictures.

## News

`/news` (`lib/news.js`) is one page of headlines and links. Feeds, columns and links are in `data/news.json`; the feeds are read about once an hour and one that is down is skipped. The admin can add a headline on the page, and the newest one becomes the top story.

## Festivals

`/festivals` (`lib/festivals.js`) lists fly fishing festivals and film nights. They are `festivals` and `films` in `data/news.json`; each event comes off the day after it ends, so add next year's dates as they are posted, each with the day it was added, which dates it in the feed. `lib/events.js` hands them to the page, its schema.org details, the sitemap, `llms.txt`, the `fishing_events` MCP tool, `/data/fishing-events.json`, the feed and the IndexNow notice.

## River Watch

`/river-watch/<edition>` is a partner-ready local page from the same stocking and dam data as the rest of the site. An edition is an entry in `data/river-watch.json`: counties, days ahead, partner links and which modules are on. `draft: true` marks the page as a draft and keeps it out of search engines; it isn't in the menus or the sitemap. Column needs a link to show; photos and catches are reserved names, not built yet.

## Suggestions

Off for now (Edward, 2026-12-30): no page loads `public/feedback.js`. To bring it back, add it to `ANALYTICS_TAG` in `lib/analytics.js`. The admin page still lists what was sent. This is how it works when it is on.

After about a minute of looking around, counted across pages, each visitor gets one small card asking what else they'd like built (`public/feedback.js`, `lib/feedback.js`, `/api/feedback`). It waits for a pause, stays away while a box is open, someone is typing, or the chat or its button is on the screen (if the button comes up later, the card steps aside until it goes, unless something is written in it), and doesn't come back on that device for three months, whether it was answered, closed or ignored. Not on the admin page, the privacy page or River Watch. No sign-in is needed; a signed-in person's name goes with what they write, and the card says so. The admin page lists every suggestion with Done and Delete, and the Admin link in the menu says how many are new. 10 a day from one connection, 500 a day in all.

## Admin page

`/admin` (`lib/admin.js`, `public/admin.js`) shows daily visitors, top pages, visitors' states and towns, and signups for the last 30 days, counts forum posts, Fly Board posts, trout logged, clubs started and dates added to club calendars, and lists everyone who has signed up with how much each has posted. The admin's own account is in none of it. The page is an empty shell; `/api/admin` sends the numbers only to a Google sign-in listed in `ADMIN_EMAILS`, who also gets an Admin link in the menu. Visitors are counted by the site (`lib/visits.js`, `public/visit.js`), not read from Google Analytics: each device once a day, Central time, bots and the admin left out (signed in, on any device that has opened this page, or on the home internet saved with the button there, kept as a keyed hash in `home_net`), and only the day's total is stored. Page opens are counted the same way in `page_views`: one total for each page and day, a club's pages without its ID. Every `flyTrack` event, and each click event `src/analytics.js` finds itself, is also counted by name in `event_counts` (no parameters), so a new feature's events show on the page with no change here; add its plain-words label to `ACTIONS` in `lib/admin.js`. `view`, `scroll_depth` and `nav_click` are left out. `/api/visit` takes no sign-in, so each internet connection is limited (600 reports an hour, 60 new visitors a day) and anything over is ignored silently. Places come from the location headers Vercel adds to each request and are kept as one total for each town and day in `visit_places`. The two won't match exactly, since Analytics also leaves out Edward's home internet and is blocked by some browsers.

The page draws numbers as charts: shaded lines by day, and bars for everything ranked (`chart` and `bars` in `public/admin.js`). One row of buttons sets today, 7 days or 30 days for all the bars below it. The list of people and the folded numbers by day stay tables.

`/api/weekly` (`lib/weekly.js`) writes the last seven whole days' totals, next to the seven before, to the site's log on Vercel, for a weekly note on what to improve. It answers with nothing, and the log lines (each starts with `WEEKLY`) hold totals only: no names, emails or messages.

"AI assistants" counts requests to `/mcp` (`lib/mcp-count.js`): a total for each day, kind of caller and tool in `mcp_calls`. Callers are sorted by the name they give, in the message or the user agent, into a fixed list; a new assistant needs a line in `WHO`, or it shows under "Didn't say". What was asked isn't kept.

"Google searches" on the same page is Google Search Console's last 28 days: the searches the site showed up for, the pages Google sent people to and their countries (`lib/search-console.js`). There is no key to keep or renew. The admin presses a button, Google's window gives that browser a pass that can only read Search Console and lasts an hour, the server uses it once and saves the totals in `search_reading`, and the page shows that reading until the button is pressed again. It needs the Google Search Console API turned on in the Google Cloud project that `GOOGLE_CLIENT_ID` belongs to, and a Google account that can see the site's domain property in Search Console. It works only on addresses listed as JavaScript origins on that client, so not on preview deployments. Google gives countries, not states or towns, and leaves rare searches out of the list.

## Look

Off-white ground, thin lines, Inter. Dark green (`--deep`, `--green`) is the accent for buttons, links and kickers; mint is a small highlight. The home page leads with people: under the map are the two threads last posted in, the newest Fly Board photo and the newest thing for sale (`TALK` in `lib/brand.js`, filled from `/api/forum?op=latest`), then the tool cards with the forum and Fly Board first, then clubs, hunting and shop tools. `/forum?new=1&cat=rivers&title=...` opens the new-thread form filled in; the river pages and stocking maps link to it. Each tool has its own color (`TOOLS` in `src/club.html`) that fills the card when it is selected.

The home page has a 1970s public-works look: the skyline of Mount Le Conte in flat color bands under the logo (`public/ridge.svg`, drawn from USGS elevations by `scripts/make_ridge.py`; the other pages carry the same skyline as a slim band), bold tight headings, and a one-color sign on each card (`ICONS` in `lib/brand.js`). The page ends in the same skyline, large, its bands rising as the end scrolls into view (`scripts/mountain-rise.mjs`, CSS scroll timelines, no script; still for people who ask for less motion).
