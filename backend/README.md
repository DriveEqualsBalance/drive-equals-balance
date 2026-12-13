# Drive Equals Balance members API (Go)

The Go server owns all of `/api/*`, auth included. The contract is [`docs/specs/members-api.md`](../docs/specs/members-api.md); the design background is in `docs/specs/members-platform.md`. In development, Next (`:3000`) proxies `/api/*` to this server (`:8080`), so the browser sees one origin.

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
go run . invite a@b.com   # add an address to the invite list (SIGNUP_MODE=invite)
go run . preview-mail     # render every email to HTML + text files and print the folder (no database, nothing sent)
go test -race ./...       # all tests, against local Postgres (TEST_DATABASE_URL)
scripts/exit-flow.sh      # end-to-end curl check against a running server (see below)
```

`npm run dev` at the repo root starts Next and the API together (`dev:api` runs `go run . migrate && go run .`). `npm run test:api` runs `go vet` and `go test -race ./...`.

The server never changes the schema itself: only `go run . migrate` does. Each migration runs in its own transaction, is recorded in `schema_migrations`, and runs under a Postgres advisory lock, so two `migrate` runs at once can't both apply it.

Emails aren't sent in development. They're printed to the server's stdout:

```
[dev-mail] to=rider@example.com kind=verify_code subject="Your Drive Equals Balance code" code=482913
[dev-mail] to=rider@example.com kind=reset_link subject="Reset your Drive Equals Balance password" link=http://localhost:3000/reset-password/#token=…
```

To start again with an empty database: `dropdb deb_dev && createdb deb_dev && go run . migrate`.

## Tests

`go test ./...` needs Postgres. `TestMain` (in `internal/server`) creates a uniquely named template database on `TEST_DATABASE_URL`'s server and migrates it with the real migrator. Each test then gets its own copy (`CREATE DATABASE … TEMPLATE …`), dropped when the test ends, and the template is dropped at the end of the run. If Postgres is unreachable, the database tests are **skipped** with the reason, unless `CI` is set, in which case they fail. `concurrency_test.go` fires parallel requests at the throttle, single-use codes and mail quota; run it with `-race`.

## Emails

Each email is built in `internal/mail/templates.go` as parts: subject, heading, paragraphs, an optional code, button and links, and small print. The HTML (`internal/mail/layout.html`, one layout for all of them) and the plain text are both generated from those parts, and Resend sends both. The layout uses the site's colours (tarmac page, asphalt card, chalk text, signal button) with tables and inline styles, because mail apps ignore most CSS. It declares a dark colour scheme so apps that support that don't invert it. The logo is `PUBLIC_ORIGIN/apple-touch-icon.png`, so in production it loads from the live site.

To change wording, edit the builder. To change the look, edit `layout.html`. Then run `go run . preview-mail` and open the `index.html` it prints (the logo loads from `PUBLIC_ORIGIN`, so keep `npm run dev` running).

## Changing the schema

1. Edit `ent/schema/*.go`.
2. `go generate ./ent` regenerates the ent code in `ent/`.
3. `go run ./cmd/migrategen <short_name>` writes the next migration to `migrations/` (Atlas format, `<timestamp>_<name>.sql`) and updates `migrations/atlas.sum`. It replays the existing migrations on a scratch database (made on `MIGRATE_DEV_URL`, by default the local server, and dropped afterwards) and diffs them against the schema. It writes nothing if the schema hasn't changed.
4. Read the SQL, then commit the schema, the generated code and the migration together. Never edit a migration that has been applied anywhere: add a new one. `go run . migrate` refuses files that don't match `atlas.sum`.

## Configuration

Everything comes from the environment, and the development defaults need no setup. To change values, copy `.env.example` to `.env.local` (gitignored). The server reads it at startup and logs how many settings it loaded. A variable already set in the environment wins over the file, and hosts such as Vercel set real environment variables, so the file is for local development only.

| Variable | Default (development) | Notes |
|---|---|---|
| `APP_ENV` | `development` | `development`, `staging` or `production`. Outside development the server **refuses to start** if: `DATABASE_URL` is unset or allows plaintext (see below); `PUBLIC_ORIGIN` isn't https; the cookie isn't `__Host-`/`Secure`; `MAIL_MODE=console`; `SERVER_SECRET` is missing; or the argon2 parameters are below the OWASP minimum. |
| `PORT` | `8080` | Also `-port`. The stub defaults to 8090 (`STUB_PORT` or `-port`). |
| `PUBLIC_ORIGIN` | `http://localhost:3000` | The exact `Origin` required on POST, PUT, PATCH and DELETE (otherwise 403 `bad_origin`). Also the base of email links; the `Host` header is never used. |
| `DATABASE_URL` | `postgres://localhost:5432/deb_dev?sslmode=disable` | Postgres (pgx). No default outside development: it **must be set** and use `sslmode=require`, `verify-ca` or `verify-full`, or the server refuses to start. Logs show only its host and database. |
| `TEST_DATABASE_URL` | `postgres://localhost:5432/postgres?sslmode=disable` | Tests only: the server (and a database on it to connect to) where test databases are created and dropped. |
| `MIGRATE_DEV_URL` | same as `TEST_DATABASE_URL` | `cmd/migrategen` only: where its scratch database is created. |
| `SESSION_COOKIE` | `deb_session` | `__Host-deb_session` when `COOKIE_SECURE=true`. |
| `COOKIE_SECURE` | `false` (`true` elsewhere) | Adds `Secure` to both cookies, and HSTS. |
| `MAIL_MODE` | `console` | `console` prints each email as a `[dev-mail]` line (codes and links included). `resend` sends through Resend's API and is required outside development. |
| `MAIL_FROM` | — | With `resend`: the From address, e.g. `Drive Equals Balance <no-reply@your-domain>`, on a domain verified in Resend. |
| `RESEND_API_KEY` | — | With `resend`: a **sending-only** API key. A send failure is logged (status and Resend's message, never the key or recipient) and the response doesn't change. |
| `SIGNUP_MODE` | `open` | `invite`: everyone still gets 202, non-invited addresses get an "invite only" email, and verify answers 403 `signup_closed`. |
| `PASSWORD_MIN` / `PASSWORD_MAX` | `15` / `128` | Code points after NFC. |
| `ARGON2_M` / `ARGON2_T` / `ARGON2_P` | `19456` / `2` / `1` | argon2id (memory in KiB). A changed value triggers a rehash at the next sign-in. |
| `HASH_CONCURRENCY` | `4` | Hashes allowed at once (each uses `ARGON2_M` KiB). When all slots stay busy for 2 s, the server answers 429. |
| `RATE_LIMIT_PER_MINUTE` | `30` | In-process limit per IP for each public auth route. `0` turns it off. |
| `TRUST_PROXY` | `true` in development | Take the client IP from `X-Forwarded-For`. Turn it on only behind our own proxy. |
| `SERVER_SECRET` | dev placeholder | Required outside development (32+ bytes). Keys for the throttle, code hashes, mail quota and audit IP hashes are derived from it. |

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
                            session resolve, per-route Session / StepUp check, 401-or-404 catch-all
  context.go, cookies.go, respond.go, shapes.go
internal/auth/              argon2id PHC hashing (semaphore, dummy hash) and the NIST password policy + blocklist.txt
internal/server/            the real handlers (Postgres via ent), sessions, throttle and lock, mail quota, audit, seed, cleanup
internal/stub/              fixtures for every route (go run . -stub)
internal/db/                Postgres open (pgx pool), Migrate, Pending/CheckUpToDate
internal/content/           tiers, CanAccess, the seeded catalogue, Markdown -> sanitised HTML
internal/mail/              Mailer interface; Resend, console and in-memory (tests) mailers; email builders and HTML layout
internal/config/            env parsing and the production guard
scripts/exit-flow.sh        the local v1 exit-criteria flow, with curl
```

**Adding a route:** add a method to `api.Endpoints` and a row to `api.Routes`. The compiler then makes both the real server and the stub implement it. Routes need a session by default. Making one public also needs a row in `public_routes.go` and a reviewer's sign-off. Nothing else may call `Handle`/`HandleFunc`; a test checks this.

## Security behaviour, in brief

- **Deny by default.** A route needs a session unless it's in the allowlist. Unknown routes give 401 when anonymous and 404 when signed in. Any path with percent-encoding, `//`, `\`, or a `.`/`..` segment gets 400 before routing. `CurrentUser` fails closed.
- **Sessions.** A 32-byte random token goes in an `HttpOnly; SameSite=Lax` cookie; only its SHA-256 is stored. Sessions last 30 days, sliding (refreshed when fewer than 7 days are left), with a 90-day absolute limit. The token is rotated on sign-in, reset and password change. Every time the session cookie is set or cleared, the `deb_signed_in=1` nav hint (not HttpOnly) is set or cleared with it.
- **Passwords.** argon2id (m=19456, t=2, p=1), stored as a PHC string. Passwords are NFC-normalised and never truncated. The policy is: at least 15 and at most 128 code points, the blocklist plus patterns (repeats, sequences, the site name), and no email local part (3+ characters).
- **Verification.** A 6-digit code, stored as an HMAC, valid for 10 minutes, single use, with 5 attempts. There's no session until the code is verified. Verification grants the `member` entitlement.
- **Throttling.** Failed passwords are counted per account (an HMAC of the email, whether or not it exists) and per IP. From 5 failures there's a 1, 2, 4 … 60 s delay (429 with `Retry-After`). After 10 the account locks for 15 minutes, and a "locked" email is sent once. A reset clears the lock. Sign-up, resend and forgot are capped at 5 emails per address per hour.
- **No enumeration.** Sign-up, resend and forgot return the same 202 for every address. Sign-in returns the same 401 for an unknown email and a wrong password, and unknown emails are checked against a dummy argon2 hash.
- **Step-up.** `DELETE /api/account` needs a password proof in the last 10 minutes (`POST /api/account/reauth`). Deleting cascades to every user row and anonymises the audit rows.
- **Audit.** Security events go to `audit_log` with an HMAC'd IP and are kept for 12 months. An hourly cleanup purges expired sessions, tokens, throttle rows and old audit rows.

## Stub mode

`go run . -stub` serves the whole contract from fixtures, through the same route table and middleware. Details:

- Any `deb_session` cookie counts as signed in.
- Verify code `123456` is accepted; any other gives `invalid_token`. Reset token `good` is accepted.
- `unverified@example.com` gives `email_not_verified`; `locked@example.com` gives `rate_limited`.
- `advanced-cornering` is premium (403).
- Send `X-Stub-Scenario: <error code>` to force any contract error (`weak_password`, `invalid_credentials`, `email_not_verified`, `rate_limited`, `reauth_required`, `forbidden`, `invalid_token`, `signup_closed`, …).

Point Next at it with `API_ORIGIN=http://localhost:8090`.

## Exit-criteria check

```sh
cd backend && go run . migrate && go run . 2>&1 | tee /tmp/deb-api.log   # terminal 1
API_LOG=/tmp/deb-api.log backend/scripts/exit-flow.sh         # terminal 2 (about 40 s)
```

It runs this flow: sign-up → verify with the code from the console → catalogue → article → premium 403 → progress → sign-out → forgot → reset → old sessions gone → 10 bad passwords (waiting out the delays) → lock → reset while locked.

## Deploying on Vercel

The repo deploys as one Vercel project with two **Services** (Beta), set in the root `vercel.json`: `web` (Next.js, the repo root) and `api` (this folder). The project's Framework Preset must be **Services**.

- **Routing:** `/api/*` goes to `api` and everything else to `web`. Server-rendered member pages reach Go through a service binding, which sets `API_ORIGIN` at runtime.
- **Build:** the `api` build runs `go run . migrate` against that environment's `DATABASE_URL`, then builds the binary. The server refuses to start with a migration pending, so this keeps them in step. The previous deployment keeps serving until the new one is live, so migrations must be additive: add columns and tables, and drop them in a later release.
- **Cleanup:** the `cleanup` schedule calls `GET /api/internal/cleanup` hourly with `Authorization: Bearer $CRON_SECRET`. That route has its own access rule (`Cron`): no session opens it, and without the token it answers like an unknown route. Locally, `RunCleanup`'s ticker still runs. Schedules start inactive on previews.
- **Previews:** with `VERCEL_ENV=preview`, the Origin check also accepts the deployment's own URLs (`VERCEL_URL`, `VERCEL_BRANCH_URL`), and `PUBLIC_ORIGIN` defaults to the branch URL, so email links point at the preview. Production accepts only `PUBLIC_ORIGIN`.

Environment variables for `api`. They're needed at build time too, because the build runs `migrate`, which validates the whole config:

| Variable | Production | Preview |
|---|---|---|
| `APP_ENV` | `production` | `staging` |
| `PUBLIC_ORIGIN` | `https://www.driveequalsbalance.com` | leave unset (the branch URL) |
| `DATABASE_URL` | from the Postgres integration, `sslmode=require` | a separate database or branch |
| `SERVER_SECRET` | 32+ random bytes, sensitive | a different value |
| `CRON_SECRET` | 16+ random characters, sensitive | any value |
| `MAIL_MODE`, `MAIL_FROM`, `RESEND_API_KEY` | `resend`, your address, a sending key | the same |
| `TRUST_PROXY` | `true` | `true` |

The per-minute request limiter is in memory, so it applies per instance; the account and IP throttles are in Postgres and hold across instances.

## Not built yet

The HIBP check, Turnstile, Stream and R2 media (items report `media.available: false`), data export, sessions list, email change, passkeys, Google, Stripe and hosting. See the spec.
