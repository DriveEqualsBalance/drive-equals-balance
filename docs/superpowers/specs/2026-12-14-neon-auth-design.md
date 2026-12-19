# Members sign-in: Neon Auth (magic link and Google)

Status: approved 2026-12-14. Scope: `src/app/(members)/`, `src/proxy.js`, `backend/`, `vercel.json`.

## Why

The members area today runs its own email-and-password auth in the Go API: sign-up, email verification, sign-in, password reset, change password, lockout and step-up, with 11 ent tables behind it. That is a lot of security-critical code to own for a small site. The user wants:

- **No passwords.** Members sign in with a link sent to their email (magic link) or with "Continue with Google". Nothing else for now.
- **Someone else runs the auth.** Neon Auth is managed Better Auth (Better Auth 1.7.x) hosted by Neon, the database the site is already moving to through the Vercel Marketplace. Neon patches it, and it writes users and sessions into a `neon_auth` schema in our own Postgres.
- **Emails stay branded.** Sign-in links go out through Resend in the site's existing email layout (`backend/internal/mail`, f8baded), not Neon's templates.

## Goals

- One **Sign in** page in the current members style: an email field ("Email me a sign-in link") and a "Continue with Google" button. Signing in for the first time creates the account.
- The same person lands in the same account whichever way they sign in (link or Google with the same verified address).
- The Go API keeps lessons, progress, entitlements and audit. It no longer issues sessions, hashes passwords or sends auth emails.
- Member pages still render on the server, so nothing member-specific is prerendered (as today, `server-api.js`).
- Deleting an account removes the Neon user and all of our data for them.
- Each Vercel preview has its own users (Neon branch per preview), so tests never touch production accounts.

## Non-goals

- Passkeys, "Connect YouTube" (YouTube read-only scope), saving Pass Plans to an account. Later work; the design must not block them.
- Email-and-password sign-in, 6-digit codes, email change. Neon Auth doesn't support changing email today anyway.
- Migrating existing accounts. Nothing is deployed; local dev users are thrown away.
- Admin tooling beyond Neon's console.

## Anti-goals (a failure even if it works)

- A browser-readable long-lived secret. Session cookies stay HTTP-only; any token the browser holds is short-lived.
- Revealing whether an email has an account (the "check your email" answer is the same either way).
- A deleted member whose progress, entitlements or audit rows survive (except audit rows we deliberately keep without a user id, as today).
- Go trusting anything it hasn't verified: no "the user id is in a header" from Next without a signature.
- Sign-in links that silently fail to send with nobody told.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Better Auth self-hosted inside Next, with locked-down Postgres roles | Full control (any plugin or hook). We patch and run it; Next holds database credentials for the auth tables. |
| C | Better Auth as its own Vercel service | Cleanest boundary; one more service to build, deploy and look after. |
| **N (chosen)** | Neon Auth: managed Better Auth hosted by Neon, `@neon/auth` in Next | Least code and no auth upkeep; preview branches get their own users for free. Only Neon's supported plugin set; no custom hooks, no lockout; sign-in depends on Neon being up; harder to leave later. |

The user picked N. Going passwordless removes most of what N can't do (lockout, password re-auth, branded verification emails).

## How it works

### Sign-in (what the member sees)

1. `/login/` shows: "Sign in or create an account", an email field, **Email me a sign-in link**, a divider, **Continue with Google**. Short copy under it: no password needed; the link works once and expires.
2. After submitting an email: "Check your email. We've sent a sign-in link to <address>. It expires in N minutes." with **Send another link** (rate-limited) and **Use a different email**. Same screen whether or not the account exists.
3. The link opens the site, Neon sets the session cookie, and the member lands on the page they were trying to reach (`?next=`, same-origin paths only), else `/members/`.
4. Google: the standard OAuth redirect using our own Google OAuth client (Neon's shared keys are dev-only).
5. Errors in plain words: link expired or used ("That link has expired. We can send you a new one."), Google cancelled, sending failed ("We couldn't send the email. Try again in a minute.").

`/signup/`, `/forgot-password/`, `/reset-password/` and `/verify-email/` go away. Each permanently redirects to `/login/` (keep `?next=`).

### Next.js (`@neon/auth`)

- `createNeonAuth()` server instance and `createAuthClient()` for the client, per the package's Next.js guide. Pin the exact version (0.8.x is pre-1.0; minor versions may break).
- The Neon auth handler is mounted in Next at a path **outside `/api/`**, because `vercel.json` sends all of `/api/(.*)` to Go. Proposed: `/auth/[...path]`. Builder confirms the SDK allows a custom base path; if it doesn't, add a more specific `/api/auth/(.*)` → web rewrite above the Go rule.
- `src/proxy.js` keeps adding trailing slashes and the members CSP, and uses `auth.middleware()` (or `auth.getSession()`) to send signed-out visitors on member pages to `/login/?next=…`.
- Server Components and Server Actions read the member with `auth.getSession()`. Per Neon's docs: wrap in `<Suspense>`, don't use `export const dynamic = 'force-dynamic'`.
- The account page keeps: name, signed-in devices with "sign out everywhere" (Neon's session revocation), delete account. Password sections go.

### Who's signed in, for Go

Go must verify every request itself. The plan, in order of preference:

1. **Neon JWT (preferred).** Neon issues EdDSA tokens (15 minutes, `iss`/`aud` = the Neon Auth origin) verifiable against `<NEON_AUTH_BASE_URL>/.well-known/jwks.json`. Go verifies signature, `iss`, `aud`, `exp` and takes the user id from `sub`. Keys are cached and refetched on an unknown `kid`.
   - **Server-rendered pages:** Next obtains a JWT for the current session on the server and sends `Authorization: Bearer …` to Go over the service binding (`API_ORIGIN`). Neon's docs show the JWT on the client (`getSession()` → `session.token`, and a `set-auth-jwt` response header) but not a server method; **the first task of the build is a spike to confirm how Next's server gets one.**
   - **Browser calls to Go** (progress `PUT`): the client gets the token with `authClient.getSession()` and sends it as a Bearer header. Short-lived, so acceptable in JS memory; never stored.
2. **Fallback if the spike fails:** Next calls Go only from the server (Server Actions for progress too), and signs a short request assertion Go can check (HMAC with a secret shared over the binding, user id + expiry + method + path). Go stops being reachable with a user identity from the browser.

Either way Go drops its cookie session code and the `Session`/`StepUp` access levels become "valid Neon identity" / "recent sign-in" (below).

### Emails (Resend, branded)

- Neon calls a webhook in Next for `send.magic_link` (link types `sign-in`, and `email-verification` if Neon ever sends one). With the subscription on, Neon skips its own email.
- Route: `src/app/auth-webhooks/neon/route.js` (outside `/api/`, see above). It verifies the detached EdDSA JWS signature (`Neon-Better-Auth-Signature`, `-Kid`, `-Timestamp`) against the JWKS using the raw body, rejects timestamps older than 5 minutes, dedupes on `Neon-Better-Auth-Event-Id` (Neon retries up to 3 times with no backoff), then sends with Resend.
- **Who sends:** Next sends directly with the Resend SDK and a Next port of the existing branded template. Moving the template out of Go is the builder's call; it must look the same as today's emails (the HTML in `backend/internal/mail`).
- Respond 2xx only once Resend accepted the email; 5xx otherwise so Neon retries. A failed sign-in link shows the member a 502 error, which our page turns into "We couldn't send the email".
- Log every failure with the event id (never the link or token) so it reaches the existing monitoring.
- **Local dev:** Neon can't reach `localhost`, so dev leaves the webhook unsubscribed on the dev branch and uses Neon's built-in emails. Branded emails are tested on previews.

### Sign-up rules and first sign-in

- `SIGNUP_MODE=open|invite` survives. In `invite` mode a `user.before_create` webhook (blocking, fail-closed) rejects emails not in the `invite` table. In `open` mode the webhook isn't subscribed.
- Go creates its own per-member rows (the `member` entitlement with `source=signup`, the `signed_up` audit event) **lazily and idempotently on the first verified request** for a new Neon user id, not from the `user.created` webhook (non-blocking and not retried reliably). `user.created` may still be used for a welcome email later.

### Account linking

A member who signed up by link and later uses Google with the same address must reach the same account. Better Auth links accounts for trusted providers that confirm the email; **the build verifies this on a Neon branch before launch.** If Neon creates a second account instead, launch with Google sign-in hidden for that case ("This email already has an account. We've sent you a sign-in link.") and raise it with Neon.

### Recent sign-in (replaces step-up)

Deleting the account requires a sign-in within the last 10 minutes (session `createdAt`, or the JWT's `iat` if that tracks sign-in; builder checks which). Otherwise the account page says "For your security, sign in again to delete your account" and offers a fresh link or Google, returning to the delete step.

### Deleting an account

Neon has self-service deletion switched off (Answers from the spike, 3), so **Go deletes the Neon user** with a project-scoped Neon API key (decided 2026-12-16). One Go request, `DELETE /api/account/data`, does it all, in this order:

1. **Recent sign-in, checked in Go:** the member must have a `neon_auth.session` row created within the last 10 minutes; otherwise 409 `{"reason":"reauth"}`. (The JWT carries no session id, so Go checks the member's newest session.) Next checks `session.createdAt` first too, so the member sees the "sign in again" step without a round trip, but Go's check is the one that counts.
2. Delete our data for the user (progress, entitlements, member; audit rows keep the event but drop `user_id`). Idempotent.
3. Delete the Neon user: `DELETE /projects/{NEON_PROJECT_ID}/branches/{branch}/auth/users/{id}` with `NEON_API_KEY`. Go finds `{branch}` once from the endpoint id in `NEON_AUTH_BASE_URL`'s host (`GET /projects/{id}/endpoints/{ep-…}` → `branch_id`) and caches it. A 404 from Neon counts as already deleted.
4. Send the AccountDeleted email (address read from `neon_auth.user` before step 3), then 204.

If step 3 fails, Go answers 502 `{"reason":"retry"}`; the member presses "Try again" and the whole request repeats safely. If `NEON_API_KEY` or `NEON_PROJECT_ID` is missing, Go answers 503 before deleting anything. Next then clears the session cookie and shows "Your account has been deleted." The nightly cleanup still removes data for Neon user ids that no longer exist, for members deleted from the Neon console.

### Abuse limits

- Vercel Firewall rate-limit rule on the "send link" endpoint and the webhook-free sign-in endpoints: per IP, for example 5 per 10 minutes (builder tunes).
- The page itself disables **Send another link** for 60 seconds.
- Go keeps its per-IP request limiter for its own endpoints.
- No per-account lockout: there are no passwords to guess. Magic links are single-use and expire (Neon's setting).

### Database

- Go keeps: `content`, `progress`, `entitlement`, `invite`, `audit_log`, and `email_send` only if Go still sends any email.
- Go removes: `user` (replaced by `neon_auth.user`), `password_credential`, `email_token`, `session`, `login_throttle`. A new ent migration drops them.
- Our tables refer to users by the Neon user id (text). Go **reads** `neon_auth.user` (for cleanup and display name) but never writes to the `neon_auth` schema; Neon owns it. Whether to add real foreign keys to `neon_auth.user ... ON DELETE CASCADE` is the builder's call after checking Neon allows it on every branch; the app-level delete above is required either way.
- `go run . migrate` at build time (`vercel.json`) still applies only our migrations.

### Environments and previews

- Neon branch per preview (Vercel integration). Each branch has its own `NEON_AUTH_BASE_URL`, users, auth config and JWKS. Tokens from one branch don't work on another.
- **Previews use Vercel's own `*.vercel.app` addresses** (user's decision, 2026-12-14): no custom preview domain. Neon can't trust `*.vercel.app` with a wildcard, so sign-in is tested on each git branch's **branch URL** (`VERCEL_BRANCH_URL`, stable for the life of the branch), not on per-commit deployment URLs.
  - Each preview's Neon branch trusts exactly that branch URL, and its `send.magic_link` webhook points at `https://<branch URL>/auth-webhooks/neon/`.
  - The build adds both automatically if Neon's API allows it (builder checks), using a Neon API key in Vercel env; otherwise it is a short manual step per branch, listed in the setup guide.
  - **Vercel Deployment Protection** on previews would block Neon's webhook calls. The builder checks whether Neon can call with a protection-bypass secret; if not, the webhook path is excluded from protection or previews fall back to Neon's built-in emails, and branded emails are checked on production with a test account.
  - Per-commit preview URLs still render public pages; sign-in on them shows Neon's untrusted-origin error.
- Production: our own Google OAuth client with redirect `{NEON_AUTH_BASE_URL}/callback/google`; the webhook URL for the production branch.
- Secrets (`RESEND_API_KEY`, Google client secret, any Neon API key) live in Vercel env and the Neon console, never in the repo.
- **Setup in outside services is done by the user** (Neon through the Vercel Marketplace, Neon Auth settings, Google OAuth client, Resend domain, Vercel Firewall rules), from a step-by-step setup guide the build writes first (`docs/neon-auth-setup.md`). Build tasks that need a real Neon branch or Google client wait for it.

### One database per branch (my call, 2026-12-14)

- Go's `DATABASE_URL` and Neon Auth use the **same Neon project and branch** in production and in every preview, so Go can read `neon_auth.user` and user ids match. Neon is not provisioned yet (the repo still defaults to local Postgres), so **provisioning is phase 0 of this work**: Neon through the Vercel Marketplace, a branch per preview wired to Go's `DATABASE_URL`, and the build-time `go run . migrate` running against that branch. Nothing is created or changed in Vercel or Neon without the user's go-ahead.
- **Local dev:** Next and Go both point at a Neon `dev` branch (Neon Auth's dev branch and Go's `DATABASE_URL`), so a signed-in dev user's id exists in the database Go reads. Dev therefore needs a network connection and Neon access.
- **Go tests:** stay on local Postgres (throwaway databases, as today). The test setup creates a minimal stand-in `neon_auth.user` table before our migrations, and tests sign JWTs with a test Ed25519 key served from a local JWKS. Migrations must not create or alter anything in `neon_auth`; any foreign keys to it are only added if they work against both the stand-in and real Neon.

### The Go stub

`go run . -stub` currently fakes auth for frontend work. The builder decides whether it fakes a Neon identity (accepts a dev-only unsigned token) or is retired; it must never run in production (existing guard).

## Constraints

- Next.js 16.5 App Router, as in this repo (`AGENTS.md`: read `node_modules/next/dist/docs/`).
- `@neon/auth` 0.8.1 or later; pin it.
- Vercel Services: `/api/(.*)` belongs to Go.
- Neon Auth is AWS regions only and not available with IP allow or private networking.
- Neon's free plan covers 60,000 monthly active users.
- Keep the current members design (`DESIGN.md`), focus handling and accessibility tests.

## Testing

- Go: unit tests for JWT verification (good token, wrong `iss`/`aud`, expired, unknown `kid` refetch, wrong algorithm), lazy member creation (idempotent under concurrency), delete-data and nightly orphan cleanup.
- Next: webhook signature verification (valid, tampered body, stale timestamp, replayed event id) with a test key pair; sign-in page states; redirects from the old pages.
- Playwright: the sign-in page and "check your email" screen (a11y, focus, budget). The full link flow needs a real Neon branch, so it runs as a manual preview checklist: link sign-in, Google sign-in, same-email linking, expired link, recent-sign-in delete, invite mode.

## Left to the builder

- Exact SDK calls and file layout for `@neon/auth` in Next; the auth base path if `/auth/` isn't possible.
- Whether Go or Next owns the branded email template.
- Rate-limit numbers; link lifetime (within Neon's options).
- Foreign keys to `neon_auth.user`; the stub's future.
- Wording, within the copy above.

## Open risks to settle in the first tasks

1. How Next's server gets a Neon JWT (decides between the preferred and fallback identity design).
2. Account linking between magic link and Google on Neon.
3. Whether `auth.deleteUser()` needs a fresh session and what it removes in `neon_auth`.
4. Whether the auth handler can live outside `/api/`.
5. Whether Neon's API can set a branch's trusted domain and webhook URL, and whether its webhook calls can get past Vercel Deployment Protection.

## Answers from the spike (2026-12-16, Neon `dev` branch, `@neon/auth` 0.9.0)

1. **Server JWT: preferred design holds.** On the server, `auth.token()` from `createNeonAuth()` returns `{ data: { token }, error }` for the current session. A `GET ${NEON_AUTH_BASE_URL}/token` with the session cookie returns the same token. Claims: `sub` (= `neon_auth.user.id`), `iat`, `exp` (15 minutes after `iat`), `iss` and `aud` = the Auth origin only (`https://ep-….neonauth.….aws.neon.tech`, no `/neondb/auth` path), `role: "authenticated"`, plus `email`, `name`, `emailVerified`. Header `alg: EdDSA` with a `kid`. **There is no `sid` or `jti`**, so `Principal.SessionID` stays empty. The fallback (HMAC assertions) is not needed.
2. **Linking works.** Magic link first, then Google with the same Gmail: one `neon_auth.user` row. Magic-link sign-in creates **no** `neon_auth.account` row; Google adds one `account` row (`providerId = google`) to the same user.
3. **`auth.deleteUser()` is unavailable.** Neon's hosted Better Auth answers `POST /delete-user` with 404 for a signed-in member (401 when signed out), so self-service deletion is switched off on Neon's side and there's no setting to turn it on. Deleting needs **Neon's management API**: `DELETE /projects/{project_id}/branches/{branch_id}/auth/users/{user_id}` with a Neon API key. It removed the user, account, session and verification rows at once. After deletion `auth.token()` fails (401) straight away, while `auth.getSession()` in Next can still return the cached session data for up to `sessionDataTtl` (300 s by default). Go already refuses such tokens because the `neon_auth.user` row is gone.
4. **Custom base path works.** The handler mounted at `app/auth/[...path]/route.js`, with the browser client created as `createAuthClient(origin + '/auth')` from `@neon/auth`, handles get-session, magic link, Google and sign-out. `createAuthClient()` from `@neon/auth/next` takes no URL and assumes `/api/auth`, so use the `@neon/auth` one. If `auth.middleware()` is used, set `basePath: '/auth'`. Neon's guide warns `/auth` clashes with Better Auth UI's views; we don't use those.
5. **Preview automation.** Neon's API (and MCP) can set a branch's trusted domains and webhook URL/events/timeout (1–10 s). The webhook config has **no custom headers**, so Vercel Deployment Protection must be bypassed another way (the bypass token as a query parameter on the webhook URL, or protection off for that path). The `send.magic_link` payload couldn't be seen on `dev` (no public URL); it is checked on the first preview.
6. **Recent sign-in uses the session's `createdAt`.** The JWT's `iat` is when the token was issued, and tokens are reissued every 15 minutes, so it says nothing about when the member signed in. `auth.getSession()` returns `session.createdAt`; the delete route checks it in Next.
7. **Cookies:** `__Secure-neon-auth.session_token`, `__Secure-neon-auth.session_data`, `__Secure-neon-auth.local.session_data`, `__Secure-neon-auth.dont_remember`; the same names on `http://localhost`. Magic links on `dev` last 10 minutes. A used or expired link returns to the callback URL with `?error=INVALID_TOKEN`.
