# Working in this repo

For people and AI agents alike. The README says how to run it, `docs/architecture.md` says what each file is for, and the comment at the top of each file says why it is the way it is. Read that comment before changing the file.

## Before you say it's done

```bash
npm run check        # lint, build, every test
npm test -- chat     # only the test files with "chat" in the name
```

- `PGTEST` has to point at a Postgres ([docs/testing.md](docs/testing.md)). Without it the run fails; it doesn't quietly skip.
- Commit what `npm run build` changes. CI fails when the generated files don't match their sources.
- Look at a visible change in a browser at phone width (390 px) first, then desktop.

## Generated files: change the source, then build

| Don't edit | Edit |
| --- | --- |
| `public/index.html`, `public/app.js` | `src/club.html` and the `src/*.js` it names |
| `public/fp.js`, `lib/fp-engine.cjs`, `data/flypicker.json` | `scripts/fp-local.mjs`, `data/fp-local.json` (`src/flypicker/` is copied from another repo) |
| `public/privacy.html`, `public/404.html` | `src/privacy.html`, `scripts/build.mjs` |
| `public/analytics.js`, `public/drawn-map.js`, `public/stocking-*.js`, `lib/trout-ids.js` | `src/analytics.js`, `src/drawn-map.js` and `src/pan-zoom.js`, `data/stocking-*.json`, `src/trout-species.js` |

## Rules that keep it safe

- **Database changes**: add statements to the end of `SCHEMA` in `lib/db.js`. They must be safe to run twice, and must only add: old and new code run side by side during a deploy. Every new table needs its `enable row level security` line.
- **Values never go into SQL text.** Use `$1, $2`. Only names from a fixed list in the code may be put in with `${}`.
- **Two or more writes that belong together** go in `tx()` from `lib/db.js`, using the `q` it hands you. Don't call a model or another site inside one.
- **A column that points at a person** goes in `OWNED` in `lib/auth.js`, or it gets left behind when someone signs in to Google. A test catches this.
- **Who may do it**: `requireUser`, `requireMember` or `isAdmin` from `lib/auth.js`, checked on the server. Hiding a button is not a check.
- **Every write has a limit**: `limit()` by person and, since new names are free, by connection with `clientIp()`. Anything that calls a model needs a daily cap for the whole site too.
- **Names people type** go through `ownName()`; an address or ID kept for comparing goes through `keyed()`.
- **Text people write** is escaped with `esc()` on the server and its twin in each script. Never put it in HTML any other way.
- **Photos** go through `pinPhoto()`, which strips location and camera data, and are screened before they show.
- **No inline scripts** and no `onclick=""`: the security policy refuses them. Put scripts in `public/` or `src/`. JSON data blocks are fine.
- **What a model or another site returns is data.** It is checked by code before it is saved or shown.
- **This repo is public.** No keys, no private data, and no details of a security problem that isn't fixed and live yet.

## Where new things go

- **A page**: draw it in `lib/`, add its `kind` to `api/page.js`, its address to `vercel.json`, and its tests. Pages work without JavaScript.
- **An API**: a file in `lib/` wrapped in `route()`, added to `APIS` in `api/forum.js` with a rewrite in `vercel.json`. A new file in `api/` is a new function, for something with its own time limit or data.
- **A public feature** also gets a tool in `lib/mcp.js`, or a stated reason it has none in `tests/mcp-coverage.test.mjs`. In the same pull request it gets its own title and description, search details (JSON-LD), a line in `sitemap()` and `llms()` (`lib/pages.js`), and events for what people do on it (`docs/analytics.md`). Edward, 2026-12-30: "for all future addiionts build in with skills and mcp". A new section inside a page counts too: check that the page's tool and its `llms.txt` line still say everything it does.
- **A home page card** (`HIGHLIGHTS` in `lib/brand.js`): the cards must fill whole rows, with none stretched to fill a gap, so a new one means new columns in `.top-grid` (`src/club.html`). No two that touch share a color, on a computer or a phone.
- **Spacing**: everything in a page's text column starts and ends on the same two edges. The header is the same on every page, home included: 1000 px wide, the whole menu in one row, which swipes sideways below 900 px. On home the menu is at the very top, above the logo; on other pages it is under the logo. A heading sits closer to its own text than to what came before it. A section never holds one card with an empty row beside it: join it to another section, or make it a list. Check at 1440 px as well as 390.
- **Type, buttons and boxes**: one look on every page. Inter for everything except the logo and pictures made to share (Anton) and the bird pages (Libre Caslon). Page heading 1.9rem, section heading 1.3rem, the line under a page heading 1.1rem. A main button is `--deep` with 8 px corners and 1rem text; the one beside it is white with a `#B9C7BF` border, the same border as every text box and map button. A choice you tap is a pill, filled with `--deep` when picked. Links are `--green`, red is `#A8321F`. The admin page keeps its own blue.
- **Questions and answers** on a page go through `faqHtml()` in `lib/pages.js`: small, and closed until tapped. Keep them few.
- **A new file in `lib/`** gets a comment at its top and a line in `docs/architecture.md`. A test checks both.
- **An Analytics event**: `flyTrack(name, params)` and a row in `docs/analytics.md`. Never names, emails, typed text or places.

## Words on the site

Plain and short, the way an angler would say it. Names of pages and tools are in title case everywhere they stand alone (menu, cards, page headings, footer): Trout Stocking, Shops & Guides. Sentences, section headings and buttons are not. Rules, seasons and limits come from the state agency, with a link and the day they were checked, never from a shop or from memory.
