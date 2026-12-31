# Tests

`npm test` runs every `tests/*.test.mjs`, several at once, each on an empty database of its own that is dropped afterward. They call the real route handlers against a real Postgres, so the SQL, the limits and the permissions are what gets tested.

```bash
export PGTEST="-h localhost -p 5432 -U postgres -d postgres"   # psql flags; the user must be able to create databases
npm test                    # all of them
npm test -- chat forum      # only files with these words in the name
npm test -- --no-db         # only the ones that need no database
```

No Postgres at hand: `docker run -d -p 5432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17`.

GitHub runs lint, the build and all of the tests on every pull request and on main (`.github/workflows/check.yml`).

Tests that guard the structure itself:

| Test | Fails when |
| --- | --- |
| `database` | a table is open to the public API, the table list can't run twice or drops something, or a column that belongs to a person isn't handled when they sign in |
| `csp` | a page holds a script the security policy would refuse |
| `deploy` | a function reads a data file `vercel.json` doesn't pack with it |
| `mcp-coverage` | a public page has no MCP tool and no reason for that, or one with a tool is missing from the sitemap or `llms.txt` |
| `events` | a tracked action has no plain words on the admin page or no line in `docs/analytics.md` |
| `docs` | a file in `lib/`, `api/` or the settings isn't in the docs, or a link in them is broken |

## A local copy

`tests/dev-server.mjs` serves the site and the API locally (with `TEST_GOOGLE=1` it also stands in for Google: `tests/google-test.mjs` makes the signing key and `/test/google-token` hands out test ID tokens) against the same database. Use it for clicking through the page. To try the trip planner without an API key, run `tests/mock-anthropic.mjs` and start the dev server with `ANTHROPIC_API_KEY=test ANTHROPIC_BASE_URL=http://localhost:4999`.

`npm run dev` serves the pages with the rewrites and headers from `vercel.json`, so an address or a security policy that is wrong there is wrong here too.
