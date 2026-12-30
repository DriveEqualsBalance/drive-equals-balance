# Members API contract (v1, frozen)

> **Superseded by [v2 (Neon Auth)](#v2-neon-auth) at the end of this file** (2026-12-14). Sign-in moved to Neon Auth: the password, session-cookie and step-up parts of v1 below no longer exist. v1 is kept unchanged for the record.

Status: frozen 2026-12-10 for the v1 local build. Source: the engineering-manager review of `members-platform.md` v0.3, adjusted for the product owner's decisions. Change it only with the lead's agreement, and update both sides together.

## Decisions this contract assumes

| Topic | Decision |
|---|---|
| Architecture | Go (`backend/`) owns **all** of `/api/*`, auth included. Next.js is UI only: no `src/app/api/**`, no Server Actions (`'use server'`). |
| Sign-in | Email + password. Passkeys, email-code sign-in and Google are later phases; the data model keeps a table per sign-in method. |
| Membership | Free: verifying the email grants the `member` entitlement. |
| Password policy | NIST SP 800-63B-4: **min 15**, max 128 code points (NFC), no composition rules, paste allowed, local common-password blocklist, must not contain the email local-part. HIBP check deferred. Hash: argon2id (m=19456 KiB, t=2, p=1), PHC string, rehash on login when parameters change. |
| Email verification | **Required before access.** No session until the 6-digit code is verified. |
| Lockout | Throttle (increasing delay) from 5 failures per account and per IP; 15-minute lock after 10; never permanent; a password reset clears it. Responses never reveal whether an email is registered. |
| Sessions | Opaque random token, stored hashed. 30-day sliding (refresh when < 7 days left), 90-day absolute. Rotated on sign-in. Password change revokes other sessions; reset revokes all. |
| Step-up | Password re-entry within 10 minutes for delete account (`/api/account/reauth`). Change password takes the current password directly. |
| Analytics | None on member pages. |
| Sign-up mode | `SIGNUP_MODE=open` locally (invite mode is supported but off). |
| Toolchain | Go 1.27 (`go 1.27`, `toolchain go1.27.5`). Postgres via `pgx` (`github.com/jackc/pgx/v5/stdlib`) and the ent ORM (`entgo.io/ent`), with versioned SQL migrations in `backend/migrations/`. |
| Dev ports | Next `http://localhost:3000` (`PUBLIC_ORIGIN`), Go `:8080`. |

## API contract

### 1 General rules

- The browser calls same-origin `/api/...`, and Next proxies to Go. Paths have **no trailing slash**. JSON in and out. Requests with a body need `Content-Type: application/json`, or get 415. Timestamps are RFC 3339 UTC. Content is addressed by `slug`.
- **Error body:** `{"error": "<code>", "message": "<optional>"}`, plus extra fields where noted.

| Status | `error` | When |
|---|---|---|
| 400 | `invalid_request` | Malformed JSON or missing fields; raw-path tricks |
| 400 | `weak_password` | Adds `"reasons": ["too_short"\|"too_long"\|"common"\|"contains_email"\|"breached"]` and `"minLength": 15` |
| 400 | `invalid_token` | Verify code or reset token wrong, expired or used (one code, no detail why). A verify code is invalidated after 5 wrong attempts. |
| 401 | `unauthenticated` | No valid session on a non-public route, or any unknown route while anonymous |
| 401 | `invalid_credentials` | Wrong email or password (one message for both) |
| 403 | `email_not_verified` | Correct password, email not yet verified (a new code is sent, throttled). The frontend goes to `/verify-email/`. |
| 403 | `forbidden` | Tier too low; adds `"requiredTier"` |
| 403 | `reauth_required` | Step-up needed; adds `"methods": ["password"]` |
| 403 | `bad_origin` | Missing or wrong `Origin` on an unsafe method |
| 403 | `signup_closed` | `SIGNUP_MODE=invite` and the email isn't invited (Q-12). Returned only **after** verification, so it isn't an enumeration oracle; see note below. |
| 404 | `not_found` | Signed in, no such route or resource |
| 415 | `unsupported_media_type` | Body without JSON |
| 429 | `rate_limited` | With `Retry-After` (seconds). Also used for the temporary account lock, with the same body. |
| 503 | `unavailable` | Feature not configured |

- **Cookie:** dev `deb_session` (`HttpOnly; SameSite=Lax; Path=/`); staging and production `__Host-deb_session` (`HttpOnly; Secure; SameSite=Lax; Path=/`, no `Domain`). The frontend never reads it. The proxy optimistic check may test whether either name is present.
- **Nav hint cookie:** whenever Go sets the session cookie it also sets `deb_signed_in=1` (`Path=/; SameSite=Lax; Max-Age` = session lifetime; **not** HttpOnly, `Secure` outside dev), and clears it whenever it clears the session cookie. It carries no identity and grants nothing: it only lets the statically rendered nav pick the account badge over "Sign in" without a flash. A stale hint just leads to a 401 and `/login/`.
- **CSRF:** every POST, PUT, PATCH or DELETE must send `Origin` equal to `PUBLIC_ORIGIN` (dev `http://localhost:3000`), or get 403 `bad_origin`. No state changes on GET. Use `fetch` with `credentials: 'same-origin'`; never post HTML forms to `/api`.
- **Caching:** `Cache-Control: no-store` on every `/api` response.
- **Public allowlist** (exactly): `GET /api/health`, `GET /api/me`, `GET /api/auth/config`, `POST /api/auth/sign-up`, `POST /api/auth/verify-email`, `POST /api/auth/verify-email/resend`, `POST /api/auth/sign-in`, `POST /api/auth/sign-out`, `POST /api/auth/password/forgot`, `POST /api/auth/password/reset`. There's no `/api/auth/*` wildcard; each route is listed individually.

### 2 Shapes

```json
// User
{ "id": "usr_…", "email": "rider@example.com", "name": "Sam" | null,
  "emailVerified": true, "alpha": false, "createdAt": "…" }

// ContentSummary
{ "slug": "roundabouts-101", "title": "…", "summary": "…",
  "kind": "article" | "video" | "download",
  "requiredTier": "member" | "premium", "locked": false, "completed": false }
```

### 3 Endpoints

| Method & path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| `GET /api/health` | public | none | 200 `{"status":"ok"}` | none |
| `GET /api/me` | public | none | 200 `{"user": User, "tiers": ["member"], "reauthUntil": "…" \| null}`, or `{"user": null}` | none |
| `GET /api/auth/config` | public | none | 200 `{"signUp": "open" \| "invite", "passwordMinLength": 15, "passwordMaxLength": 128, "methods": ["password"], "turnstileSiteKey": null}` | none |
| `POST /api/auth/sign-up` | public | `{"email", "password", "name"?}` | **202** `{"ok": true}`, identical for new, existing and unverified emails | 400 `invalid_request`, 400 `weak_password`, 429 |
| `POST /api/auth/verify-email` | public | `{"email", "code"}` (6 digits) | 200 `{"user": User}` + Set-Cookie (signed in, `member` granted) | 400 `invalid_token`, 403 `signup_closed`, 429 |
| `POST /api/auth/verify-email/resend` | public | `{"email"}` | **202** `{"ok": true}` always | 400, 429 |
| `POST /api/auth/sign-in` | public | `{"email", "password"}` | 200 `{"user": User}` + Set-Cookie (rotated; sets `last_auth_at`) | 401 `invalid_credentials`, 403 `email_not_verified`, 429 `rate_limited` (delay or lock) |
| `POST /api/auth/sign-out` | public | `{}` | **204**, cookie cleared (idempotent) | none |
| `POST /api/auth/password/forgot` | public | `{"email"}` | **202** `{"ok": true}` always | 400, 429 |
| `POST /api/auth/password/reset` | public | `{"token", "password"}` | 200 `{"user": User}` + Set-Cookie; all other sessions revoked | 400 `invalid_token`, 400 `weak_password`, 429 |
| `POST /api/account/reauth` | session | `{"password"}` | 200 `{"reauthUntil": "…"}` | 401 `invalid_credentials` (counts toward the throttle), 429 |
| `POST /api/account/password` | session | `{"currentPassword", "newPassword"}` | **204**; other sessions revoked, the current one rotated (new Set-Cookie) | 401 `invalid_credentials`, 400 `weak_password`, 429 |
| `PATCH /api/account` | session | `{"name": "…" \| null}` (≤ 80 chars) | 200 `{"user": User}` | 400 |
| `DELETE /api/account/sessions` | session | none | **204**; all sessions revoked including the current one, cookie cleared | 401 |
| `DELETE /api/account` | session + step-up | none | **204**, cookie cleared; data cascades, audit rows anonymised | 403 `reauth_required` |
| `GET /api/content` | session | none | 200 `{"items": [ContentSummary]}` | 401 |
| `GET /api/content/{slug}` | session + tier | none | 200 `{"item": ContentSummary & {"bodyHtml": "…" \| null, "media": {"type", "available": false} \| null}}` | 403 `forbidden`, 404 |
| `PUT /api/progress/{slug}` | session + tier | `{"completed": bool}` | 200 `{"slug", "completed", "updatedAt"}` | 403, 404 |

**Notes for both sides**
- **Unknown routes:** anonymous → 401; signed in → 404. The frontend treats 401 as "go to `/login/?next=<path>`".
- **Step-up:** on 403 `reauth_required`, the frontend shows a password dialog, calls `/api/account/reauth`, then retries the original request.
- **`signup_closed` (invite mode):** sign-up still returns 202 for everyone. A non-invited address gets an email saying sign-up is invite-only; if they verify anyway, verify returns 403 `signup_closed` and no account is activated.
- **Email verification** uses a 6-digit code (valid 10 minutes, single use, at most 5 attempts, stored hashed). The verify page is `/verify-email/`: it prefills the email from `sessionStorage` (set by the sign-up and sign-in pages; never put the email in the URL) and has an email field, a code field plus a "Send a new code" button (`/api/auth/verify-email/resend`).
- **Reset links** have the form `<PUBLIC_ORIGIN>/reset-password/#token=…`; the page POSTs the token and removes it from the URL with `history.replaceState`. Links are built from `PUBLIC_ORIGIN`, never the `Host` header.
- In dev, codes and links are printed to the Go console (`[dev-mail] …`).
- **Deferred endpoints** (contract later): `/api/media/*`, `/api/account/export`, `/api/account/sessions` (GET list, DELETE by id), email change, passkeys, Google.

---

## v2 (Neon Auth)

Status: current from 2026-12-14. Design: `docs/superpowers/specs/2026-12-14-neon-auth-design.md`. Where v2 says nothing, v1's general rules (§1) and shapes (§2) still hold.

### Identity

- Sign-in (emailed link or Google) is Neon Auth's, mounted by Next at `/auth/`. Go has no sign-in, sign-out, password, session-cookie or step-up routes; `/api/auth/*` is gone.
- The **only** credential Go accepts is `Authorization: Bearer <Neon Auth JWT>`: EdDSA, verified against the branch's JWKS at `NEON_AUTH_BASE_URL/.well-known/jwks.json`, with `iss` and `aud` pinned to that URL's origin (a token from another Neon branch fails) and `exp` enforced. The user id is `sub`, and it alone is the identity: Neon's JWT carries no `sid` or `jti`, and none is required. Cookies are ignored. Without `NEON_AUTH_BASE_URL` no token is trusted.
- A token whose user is not in `neon_auth."user"` (deleted, or never existed) counts as no identity on Session routes (401).
- The first Session request (or `GET /api/me`) for a new Neon user creates the member here: the `member` entitlement (`source=signup`) and a `signed_up` audit row, exactly once.

### Routes

Paths have no trailing slash.

| Method & path | Access | Request | Success | Errors |
|---|---|---|---|---|
| `GET /api/health` | public | none | 200 `{"status":"ok"}` | none |
| `GET /api/me` | public | none | 200 `{"user": User, "tiers": ["member"], "reauthUntil": null}`, or `{"user": null}` without identity | none |
| `POST /api/webhooks/neon` | public (Neon signature) | Neon's webhook body | see below | 401 `invalid_signature`, 400 `invalid_request`, 503 `unavailable` |
| `DELETE /api/account/data` | session, signed in within 10 minutes | none | **204**; the account is deleted here and in Neon (see below), and the account-deleted email sent | 401 (no token), 409 `reauth_required` `{"reason":"reauth"}`, 502 `upstream_failed` `{"reason":"retry"}`, 503 `unavailable` |
| `GET /api/content` | session | none | 200 `{"items": [ContentSummary]}` | 401 |
| `GET /api/content/{slug}` | session + tier | none | as v1 | 403 `forbidden`, 404 |
| `PUT /api/progress/{slug}` | session + tier | `{"completed": bool}` | as v1 | 403, 404 |
| `GET /api/pass-plan` | session | none | 200 `{"state": object \| null, "updatedAt": string \| null}` (nulls until the member saves one) | 401 |
| `PUT /api/pass-plan` | session | `{"state": object}`, the Pass Plan's own state (at most 32 KiB, stored as sent; Go doesn't look inside) | 200, same shape as GET | 400 `invalid_request` (missing, not an object, too large), 401 |
| `POST /api/quiz/attempts` | session | `{"scope": "<area id>"}` for an area quiz (10 questions), or `{"scope": "final", "areas": ["<area id>", …]}` for the final quiz (3 per area, 10 to 40; 1 to 60 distinct areas). Either may add `"set": "cbt"`, which asks only the CBT course's questions (Highway Code, National riding standard, CBT syllabus, ATB manual); without it the CBT-only questions are left out | 201 `{"id", "scope", "passMark", "questions": [{"id", "prompt", "options": [4 strings]}]}`: options shuffled for this attempt, no answers. Replaces the member's unfinished attempt at that scope; finished ones are kept as history | 400 `invalid_request` (unknown or repeated area, unknown set), 401, 503 `quiz_unavailable` (bank not seeded) |
| `GET /api/quiz/attempts?scope=<area id or final>` | session | — | 200 `{"attempts": [{"id", "score", "total", "answered", "passed", "finished": true, "startedAt", "finishedAt"}]}`: the member's finished quizzes at that scope, newest first (up to 50) | 400 `invalid_request` (unknown scope), 401 |
| `POST /api/quiz/attempts/{id}/answers` | session | `{"question": "<id>", "choice": 0-3}`, the option index as shown in this attempt | 200 `{"correct", "answer" (right option's index as shown), "explain", "source", "score", "answered", "total", "finished", "passed"}`; pass mark is 80%, rounded up | 400 `invalid_request` (question not in the attempt, bad choice), 401, 404 (not the member's attempt), 409 `already_answered`, 410 `quiz_changed` (question removed by a re-seed) |
| `GET /api/cbt/progress` | session | — | 200 `{"framework": "DVSA_CBT_GB", "baseline": bool, "objectives": [{"id", "status", "practical": "not_assessed", "attempts", "correct", "incorrect", "unsure", "misses", "recalls", "lastAttempt", "nextReview", "askInstructor"}]}`: every objective of the CBT course's interactive lessons, worked out from the member's answers. `status` is `not_started`, `explored`, `practising`, `needs_revision`, `understanding_demonstrated`, `retained` or `review_due`. It shares nothing with the Pass Plan or theory, and no answer changes `practical` | 401 |
| `PUT /api/cbt/explored/{objective}` | session | — | 204: the member opened that objective's explanation. Repeatable | 401, 404 (no such objective) |
| `POST /api/cbt/rounds` | session | `{"section": "B1", "kind": "practice" or "baseline"}` | 201 `{"id", "kind", "questions": [{"id", "kind": "choice" or "tap", "prompt", "options"}]}`: five questions on different objectives, no answers; a `tap` question's options are control ids. Missed objectives come first, then reviews that are due, each as the variation seen least. A baseline round is never counted as learned | 400 `invalid_request`, 401 |
| `POST /api/cbt/rounds/{id}/answers` | session | `{"question", "choice": index as shown, or null for "I'm not sure yet"}` | 200 `{"correct", "unsure", "answer", "explain", "chosenWhy", "help": "", "look_again" (missed twice running) or "support" (three times), "objective" (as in progress), "score", "answered", "total", "finished"}` | 400 `invalid_request`, 401, 404 (not the member's round), 409 `already_answered` |
| `POST /api/theory/attempts` | session | `{}` | 201 `{"id", "startedAt", "deadline", "now" (server clock), "passMark": 43, "questions": [50 × {"id", "topic", "prompt", "options": [4 strings], "sign"?, "alt"?}], "answers": {}, "flags": []}`: a practice theory test, 3 or 4 questions per topic, options shuffled for this attempt, no answers; the member's last finished test's questions are avoided where possible; deadline is 57 minutes on. Replaces the member's unfinished test | 401, 503 `theory_unavailable` (bank not seeded) |
| `GET /api/theory/attempts/current` | session | — | 200 the unfinished test, shaped as above, with the saved `answers` (question id → option index as shown) and `flags` (question ids), even past its deadline | 401, 404 (none) |
| `PUT /api/theory/attempts/{id}/answers/{question}` | session | `{"choice": 0-3 or null, "flagged": bool}`; null clears the answer | 204. Last write wins | 400 `invalid_request` (question not in the test, bad choice), 401, 404 (not the member's unfinished or finished test), 409 `test_over` (finished, or more than 30 seconds past the deadline) |
| `POST /api/theory/attempts/{id}/finish` | session | — | 200 `{"id", "score", "total", "passMark", "passed", "timedOut", "finishedAt", "topics": [{"topic", "right", "total"}], "questions": [{"id", "topic", "prompt", "options", "sign"?, "alt"?, "answer", "explain", "source", "choice" (null if unanswered)}]}`. Unanswered questions count as wrong. Finishing again returns the same result | 401, 404, 409 `unanswered` (before the deadline, with questions unanswered) |
| `GET /api/theory/attempts/latest` | session | — | 200 the member's most recently finished test, shaped as `finish` returns it; finished tests are kept and never change when the bank does | 401, 404 (none) |
| `GET /api/theory/attempts/{id}` | session | — | 200 one of the member's finished tests, shaped as `finish` returns it | 401, 404 (unfinished, someone else's or none) |
| `POST /api/theory/quizzes` | session | `{"topic": "<topic id>"}` | 201 `{"id", "topic", "title", "passMark": 9, "questions": [{"id", "topic", "prompt", "options", "sign"?, "alt"?}]}`: 10 random questions from the topic, no answers. Replaces the member's unfinished quiz on the topic if it could still be passed; one that can't (2 wrong) is kept and counts as a fail, so walking away from a quiz that's already failed doesn't save a run | 401, 404 (no such topic), 503 `theory_unavailable` |
| `POST /api/theory/quizzes/{id}/answers` | session | `{"question": "<id>", "choice": 0-3}` | 200 as for a Pass Plan quiz answer; passed with 9 of 10 right | 400 `invalid_request`, 401, 404 (not the member's quiz), 409 `already_answered` |
| `GET /api/theory/progress` | session | — | 200 `{"topics": [{"topic", "title", "streak", "target": 10, "proficient", "taken", "passed", "quizzes": [{"id", "score", "total", "answered", "passed", "finished", "startedAt", "finishedAt"}]}], "tests": [{"id", "score", "total", "passed", "timedOut", "finishedAt"}]}`: all 14 topics in the DVSA's order; `streak` is the quizzes passed in a row counting back from the newest, and 10 in a row is proficient; `quizzes` the newest 20 (a quiz still being taken isn't listed); `tests` the finished practice tests, newest first (up to 50) | 401 |
| `GET /api/theory/topics/{topic}` | session | — | 200 `{"topic", "title", "questions": [{"id", "topic", "prompt", "options", "sign"?, "alt"?, "answer", "explain", "source"}]}`: every question in one of the 14 topics, with answers, for study with instant feedback; questions and options in a new random order each time. Nothing is saved | 401, 404 (no such topic), 503 `theory_unavailable` (bank not seeded) |
| `GET /api/internal/cleanup` | cron (`Authorization: Bearer <CRON_SECRET>`) | none | 204 | 401 |

`User` is v1's shape with the Neon user id as `id` and `emailVerified` from Neon. `alpha` is true when the Neon Auth role includes `alpha` (the testers who see Alpha features; set in the Neon console). It is a display label only: no route allows or refuses anything by it. `reauthUntil` is always `null` (a JWT's `iat` moves on refresh, so it can't prove a recent sign-in). Removed since v1: every `/api/auth/*` route, `POST /api/account/reauth`, `POST /api/account/password`, `PATCH /api/account` (the name is edited in Neon from Next), `DELETE /api/account/sessions`, `DELETE /api/account` (now `/api/account/data`).

**Public allowlist** (exactly): `GET /api/health`, `GET /api/me`, `POST /api/webhooks/neon`.

**CSRF:** as v1 (unsafe methods need `Origin` equal to `PUBLIC_ORIGIN`), with one exception: `POST /api/webhooks/neon` may omit `Origin` because Neon calls it server to server. A foreign `Origin` is still 403 and the body must still be JSON. Its body may be up to 64 KiB (36 KiB elsewhere). Server-to-server calls from Next are not exempt: Next's `POST /account/delete/` forwards the browser's `Origin` (which it has already checked) on its `DELETE /api/account/data`.

### Deleting an account

`DELETE /api/account/data` deletes the member's account, in this order. Neon has self-service deletion switched off, so Go deletes the Neon user with a project-scoped Neon API key.

1. **Configured?** Without `NEON_API_KEY` or `NEON_PROJECT_ID` → 503 `unavailable`, nothing deleted (the server logs once at startup that account deletion is disabled). On a Vercel preview (`VERCEL_ENV=preview`) the branch is looked up first, and if it is the project's default or primary branch (or `GET /projects/{id}/branches/{branch}` doesn't say) → 503 `unavailable`, nothing deleted: a preview never deletes production users.
2. **Already deleted?** On this route only, a verified token whose user isn't in `neon_auth."user"` means the Neon user is already gone (typically Neon deleted it but its answer was lost, so Go said 502). Go re-runs the delete of our rows (step 4) and answers 204, without the recent-sign-in check (the sessions went with the user) and **without the email**: the address went with the Neon user, so none can be sent in this case.
3. **Recent sign-in:** the member's newest `neon_auth.session` (`max("createdAt")` for their `"userId"`) must be at most 10 minutes old, else 409 `{"error":"reauth_required","reason":"reauth"}` and nothing deleted. (If a concurrent delete removed the user meanwhile, this is step 2's 204 instead.) Next shows the "sign in again" step; the JWT has no session id and its `iat` moves on refresh, so Go checks the session table.
4. **Our data**, in one transaction: progress, the saved Pass Plan, quiz attempts, theory tests and topic quizzes, entitlements, the member row and the per-address mail-quota rows; audit rows are kept with `user_id` and `user_agent` cleared. Idempotent.
5. **The Neon user:** `DELETE {NEON_API_URL}/projects/{NEON_PROJECT_ID}/branches/{branch}/auth/users/{id}` with `Authorization: Bearer <NEON_API_KEY>` (it also removes their account, session and verification rows). `{branch}` is looked up once from `GET /projects/{NEON_PROJECT_ID}/endpoints/{ep-…}` (`endpoint.branch_id`), where `ep-…` is the first DNS label of `NEON_AUTH_BASE_URL`'s host, and cached. A 404 counts as already deleted by someone else (no error, but this request sends nothing), but only if the user has gone from `neon_auth."user"`; if the row is still there → 502 `retry` as below, and a log line (no key, id or address). Each call times out after 10 s and is bounded by the request. On failure → 502 `{"error":"upstream_failed","reason":"retry"}` with our rows already gone; the member presses "Try again" and the whole request repeats.
6. **Then**, only if this request's Neon delete removed the user (2xx, not 404), an `account.deleted` audit row (no user id) and the AccountDeleted email to the address read from `neon_auth."user"` before step 5; 204. So a double-click sends one email and writes one audit row, and both requests get 204. After success, the same token gets step 2's 204 and nothing more is sent.

Between a 502 and "Try again", the Neon user still exists while our rows are gone, so any member page or `GET /api/me` in that window creates the member again (a new entitlement and `signed_up` audit row); the retry then deletes it all, and a member who gives up instead is left with what looks like a new, empty account that still exists.

The key is never logged or returned in an error. `NEON_API_URL` defaults to `https://console.neon.tech/api/v2`. With the key and project set, `NEON_AUTH_BASE_URL`'s host must start with `ep-` or the server refuses to serve (`migrate` doesn't check this or `NEON_API_URL`).

### Neon webhook

One URL, `POST /api/webhooks/neon`, for every event type subscribed on the branch. Protocol per Neon's guide (https://neon.com/docs/auth/guides/webhooks); constants in `backend/internal/server/webhook.go`.

- **Authentication:** `Neon-Better-Auth-Signature` (detached EdDSA JWS) and `-Signature-Kid` verified over `<Neon-Better-Auth-Timestamp>.<base64url(raw body)>` against the branch JWKS, before the body is parsed. A timestamp more than 5 minutes from now, any missing signature header, or no `NEON_AUTH_BASE_URL` → 401 `invalid_signature`. `Neon-Better-Auth-Event-Id` and `-Event-Type` must be present and match the body's `event_id` and `event_type` (400 otherwise).
- **`send.magic_link`:** for `link_type` `sign-in` or `email-verification`, sends the branded "Your sign-in link for Drive Equals Balance" email with `event_data.link_url` exactly as Neon sent it, stating when it expires (from `expires_at`). The link must be on `NEON_AUTH_BASE_URL`'s host, with no user info, over https (http only when the base URL is http, as in development); otherwise 400. Other link types → 200, nothing sent.
  - **Address:** `user.email`, falling back to `event_data.email`. *Interim:* Neon's guide doesn't show where a first-time sign-in's address is; confirm on a real branch (Task 1) and drop the fallback if unused.
  - **Once per event:** the delivery claims the event id in `webhook_event` (state `pending`) before sending, and marks it `sent` once handled. A delivery that finds the event `pending` gets 503 (another delivery is sending; Neon retries); one that finds it `sent` gets 200 and sends nothing. A `pending` claim older than 30 s is abandoned and the next delivery takes it over. Rows are kept 24 h.
  - **Resend:** the send carries `Idempotency-Key: <event id>`, so a send repeated for the same event (a claim taken over after a send that did go out) delivers nothing more within Resend's 24 h window.
  - **Failure:** the send is bounded at 4 s (under Neon's 5 s default per attempt). If it fails or times out, the claim is deleted and the answer is 503, so Neon's retry can send.
  - **Quota:** over the per-address quota (5 an hour) → 200, nothing sent (marked handled).
  - **Invite mode:** in `SIGNUP_MODE=invite`, a `sign-in` link for an address that is neither a Neon user nor invited gets the invite-only email instead, with the same 200.
- **`user.before_create`:** `SIGNUP_MODE=open` → 200 `{"allowed":true}`. `invite` → `{"allowed":true}` for an invited address (case-insensitive), else 200 `{"allowed":false,"error_code":"INVITE_ONLY","error_message":"Sign-up is invite-only for now."}`. Database error → 503 (Neon then rejects the sign-up).
- Any other event type → 400. Responses never contain the link, token or address; logs carry only the event id and type.

### Cleanup

`GET /api/internal/cleanup` (hourly) also deletes the data of members whose Neon user no longer exists and whose member row is more than an hour old: progress, the saved Pass Plan, quiz attempts, theory tests and topic quizzes, entitlements and the member row go, audit rows are anonymised. Safety valve: if `neon_auth."user"` is empty, or more than 20% of members (and more than 5) would go at once, it deletes nothing and logs a warning (likely a wrong or broken branch, not members leaving).
