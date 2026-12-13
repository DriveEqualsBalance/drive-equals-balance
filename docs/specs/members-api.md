# Members API contract (v1, frozen)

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
- **Nav hint cookie:** whenever Go sets the session cookie it also sets `deb_signed_in=1` (`Path=/; SameSite=Lax; Max-Age` = session lifetime; **not** HttpOnly, `Secure` outside dev), and clears it whenever it clears the session cookie. It carries no identity and grants nothing: it only lets the statically rendered nav pick the account badge over "Log in" without a flash. A stale hint just leads to a 401 and `/login/`.
- **CSRF:** every POST, PUT, PATCH or DELETE must send `Origin` equal to `PUBLIC_ORIGIN` (dev `http://localhost:3000`), or get 403 `bad_origin`. No state changes on GET. Use `fetch` with `credentials: 'same-origin'`; never post HTML forms to `/api`.
- **Caching:** `Cache-Control: no-store` on every `/api` response.
- **Public allowlist** (exactly): `GET /api/health`, `GET /api/me`, `GET /api/auth/config`, `POST /api/auth/sign-up`, `POST /api/auth/verify-email`, `POST /api/auth/verify-email/resend`, `POST /api/auth/sign-in`, `POST /api/auth/sign-out`, `POST /api/auth/password/forgot`, `POST /api/auth/password/reset`. There's no `/api/auth/*` wildcard; each route is listed individually.

### 2 Shapes

```json
// User
{ "id": "usr_…", "email": "rider@example.com", "name": "Sam" | null,
  "emailVerified": true, "createdAt": "…" }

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
