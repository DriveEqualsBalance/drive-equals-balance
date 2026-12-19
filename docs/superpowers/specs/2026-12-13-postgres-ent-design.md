# Members API: SQLite to Postgres with ent

Status: approved 2026-12-13. Scope: `backend/` only.

## Why

The Go members API is headed for Vercel Services (Next.js and the Go API deployed as one Vercel project, with `/api/*` routed to Go). Vercel functions don't share or keep a local disk, so `backend/data/dev.db` (SQLite) can't be the store. Postgres is the hosted database. ent replaces the hand-written SQL so queries are type-checked and generated from one schema.

## Goals

- The API stores everything in Postgres through ent. No `modernc.org/sqlite`, no hand-written query strings in `internal/server`.
- Schema changes are versioned SQL migration files, generated from the ent schema, reviewed in PRs and applied by a separate command (`go run . migrate`), never at request time.
- Behaviour is unchanged: the API contract (`docs/specs/members-api.md`), status codes, cookies, throttling, quotas, audit and cleanup all work as today. Every existing test keeps checking the same things and passes.
- Local dev and tests run against the Postgres 16 already on this Mac (Homebrew, `localhost:5432`, current OS user, no password). No Docker.

## Non-goals

- Deploying to Vercel, `vercel.json`, cron for cleanup, preview origins, a real mailer. Separate work.
- Moving the in-memory per-minute request limiter or the argon2 concurrency semaphore out of process.
- Changing the stub (`go run . -stub`, `internal/stub`): it has no database and stays as it is.
- Migrating existing data. Nothing is deployed; local `dev.db` is thrown away.

## Anti-goals (a failure even if it works)

- Weakening any security behaviour: deny-by-default routing, constant-work unknown-email path (`dummyVerifies`), single-use tokens, attempt limits, the throttle/lock maths, no enumeration, session rotation.
- Race conditions that SQLite's `BEGIN IMMEDIATE` used to prevent (see Concurrency).
- Tests that quietly stop asserting something, or that need a network service other than local Postgres.
- Auto-migrating on server start.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | ent auto-migrate (`client.Schema.Create`) at startup | Least setup. On Vercel several instances race to alter tables, and changes reach production with no reviewed SQL. |
| **B (chosen)** | ent schema → versioned migration files (ent's versioned-migration feature, Atlas under the hood) → applied by `go run . migrate` | A little more setup. Reviewed SQL in PRs, nothing alters the schema while serving. |
| C | Keep hand-written SQL, just port it to Postgres | Smallest diff, but not what was asked: the user chose ent. |

## Decisions

- **Driver:** `github.com/jackc/pgx/v5/stdlib`, wrapped with `entgo.io/ent/dialect/sql` (`entsql.OpenDB(dialect.Postgres, db)`).
- **Config:** `DATABASE_URL`, default `postgres://localhost:5432/deb_dev?sslmode=disable`. `DB_PATH` goes. Outside development the server refuses to start if `DATABASE_URL` is unset or uses `sslmode=disable` (add to the existing production guard in `internal/config`).
- **Types (Postgres-native):** times as `timestamptz` (`time.Time` in Go, stored UTC) instead of Unix-ms integers; hashes and HMAC keys as `bytea`; `completed` as `boolean`; IDs stay prefixed random text (`usr_…`, `ses_…`) generated in Go as today. Keep every unique index, foreign key (`ON DELETE CASCADE` where it is today), CHECK constraint (as ent enums or field validators plus the DB constraint) and secondary index from `0001_init.sql`.
- **Migrations:** ent schemas in `backend/ent/schema/`, generated code in `backend/ent/` (committed). Migration files generated into `backend/migrations/` with a `go generate`-driven or small `cmd`-style generator using ent's versioned migrations (`entgo.io/ent/dialect/sql/schema` + `sqltool` golang-migrate or Atlas dir format, builder's call). Files are embedded and applied by `go run . migrate` in order, recorded in a migrations table, inside one transaction each, under a Postgres advisory lock so two concurrent runs can't both apply. `go run .` (serve) checks the schema is up to date and refuses to start if a migration is pending, with a message saying to run `go run . migrate`.
- **Commands:** `go run .` (serve), `go run . migrate`, `go run . seed`, `go run . invite <email>`, `go run . -stub` (unchanged). `npm run dev:api` should run migrate then serve so local dev stays one command.
- **Tests:** `TEST_DATABASE_URL`, default `postgres://localhost:5432/postgres?sslmode=disable`. `TestMain` in `internal/server` creates a template database once (migrated), and each test's harness creates its own database from the template (`CREATE DATABASE … TEMPLATE …`) and drops it on cleanup. Tests skip with a clear message when Postgres is unreachable, except in CI (`CI` set) where they fail. `go test -race ./...` must pass.

## Concurrency

SQLite ran every transaction as `BEGIN IMMEDIATE`, so read-then-write sequences were serialised. Postgres defaults to `READ COMMITTED`. Every read-modify-write must stay correct under concurrent requests:

- Throttle (`login_throttle`): increment failures atomically (upsert with `failures = login_throttle.failures + 1` semantics, or `SELECT … FOR UPDATE` in the transaction).
- Email tokens: attempt counting and single use (`used_at`) must be atomic: conditional `UPDATE … WHERE used_at IS NULL AND attempts < max` and check rows affected, or row locks.
- Mail quota (`email_sends` count then insert): serialise per key (advisory transaction lock on the key, or row lock) so two requests can't both pass at 4.
- Session refresh and rotation: no lost updates that resurrect a revoked session.

Add at least one concurrency test for the throttle and one for single-use codes (parallel requests, assert exactly the allowed number succeed).

## What changes

- `backend/internal/db/`: replace SQLite open/migrate with Postgres open (pgx, pool limits), the embedded migrator and the "pending migration" check. Keep a small surface: `Open(ctx, url) (*ent.Client, *sql.DB, error)` or similar, builder's call.
- `backend/ent/schema/*.go`: the 11 tables (users, password_credentials, email_tokens, sessions, login_throttle, email_sends, invites, entitlements, content, progress, audit_log). Table and column names stay snake_case as today.
- `backend/internal/server/*`: every query through ent (`client.User.Query()…`, `tx.Session.Create()…`); transactions through `client.Tx`. Remove `ms`/`fromMS` helpers once unused. Keep behaviour identical.
- `backend/main.go`, `real.go`: `migrate` subcommand; serve refuses with pending migrations.
- `backend/internal/config`: `DATABASE_URL`, production guard.
- Tests: harness on Postgres; all existing tests pass with the same assertions; new concurrency tests.
- Docs: `backend/README.md` (run, config table, layout), `docs/specs/members-api.md` toolchain line, `package.json` `dev:api` script, `backend/.env.example` if present.

## Left to the builder

- Atlas dir format vs golang-migrate format for the generated files, and exactly how generation is invoked (document the command in the README).
- Package layout inside `internal/db` and whether `Server` holds `*ent.Client` only or also `*sql.DB` for the advisory lock.
- Connection pool sizes (keep modest: serverless).

## Done when

- `cd backend && go vet ./... && go test -race ./...` passes against local Postgres.
- `npm run dev` starts web + API on Postgres; sign-up, verify, log in, members page, mark complete, account changes, log out and delete account all work in the browser.
- `backend/scripts/exit-flow.sh` passes against the running server.
- `npm run test:e2e` still passes (it uses the mock API, so it should be unaffected).
- No `sqlite` import or `.db` path left in `backend/` (except docs that mention the history).
