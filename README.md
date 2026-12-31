# Tennessee Valley Angler

The code behind [tvangler.com](https://tvangler.com): trout stocking maps, a fly picker, an AI trip planner, a forum, a photo board, river reports from fly shops and hunting season pages for Tennessee, western North Carolina and North Georgia.

It is plain JavaScript on Node 22, with no framework and two runtime dependencies (`postgres`, and `sharp` for photo sizes). Vercel serves the pages and functions, Supabase Postgres holds the data, and Claude answers the trip planner and screens photos.

## Start here

```bash
npm ci
npm run build                     # makes public/index.html and the other generated files from src/, lib/ and data/
export PGTEST="-h localhost -p 5432 -U postgres -d postgres"    # psql flags for a Postgres you can create databases on
npm run check                     # lint, build and every test, about 30 seconds
```

To click around locally, make an empty database and run `PGTEST="-h localhost -p 5432 -U postgres -d tva_dev" TEST_GOOGLE=1 npm run dev`, then open <http://localhost:3999>. It needs no keys: Google sign-in is stood in for, and `tests/mock-anthropic.mjs` stands in for Claude ([how](docs/testing.md)).

## Find your way

| To | Read |
| --- | --- |
| Change anything (people and AI agents) | [AGENTS.md](AGENTS.md): the rules, and where new things go |
| See how it fits together, and what each file is for | [docs/architecture.md](docs/architecture.md) |
| Learn a feature's rules and reasons | [docs/features.md](docs/features.md) |
| Run or write tests | [docs/testing.md](docs/testing.md) |
| Deploy, or set up a new copy | [docs/deploy.md](docs/deploy.md), [.env.example](.env.example) |
| Work on search, structured data or the MCP server | [docs/discoverability.md](docs/discoverability.md) |
| Track something new | [docs/analytics.md](docs/analytics.md) |
| Understand the security model, or report a problem | [SECURITY.md](SECURITY.md) |
