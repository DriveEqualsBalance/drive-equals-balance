# Drive Equals Balance members API (Go)

The Go server owns all of `/api/*`. Sign-in itself is Neon Auth (magic link and Google, see `docs/neon-auth-setup.md`): Go no longer handles passwords or sets cookies, and identifies members only by a Neon Auth JWT in `Authorization: Bearer` (see Security below). The contract is [`docs/specs/members-api.md`](../docs/specs/members-api.md); the design background is in `docs/specs/members-platform.md`. In development, Next (`:3000`) proxies `/api/*` to this server (`:8080`), so the browser sees one origin.

Go 1.27: `go.mod` says `go 1.27` and `toolchain go1.27.5`. An older local Go downloads that toolchain automatically (`GOTOOLCHAIN=auto`, the default).

## Prerequisites

Postgres 16, local, no Docker. On a Mac:

```sh
brew install postgresql@16 && brew services start postgresql@16
createdb deb_dev          # the development database (DATABASE_URL's default)
```

The defaults connect to `localhost:5432` as your OS user with no password. Tests create and drop their own databases on the same server.

## Run

```sh
cd backend
go run . migrate          # apply pending migrations to DATABASE_URL (run after every pull that adds one)
go run .                  # real server on :8080 (refuses to start while a migration is pending; seeds content in development if empty)
go run . -stub            # fixtures only, no database, on :8090: for frontend work
go run . seed             # re-seed the content catalogue (upsert by slug)
go run . seed-quiz        # upsert the Pass Plan quiz bank (internal/quiz/bank) and drop removed questions
go run . seed-theory      # upsert the theory test bank (internal/theory/bank) and drop removed questions
go run . invite a@b.com   # add an address to the invite list (SIGNUP_MODE=invite)
go run . preview-mail     # render every email to HTML + text files and print the folder (no database, nothing sent)
go test -race ./...       # all tests, against local Postgres (TEST_DATABASE_URL)
```

`npm run dev` at the repo root starts Next and the API together (`dev:api` runs `go run . migrate && go run . seed-quiz && go run . seed-theory && go run .`, as a deploy does, so a fresh database has its quiz and theory questions). `npm run test:api` runs `go vet` and `go test -race ./...`.

The server never changes the schema itself: only `go run . migrate` does. Each migration runs in its own transaction, is recorded in `schema_migrations`, and runs under a Postgres advisory lock, so two `migrate` runs at once can't both apply it.

Emails aren't sent in development. They're printed to the server's stdout:

```
[dev-mail] to=rider@example.com kind=account_deleted subject="Your account was deleted"
```

To start again with an empty database: `dropdb deb_dev && createdb deb_dev && go run . migrate`.

## Tests

`go test ./...` needs Postgres. `TestMain` (in `internal/server`) creates a uniquely named template database on `TEST_DATABASE_URL`'s server and migrates it with the real migrator. Each test then gets its own copy (`CREATE DATABASE … TEMPLATE …`), dropped when the test ends, and the template is dropped at the end of the run. If Postgres is unreachable, the database tests are **skipped** with the reason, unless `CI` is set, in which case they fail. `TestConcurrentMailQuotaAllowsExactlyTheRest` fires parallel sends at the per-address mail quota; run the tests with `-race`. Member tokens in tests come from `internal/neonauth/neonauthtest`, a fake Neon Auth branch (JWKS over `httptest`).

## Emails

Each email is built in `internal/mail/templates.go` as parts: subject, heading, paragraphs, an optional code, button and links, and small print. The HTML (`internal/mail/layout.html`, one layout for all of them) and the plain text are both generated from those parts, and Resend sends both. The layout uses the site's colours (tarmac page, asphalt card, chalk text, signal button) with tables and inline styles, because mail apps ignore most CSS. It declares a dark colour scheme so apps that support that don't invert it. The logo is `PUBLIC_ORIGIN/apple-touch-icon.png`, so in production it loads from the live site.

To change wording, edit the builder. To change the look, edit `layout.html`. Then run `go run . preview-mail` and open the `index.html` it prints (the logo loads from `PUBLIC_ORIGIN`, so keep `npm run dev` running).

## Changing the schema

1. Edit `ent/schema/*.go`.
2. `go generate ./ent` regenerates the ent code in `ent/`.
3. `go run ./cmd/migrategen <short_name>` writes the next migration to `migrations/` (Atlas format, `<timestamp>_<name>.sql`) and updates `migrations/atlas.sum`. It replays the existing migrations on scratch databases (made on `MIGRATE_DEV_URL`, by default the local server, and dropped afterwards) and diffs them against the schema. It writes nothing if the schema hasn't changed. ent's diff never drops a table, so migrategen also adds a `DROP TABLE` for any table the existing migrations made that `ent/schema` no longer has; review those lines with care.
4. Read the SQL, then commit the schema, the generated code and the migration together. Never edit a migration that has been applied anywhere: add a new one. `go run . migrate` refuses files that don't match `atlas.sum`.

## Configuration

Everything comes from the environment, and the development defaults need no setup. To change values, copy `.env.example` to `.env.local` (gitignored). The server reads it at startup and logs how many settings it loaded. A variable already set in the environment wins over the file, and hosts such as Vercel set real environment variables, so the file is for local development only.

| Variable | Default (development) | Notes |
|---|---|---|
| `APP_ENV` | `development` | `development`, `staging` or `production`. Outside development the server **refuses to start** if: `DATABASE_URL` is unset or allows plaintext (see below); `PUBLIC_ORIGIN` isn't https; `COOKIE_SECURE` isn't true; `NEON_AUTH_BASE_URL` is set but isn't https; `MAIL_MODE=console`; or `SERVER_SECRET` is missing. |
| `PORT` | `8080` | Also `-port`. The stub defaults to 8090 (`STUB_PORT` or `-port`). |
| `PUBLIC_ORIGIN` | `http://localhost:3000` | The exact `Origin` required on POST, PUT, PATCH and DELETE (otherwise 403 `bad_origin`). Also the base of email links; the `Host` header is never used. |
| `DATABASE_URL` | `postgres://localhost:5432/deb_dev?sslmode=disable` | Postgres (pgx). No default outside development: it **must be set** and use `sslmode=require`, `verify-ca` or `verify-full`, or the server refuses to start. Logs show only its host and database. |
| `TEST_DATABASE_URL` | `postgres://localhost:5432/postgres?sslmode=disable` | Tests only: the server (and a database on it to connect to) where test databases are created and dropped. |
| `MIGRATE_DEV_URL` | same as `TEST_DATABASE_URL` | `cmd/migrategen` only: where its scratch database is created. |
| `NEON_AUTH_BASE_URL` | — | **Required to serve** (`go run .`), in every environment; `migrate`, `seed`, `invite`, `preview-mail` and `-stub` run without it, so the Vercel build's `migrate` step doesn't need it. The branch's Auth URL from the Neon console; when set, its format is checked on every command. Tokens are accepted only if signed by a key from `<this URL>/.well-known/jwks.json` with `iss` and `aud` equal to its origin, so a token from another branch is refused. https outside development. |
| `NEON_API_KEY`, `NEON_PROJECT_ID` | — | Optional. A **project-scoped** Neon API key and the project id: `DELETE /api/account/data` uses them to delete the member's Neon user. With either missing, the server logs at startup that account deletion is disabled and that route answers 503 before deleting anything. With both set, serving requires `NEON_AUTH_BASE_URL`'s host to start with the `ep-…` endpoint id (the branch is found from it); `migrate` doesn't check it. The key is never logged. |
| `NEON_API_URL` | `https://console.neon.tech/api/v2` | Neon's management API. https outside development (checked only when serving). |
| `COOKIE_SECURE` | `false` (`true` elsewhere) | A secure deployment: sends HSTS. (The API sets no cookies.) |
| `MAIL_MODE` | `console` | `console` prints each email as a `[dev-mail]` line (codes and links included). `resend` sends through Resend's API and is required outside development. |
| `MAIL_ASSET_ORIGIN` | `PUBLIC_ORIGIN` | Where email images (the logo) load from. On previews `PUBLIC_ORIGIN` is the branch URL, which Vercel Deployment Protection hides from mail apps' image proxies, so set it to the production site there. https outside development. |
| `MAIL_FROM` | — | With `resend`: the From address, e.g. `Drive Equals Balance <no-reply@your-domain>`, on a domain verified in Resend. |
| `RESEND_API_KEY` | — | With `resend`: a **sending-only** API key. A send failure is logged (status and Resend's message, never the key or recipient) and the response doesn't change. |
| `SIGNUP_MODE` | `open` | `invite` restricts sign-up to the invite list (`go run . invite <email>`). Enforced by the Neon `user.before_create` webhook (subscribe it on the branch only in invite mode). |
| `TRUST_PROXY` | `true` in development | Take the client IP from `X-Forwarded-For`. Turn it on only behind our own proxy. |
| `SERVER_SECRET` | dev placeholder | Required outside development (32+ bytes). Keys for the mail quota and audit IP hashes are derived from it. |

## Layout

```
main.go, real.go            flags and subcommands (migrate, seed, invite), HTTP server with graceful shutdown, request log
ent/schema/                 the database schema (ent); everything else in ent/ is generated (go generate ./ent)
migrations/                 versioned SQL migrations generated from ent/schema, embedded in the binary
cmd/migrategen/             writes the next migration (go run ./cmd/migrategen <name>)
internal/api/               shared by the real server and the stub:
  routes.go                 THE route table and the Endpoints interface (one method per route)
  public_routes.go          the public allowlist, with a reason for each entry (NewRouter panics if it disagrees with the table)
  router.go                 deny-by-default middleware: headers + no-store, path guard, Origin + JSON checks,
                            identity resolve, per-route Session / Cron check, 401-or-404 catch-all
  context.go, respond.go, shapes.go
internal/neonauth/          Neon Auth JWT and webhook-signature verification against the branch's JWKS
internal/server/            the real handlers (Postgres via ent), identity.go (Bearer token -> member), mail quota, audit, seed, cleanup
internal/stub/              fixtures for every route (go run . -stub)
internal/db/                Postgres open (pgx pool), Migrate, Pending/CheckUpToDate
internal/content/           tiers, CanAccess, the seeded catalogue, Markdown -> sanitised HTML
internal/quiz/              the Pass Plan quiz bank (bank/*.json, written with the right answer first), drawing, shuffling and pass marks
internal/mail/              Mailer interface; Resend, console and in-memory (tests) mailers; email builders and HTML layout
internal/config/            env parsing and the production guard
```

**Adding a route:** add a method to `api.Endpoints` and a row to `api.Routes`. The compiler then makes both the real server and the stub implement it. Routes need a signed-in member by default. Making one public also needs a row in `public_routes.go` and a reviewer's sign-off. Nothing else may call `Handle`/`HandleFunc`; a test checks this.

## Security behaviour, in brief

- **Deny by default.** A route needs a signed-in member unless it's in the allowlist (`GET /api/health`, `GET /api/me`). Unknown routes give 401 when anonymous and 404 when signed in. Any path with percent-encoding, `//`, `\`, or a `.`/`..` segment gets 400 before routing. `CurrentUser` fails closed.
- **Identity.** The only credential is exactly one `Authorization: Bearer <jwt>` header (scheme in any case, one token). The JWT must be EdDSA, signed by a key in the branch's JWKS, with `iss` and `aud` equal to `NEON_AUTH_BASE_URL`'s origin and an unexpired `exp`; `sub` is the member's id. (`iat` is when the token was minted, and every refresh re-mints it, so it is not a sign-in time: `/api/me` returns `reauthUntil: null` until a later change reads the real sign-in time from Neon.) Anything else is simply signed out. Cookies are ignored and the API sets none. Members are keyed by the Neon user id: Go reads `neon_auth."user"` (one query, `neonUser`) and never writes to it. A Neon user's first verified request (any session route, or `/api/me` when they are in `neon_auth."user"`) makes their `member` row, the `member` entitlement and a `signed_up` audit row, exactly once even when requests race (`ensureMember`). `/api/me` is `{user: null}` for a token whose user isn't in `neon_auth."user"`. The password, verification, throttle and step-up code and tables are gone; Neon Auth handles sign-in, names and sessions.
- **Mail quota.** At most 5 emails per address per hour (an HMAC of the address, in Postgres).
- **Audit.** Security events go to `audit_log` with an HMAC'd IP and are kept for 12 months. An hourly cleanup purges old quota rows, old audit rows and Neon webhook event ids older than 24 hours (`webhook_event`).

## Stub mode

`go run . -stub` serves the whole contract from fixtures, through the same route table and middleware. Details:

- `Authorization: Bearer stub:u_demo` signs in as the demo member; any other token, or none, is no identity (`/api/me` returns `{user: null}`). Cookies are ignored. The webhook route always answers 401, `DELETE /api/account/data` resets the demo state (or answers 409 `{"reason":"reauth"}` with `X-Stub-Scenario: reauth`, 502 `{"reason":"retry"}` with `retry`), and `reauthUntil` is null. The stub refuses to start when `VERCEL_ENV` or `APP_ENV` is `production`.
- `advanced-cornering` is premium (403).
- Send `X-Stub-Scenario: <error code>` to force any contract error (`rate_limited`, `forbidden`, `invalid_token`, `unavailable`, …).

Point Next at it with `API_ORIGIN=http://localhost:8090`.

## Deploying on Vercel

The repo deploys as one Vercel project with two **Services** (Beta), set in the root `vercel.json`: `web` (Next.js, the repo root) and `api` (this folder). The project's Framework Preset must be **Services**.

- **Routing:** `/api/*` goes to `api` and everything else to `web`. Server-rendered member pages reach Go through a service binding, which sets `API_ORIGIN` at runtime.
- **Build:** the `api` build runs `go run . migrate` against that environment's `DATABASE_URL`, then builds the binary. The server refuses to start with a migration pending, so this keeps them in step. The previous deployment keeps serving until the new one is live, so migrations must be additive: add columns and tables, and drop them in a later release.
- **Cleanup:** the `cleanup` schedule calls `GET /api/internal/cleanup` hourly with `Authorization: Bearer $CRON_SECRET`. That route has its own access rule (`Cron`): no member token opens it, and without the token it answers like an unknown route. Locally, `RunCleanup`'s ticker still runs. Schedules start inactive on previews.
- **Previews:** with `VERCEL_ENV=preview`, the Origin check also accepts the deployment's own URLs (`VERCEL_URL`, `VERCEL_BRANCH_URL`), and `PUBLIC_ORIGIN` defaults to the branch URL, so email links point at the preview. Production accepts only `PUBLIC_ORIGIN`. On a preview, account deletion also refuses (503) if `NEON_AUTH_BASE_URL` resolves to the project's default (production) Neon branch.
- **Neon Auth on previews:** the `web` build runs `scripts/neon-preview-auth.mjs` first. On previews only, it sets that Neon branch's trusted domain and webhook (`https://$VERCEL_BRANCH_URL/api/webhooks/neon`, with Vercel's protection-bypass token as a query parameter, since Neon webhooks can't send headers). The webhook route's Origin exemption matches method and path, so the query string doesn't matter, and the request log prints only the path. It never fails the build. See `docs/neon-auth-setup.md` section 9.

The `web` service needs `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET` (32+ characters, at build time too); on previews its build also reads `NEON_API_KEY`, `NEON_PROJECT_ID`, `SIGNUP_MODE` and Vercel's `VERCEL_AUTOMATION_BYPASS_SECRET`.

Environment variables for `api`. They're needed at build time too, because the build runs `migrate`, which validates the whole config:

| Variable | Production | Preview |
|---|---|---|
| `APP_ENV` | `production` | `staging` |
| `PUBLIC_ORIGIN` | `https://www.driveequalsbalance.com` | leave unset (the branch URL) |
| `DATABASE_URL` | from the Neon integration (pooled), `sslmode=require`; `migrate` uses it too, `DATABASE_URL_UNPOOLED` isn't read | that preview's Neon branch |
| `NEON_AUTH_BASE_URL` | the production branch's Auth URL | that preview's branch Auth URL |
| `NEON_API_KEY`, `NEON_PROJECT_ID` | project-scoped key (sensitive), project id | the same |
| `SERVER_SECRET` | 32+ random bytes, sensitive | a different value |
| `CRON_SECRET` | 16+ random characters, sensitive | any value |
| `MAIL_MODE`, `MAIL_FROM`, `RESEND_API_KEY` | `resend`, your address, a sending key | the same |
| `SIGNUP_MODE` | `open` or `invite` | the same (the preview build reads it too) |
| `MAIL_ASSET_ORIGIN` | leave unset (`PUBLIC_ORIGIN`) | `https://www.driveequalsbalance.com` |
| `TRUST_PROXY` | `true` | `true` |

## Not built yet

Stream and R2 media (items report `media.available: false`), data export, Stripe and hosting. See the spec.
