# Spec: Drive Equals Balance Members Platform

Status: Draft v0.3 · 2026-12-06. **Superseded for v1** by `docs/specs/members-api.md` (2026-12-10): the site is now Next.js + Go, Go owns all of `/api`, and v1 sign-in is email + password. Passkeys, email codes, Google and the Cloudflare hosting plan remain the direction for later phases.
Owner: Craig

## 1. Summary

Extend the Drive Equals Balance site so riders can create an account and access exclusive content: member-only lessons, test-route breakdowns, downloadable guides and saved practice plans. Everything runs on Cloudflare, so hosting moves there from Vercel. Sign-in is **passwordless**: passkeys come first, with **Sign in with Google** as an option and a one-time email code as the fallback and the recovery route. Authentication is enforced by **middleware in front of every API route**, which blocks everything by default.

### Goals
- Anyone can sign up with just an email address, without creating a password.
- Members can sign in with a passkey (Face ID, Touch ID, Windows Hello, Android, or a security key).
- Members can sign up and sign in with their Google account.
- No API route can be reached without a session unless it's explicitly listed as public.
- Exclusive content can't be reached without a valid session, including by guessing a URL, viewing the page source or sharing a link.
- Everything (static site, API, database, media) runs on Cloudflare.
- Paid tiers can be added later without reworking the system.

### Non-goals (for v1)
- Other social sign-in (Apple, Facebook and so on). Google is in scope (§5.5); others can be added the same way later.
- Google One Tap and the Google Identity JavaScript library. v1 uses a plain redirect, so no Google scripts load on our pages (§5.5).
- Community features such as comments or forums.
- Native mobile apps.
- Taking payment. It's designed for (§9) but not built in v1 unless we decide otherwise.

---

## 2. Current state

| Area | Today |
|---|---|
| Build | Vite 8 multi-page app, vanilla JS, with no framework. The pages are `index.html`, `r1-series.html` and `test-plan/index.html`. |
| Rendering | Client-side template strings set through `innerHTML` (`src/main.js`, `src/r1-series.js`, `src/test-plan.js`) |
| Hosting | **Vercel**, as a static site. `www.driveequalsbalance.com` is served by Vercel (`server: Vercel`), and the apex redirects to `www` with a 307. There's no `wrangler` config and no backend. |
| DNS | Cloudflare nameservers. The apex and `www` records point at Vercel and are DNS-only (not proxied). |
| Content | YouTube embeds, which are all public |
| Third-party scripts | Google Analytics (gtag), Contentsquare/Hotjar |

**What this means for the design:**
1. Anything in `dist/` is public. Exclusive content can never be bundled into the static build. It has to come from a server endpoint that checks the session first.
2. YouTube, even with unlisted videos, can't enforce membership. Exclusive video has to move to a host that supports signed playback (§7).
3. The site builds HTML with `innerHTML`. Once user data appears on the page (names, emails), it has to be escaped, or else rendered with `textContent`/DOM APIs (§8.6).

---

## 3. Architecture
`
```
                 ┌──────────────────────────── Cloudflare ────────────────────────────┐
 Browser ──────▶ │  Worker static assets (Vite build: marketing + members shells)     │
   │             │                                                                    │
   │  /api/*     │  Worker (run_worker_first for /api/*)                              │
   └───────────▶ │   ▼ auth middleware: resolve session, deny by default (§5.6)       │
                 │   ├─ /api/auth/*      Better Auth (passkeys, email OTP, Google)    │
                 │   ├─ /api/me, /api/account/*                                       │
                 │   ├─ /api/content/*   entitlement check → content metadata          │
                 │   └─ /api/media/*     issue signed Stream tokens / R2 downloads    │
                 │                                                                    │
                 │  D1 (SQLite)    users, passkeys, sessions, entitlements, content   │
                 │  KV (optional)  rate-limit counters / cache                        │
                 │  Stream         exclusive video, signed URLs only                  │
                 │  R2 (private)   PDFs and downloads, streamed via the Worker        │
                 │  Turnstile      bot protection on sign-up and email-code requests  │
                 │  WAF / Rate limiting rules on /api/auth/*                          │
                 └────────────────────────────────────────────────────────────────────┘
                          │
                          ├──▶ Transactional email (Cloudflare Email Service, or Resend/Postmark)
                          └──▶ Google OAuth 2.0 / OpenID Connect (accounts.google.com)
```

### 3.1 Hosting: move from Vercel to Cloudflare Workers with static assets
**Decision:** move off Vercel to Cloudflare (decided 2026-12-06). Use **one Worker with static assets**, which is what Cloudflare recommends for new full-stack projects (over Pages):
- `wrangler.jsonc` sets `assets.directory = "./dist"`, `not_found_handling = "404-page"` and `run_worker_first = ["/api/*"]`. Static pages are served straight from the edge, and only `/api/*` runs the Worker.
- `@cloudflare/vite-plugin` runs the Worker inside `workerd` during `vite dev`, with local D1 and R2. That gives one dev command, and the dev runtime matches production.
- It gets Cron Triggers (for session and OTP cleanup, and entitlement expiry) and Durable Objects if we ever need them.
- Pull requests get preview URLs through Workers Builds (Git integration) preview versions.

Pages with Functions would also work. But Cloudflare's new features now arrive on Workers first, so there's no reason to start a new project on Pages.

**Cutover** (Phase 0, no downtime):
1. Deploy the Worker on its `*.workers.dev` URL and check every existing page against Vercel.
2. In Cloudflare, attach `www.driveequalsbalance.com` and `driveequalsbalance.com` as **Custom Domains** on the Worker. This replaces the Vercel DNS records and makes them proxied.
3. Add a Redirect Rule from the apex to `www` with a 301, replacing Vercel's 307.
4. Keep the Vercel project for a week as a rollback option, then remove it and its DNS verification records.

### 3.2 Auth library choice

| Option | Runs on Cloudflare | Passkeys | Email OTP | Cost | Notes |
|---|---|---|---|---|---|
| **Better Auth** (recommended) | Yes, Workers + D1 | Plugin (built on SimpleWebAuthn) | Plugin | Free (OSS) | Self-hosted. User data stays in our D1. Proven session, CSRF and rate-limit handling, so we don't write the crypto ourselves. |
| Hand-rolled with `@simplewebauthn/server` | Yes | Yes | Build it | Free | Most control, but every security edge case is ours to get right. Not recommended. |
| Clerk / Stytch / WorkOS AuthKit | Hosted elsewhere, with Workers SDKs | Yes | Yes | Per-MAU pricing | Least security code to maintain, but user data and the login UI live with a third party, and there's a vendor dependency. |
| Cloudflare Access | Yes | Partly | Yes | Per seat beyond the free tier | Built for staff and zero-trust use. It doesn't fit public consumer sign-up. |

**Decision:** Better Auth in the Worker, with D1. Google sign-in uses Better Auth's built-in Google provider (§5.5). If we later want to hand off auth entirely, Clerk is the fallback, and the entitlement and content layers (§6, §7) don't depend on the auth provider.

### 3.3 Frontend
Keep vanilla JS and Vite. Add these pages:
- `login.html`: email entry, the "Sign in with passkey" button, passkey autofill, and a "Continue with Google" button that follows Google's branding guidelines
- `members.html`: members home and content catalogue
- `account.html`: profile, passkeys, connected Google account, active sessions, delete account
- `watch.html?id=…`: player page for one piece of content

These pages are **shells only**. They hold no exclusive content and fetch everything from `/api/*` after loading. Add them to `rollupOptions.input` in `vite.config.js`.

Update the nav (`src/site-nav-html.js`) to show "Sign in" or "Members" based on the result of `GET /api/me`. That response is cached in memory per page load.

---

## 4. Domain and passkey configuration

Passkeys are permanently tied to a **Relying Party ID**, which is the site's domain. If the domain changes after members register, **every passkey stops working.**

The production domain is **`driveequalsbalance.com`** (on Cloudflare DNS), and the canonical host is `www`.

| Setting | Production value |
|---|---|
| WebAuthn `rpID` | `driveequalsbalance.com` (the registrable domain, so passkeys work on both the apex and `www`, and on any future subdomain) |
| WebAuthn `rpName` | `Drive Equals Balance` |
| Expected origin | `https://www.driveequalsbalance.com` |
| Better Auth `baseURL` | `https://www.driveequalsbalance.com` |
| Better Auth `trustedOrigins` | `https://www.driveequalsbalance.com` |

- Every auth request should happen on `www`. The apex only redirects there, so the session cookie and origin checks only ever see a single host.
- Preview and `*.workers.dev` deployments use their own `rpID` and origin from environment variables, and their passkeys won't carry over to production. That's expected. Never let preview environments use the production `rpID`.
- Local dev uses `rpID = localhost`, which browsers allow over plain `http`.

---

## 5. Authentication spec

### 5.1 Methods
1. **Passkey (primary).** Uses WebAuthn discoverable credentials with `userVerification: "required"`, so the device unlock (biometric or PIN) counts as a second factor. Passkeys are phishing-resistant by design.
2. **Email one-time code (fallback and recovery).** A 6-digit code, valid for 10 minutes, usable once, with at most 5 attempts.
   - We use **codes rather than magic links**. Corporate email scanners often "click" links before the user does, which uses up single-use tokens. Links also break when someone requests a link on a laptop and opens it on their phone. If we add magic links later, the link must open a confirm page that submits a POST, and must never sign the user in on GET.
3. **Sign in with Google (optional).** Uses OAuth 2.0 / OpenID Connect through a redirect. It can create a new account or sign in to an existing one, subject to the linking rules in §5.5.

### 5.2 Flows

**Sign up (new user)**. With Google, see §5.5. With email:
1. The user enters their email on `/login`. A Turnstile check runs invisibly.
2. `POST /api/auth/email-otp/send`. The response is identical whether or not the account exists, so it can't be used to find out who's registered.
3. The user enters the code. The server creates the user, marks the email verified and starts a session.
4. **We immediately ask the user to create a passkey** ("Sign in faster next time"). They can skip, and we ask again on later sign-ins until they have one.

**Sign in (returning user)**
- **Passkey autofill:** The email field uses `autocomplete="username webauthn"` with conditional mediation, so the browser offers saved passkeys straight away.
- **Explicit button:** "Sign in with passkey" triggers a modal WebAuthn prompt.
- **Google:** "Continue with Google" (§5.5).
- **Fallback:** "Email me a code" runs the OTP flow.

**Account recovery**
- A user who loses every device signs in with an email code (or with Google, if it's connected), then registers a new passkey.
- A user who loses access to their Google account can still sign in with an email code to the account email.
- The account page lists passkeys (device name, created date, last used) and lets the user rename or remove each one.
- Adding or removing a passkey sends a notification email ("A new passkey was added to your account").

**Sign out**
- "Sign out" revokes the current session on the server.
- "Sign out everywhere" revokes all of the user's sessions.

### 5.3 Sessions
- Sessions are stored in D1 (`session` table). The cookie holds only a random token.
- Cookie: `__Host-deb_session`; `HttpOnly; Secure; SameSite=Lax; Path=/`; no `Domain` attribute.
- Lifetime: 30 days, extended while active (refreshed when less than 7 days remain). Absolute maximum 90 days, after which the user must re-authenticate.
- **Step-up re-authentication** (a passkey or code within the last 10 minutes) is required to delete the account, change the email, or remove the last passkey.
- The session ID is rotated on every sign-in.

### 5.4 Email change
The new address has to be verified with a code before the change takes effect. The old address is notified and gets a link to report that the change wasn't them.

### 5.5 Sign in with Google

**How it works:** We use Better Auth's built-in Google provider, which runs the OAuth 2.0 authorization-code flow with PKCE and OpenID Connect. It's a **full-page redirect**: no Google JavaScript is loaded on our pages, so the CSP stays tight and nothing from Google runs on member pages.

**Flow**
1. The user clicks "Continue with Google" on `/login`. The page calls `POST /api/auth/sign-in/social` with `{ provider: "google", callbackURL: "/members.html" }` and navigates to the Google URL it gets back.
2. Better Auth sets short-lived, signed `state` and PKCE cookies (`SameSite=Lax`, so they survive the top-level redirect back from Google).
3. Google shows its account picker (`prompt=select_account`), then redirects to `https://www.driveequalsbalance.com/api/auth/callback/google`.
4. The callback checks `state`, swaps the code for tokens using the PKCE verifier, and validates the ID token: issuer, audience (our client ID), expiry and signature.
5. Better Auth finds or creates the user (linking rules below), creates a session, rotates the cookie, and redirects to `callbackURL`. `callbackURL` must be a same-origin path; anything else is rejected, so the callback can't be used as an open redirect.

**Scopes:** only `openid email profile`. No offline access and no refresh tokens. We need Google only to confirm who the user is, never to call Google APIs for them. Any tokens Better Auth stores in the `account` table are encrypted, or not kept at all (check the option when implementing).

**Identity:** a Google account is identified by its `sub` claim (stored as `account.accountId`), **never by email**. If someone changes the email on their Google account, it still maps to the same member.

**Account linking.** These rules prevent account takeover through an email address that matches an existing account.

| Situation | Behaviour |
|---|---|
| No existing user with this email | Create the user. Require `email_verified: true` from Google, and refuse sign-in otherwise. Grant the `member` entitlement as usual. |
| An existing user with the same email, **and** the address is `@gmail.com`/`@googlemail.com` or the ID token has an `hd` (Google Workspace) claim | Auto-link. Google controls these addresses, so Google's verification is authoritative. Send a "Google sign-in was added to your account" email. |
| An existing user with the same email, and any other address (a personal domain registered as a Google account) | **No auto-linking.** Show "This email already has an account". Send a sign-in code to that address; once the code is verified, link Google. This prevents takeover through domains that have changed hands. |
| A signed-in user clicks "Connect Google" on the account page | Requires step-up re-authentication (§5.3), then links even if the Google email is different. The account email doesn't change. |

The middle and bottom rows of that table are enforced in a Better Auth hook that runs before linking (check the exact mechanism when implementing), and they're covered by tests.

**After sign-up:** Google users get the same "add a passkey" prompt, but softer: they can carry on using Google without being asked again on every sign-in.

**Unlinking:** "Disconnect Google" on the account page requires step-up. It's always allowed, because the email code still works as a way in.

**Profile data:** we store the name and email only. We don't store the profile picture.

**Google Cloud setup** (Phase 0/1)
- Create a Google Cloud project for Drive Equals Balance. The OAuth consent screen is set to **External**, with the app name, support email, authorised domain `driveequalsbalance.com`, and **links to the privacy policy and terms pages**. Those pages must be live before the app can be published.
- Set the publishing status to **In production**. In Testing mode only listed test users can sign in. The basic scopes don't need Google's sensitive-scope review. Adding a logo triggers brand verification, which takes a few days.
- Create separate OAuth clients:

  | Client | Authorised redirect URI |
  |---|---|
  | Production | `https://www.driveequalsbalance.com/api/auth/callback/google` |
  | Staging | `https://staging.driveequalsbalance.com/api/auth/callback/google` |
  | Local | `http://localhost:5173/api/auth/callback/google` |

  Google needs exact redirect URIs and doesn't allow wildcards, so per-PR preview URLs can't use Google sign-in. Test Google sign-in on the fixed staging host; on dynamic previews the button is hidden.
- `GOOGLE_CLIENT_ID` is a variable, and `GOOGLE_CLIENT_SECRET` is a Worker secret, set separately for each environment.

### 5.6 Enforcement: auth middleware in front of the API

Authentication is enforced **once, in front of every route**, not inside each handler. Authorisation (tier and resource checks) stays in the handlers, because only they know which resource is being requested.

```
request ─▶ Worker
            │  /api/* only (run_worker_first); everything else is a static asset
            ▼
     [1] security middleware   headers, request id, Cache-Control: no-store,
            │                  Origin check on POST/PUT/PATCH/DELETE
            ▼
     [2] auth middleware       resolve session from cookie → c.set('user', …)
            │                  route not on the public allowlist and no session → 401
            ▼
     [3] route handler         requireTier(...) / resource checks → 403
```

**Rules**
1. **Deny by default.** Every `/api/*` route needs a valid session unless it matches the **public allowlist**, which lives in one file (`worker/middleware/public-routes.js`):

   | Method | Path | Why it's public |
   |---|---|---|
   | any | `/api/auth/*` | Sign-in endpoints (OTP, passkey, Google redirect and callback). Better Auth enforces its own rules. |
   | GET | `/api/health` | Uptime check. Returns no data. |
   | GET | `/api/me` | Returns `{ user: null }` when signed out, so the nav can show "Sign in". |

   Adding a route to the allowlist needs a code-review sign-off, and the PR has to say why.
2. **Sessions are resolved once.** The middleware calls `auth.api.getSession()` with the request headers and stores `user` and `session` on the request context. Handlers never read cookies themselves.
3. **Handlers fail closed as well.** Handlers get the user through `currentUser(c)`, which throws a 401 if the user is missing. If a route is wrongly allowlisted, its handler still refuses the request rather than running with no user.
4. **Unknown routes return 401, not 404.** An anonymous request to a route that doesn't exist gets 401, so route names can't be discovered by probing. Signed-in users get a normal 404.
5. **Paths are matched safely.** The allowlist is matched against the pathname as Hono's router sees it, after URL parsing: exact segments, case-sensitive, no prefix tricks (so `/api/authx` doesn't match `/api/auth/*`). Requests that contain encoded slashes (`%2F`) or dot segments in the path are rejected with 400.
6. **Authorisation helpers.**
   - `requireTier('member')` is route-level middleware for routes where the whole route needs a tier.
   - `canAccess(user, content)` covers content whose tier depends on the row loaded.
   - Both return 403. Neither can stand in for step 2.
7. **There's only one way in.** The API is reachable only through this Worker. The Worker has no other routes, and no other service talks to D1 or R2. That's what makes middleware enforcement enough, unlike a separate gateway in front of an API that can still be reached directly.

**Tests (required in CI)**
- A test walks every registered route in Hono's `app.routes` and asserts that each non-allowlisted route returns **401 with no cookie** and **401 with an expired or revoked session**.
- Tests for path tricks: `/api/Auth/…`, `/api/auth/../content`, `/api/content%2F…` and a trailing `/` must not get past the middleware.

---

## 6. Data model (D1)

Better Auth manages its core tables (`user`, `session`, `account`, `verification`, `passkey`). A connected Google sign-in is a row in `account` with `providerId = 'google'` and `accountId` = Google's `sub`. We add:

```sql
-- What a user is allowed to access. Decoupled from payments.
CREATE TABLE entitlement (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  tier         TEXT NOT NULL,            -- 'member' | 'premium' | ...
  source       TEXT NOT NULL,            -- 'signup' | 'stripe' | 'manual' | 'promo'
  source_ref   TEXT,                     -- e.g. stripe subscription id
  starts_at    INTEGER NOT NULL,
  ends_at      INTEGER,                  -- NULL = no expiry
  created_at   INTEGER NOT NULL
);
CREATE INDEX entitlement_user ON entitlement(user_id);

-- Catalogue of exclusive content (metadata only; media lives in Stream/R2).
CREATE TABLE content (
  id            TEXT PRIMARY KEY,
  slug          TEXT UNIQUE NOT NULL,
  title         TEXT NOT NULL,
  summary       TEXT,
  kind          TEXT NOT NULL,           -- 'video' | 'download' | 'article'
  required_tier TEXT NOT NULL,           -- min tier to access
  stream_uid    TEXT,                    -- Cloudflare Stream video id
  r2_key        TEXT,                    -- private R2 object key
  body_md       TEXT,                    -- article body (rendered server-side, sanitised)
  published_at  INTEGER,                 -- NULL = draft
  sort_order    INTEGER DEFAULT 0
);

-- Member progress (e.g. watched, saved practice plans from /test-plan)
CREATE TABLE progress (
  user_id     TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  content_id  TEXT NOT NULL REFERENCES content(id) ON DELETE CASCADE,
  completed   INTEGER DEFAULT 0,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, content_id)
);

-- Security-relevant events, retained 12 months.
CREATE TABLE audit_log (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  event       TEXT NOT NULL,             -- 'signin.passkey' | 'signin.otp' | 'signin.google' | 'google.linked' | 'google.unlinked' | 'google.link_refused' | 'passkey.added' | 'session.revoked' | 'authz.denied' | ...
  ip_hash     TEXT,                      -- SHA-256(ip + secret salt), not raw IP
  user_agent  TEXT,
  created_at  INTEGER NOT NULL
);
CREATE INDEX audit_user ON audit_log(user_id, created_at);
```

Every new account gets a `member` entitlement (`source = 'signup'`), so free membership works on day one. Paid tiers only add rows (§9).

Migrations go in `migrations/` and are applied with `wrangler d1 migrations apply`.

---

## 7. Gated content

### 7.1 Access rule
- The session is already enforced by the auth middleware (§5.6) before any content handler runs.
- The handler then calls `canAccess(currentUser(c), content)`. That checks for an active entitlement with `tier >= content.required_tier`, where `now` falls between `starts_at` and `ends_at`. If the check fails, the handler returns 403.
- The checks run **only on the server**. The client receives content only after both pass.
- The catalogue endpoint returns metadata for locked items (title and summary), but never media IDs, R2 keys or article bodies.

### 7.2 Video: Cloudflare Stream
- Upload exclusive videos to Stream with **`requireSignedURLs: true`**.
- `GET /api/media/video/:contentId` checks access, then returns a **signed token valid for about 1 hour**. The token is signed locally with a Stream signing key held as a Worker secret, so playback start doesn't need an extra API call.
- Restrict allowed origins on each video to `www.driveequalsbalance.com` (plus the preview host while testing).
- Embed with the Stream player iframe or `<stream>` element, using the token as the video ID.
- Public teaser content can stay on YouTube.

### 7.3 Downloads: R2
- Use a private bucket that has **no public bucket URL**.
- `GET /api/media/download/:contentId` checks access and then streams the object from the R2 binding with `Content-Disposition: attachment`. A short-lived presigned URL (≤5 minutes) is an alternative for large files.

### 7.4 Articles
Store articles as Markdown in D1 (or R2) and render them to HTML on the server through a sanitiser with an allowlist, before returning them. Never pass raw Markdown-to-HTML output to `innerHTML`.

### 7.5 Content management (v1)
There's no admin UI in v1. Content rows are managed through `wrangler d1 execute` with SQL seed files committed in `content/seed/*.sql`, and videos are uploaded in the Stream dashboard. An admin UI (behind a separate `admin` role and Cloudflare Access) is a later phase.

---

## 8. Security requirements

### 8.1 Transport and headers
Set these in `public/_headers` for the static pages, and in the security middleware (§5.6, step 1) for the API:
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `Content-Security-Policy` on members, account, login and watch pages: `default-src 'self'; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com https://customer-<code>.cloudflarestream.com; img-src 'self' data: https:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`
- Google sign-in uses a top-level redirect, so the CSP needs no Google origins. If we ever add One Tap, the CSP has to be widened to allow `accounts.google.com` for scripts and frames, and that needs its own review.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` locked down (allowing `publickey-credentials-get=(self)` and `publickey-credentials-create=(self)`)
- `Cache-Control: no-store` on all authenticated `/api/*` responses

### 8.2 Third-party scripts
GA, Contentsquare and Hotjar **must not load on `/login`, `/account`, `/members` or `/watch`**. Session-replay tools can record what members type and the exclusive content on screen. They stay on the marketing pages only.

### 8.3 CSRF
- `SameSite=Lax` cookies.
- Every state-changing request must be a POST, PUT or DELETE with a JSON body, and the `Origin` header must be `https://www.driveequalsbalance.com` (Better Auth enforces this through `trustedOrigins`).
- No state changes happen on GET. The one exception is the OAuth callback (`GET /api/auth/callback/google`), which Google requires to be a GET. It's protected by the single-use `state` value and the PKCE verifier tied to the browser that started the sign-in.

### 8.4 Abuse and rate limiting
- **Turnstile** on email-code requests and sign-up.
- Cloudflare **rate-limiting rules** on `/api/auth/*`: e.g. 10 requests/min per IP on OTP send, 5 code-verify attempts per OTP, and 20 requests/min per IP on the Google sign-in start and callback.
- Repeated 401 and 403 responses from one IP to `/api/content` or `/api/media` trigger a WAF challenge, which slows down URL guessing.
- Per-email throttle: at most 5 codes per hour per address, so the site can't be used to flood someone's inbox.
- After 5 failed verifies, the code is invalidated.

### 8.5 Secrets and tokens
- All secrets are set with `wrangler secret put` and never committed. This covers the Better Auth secret, Google OAuth client secret, Stream signing key, email API key, Turnstile secret and audit salt. Local secrets go in `.dev.vars`, which is gitignored.
- OTPs and session tokens are stored **hashed**, and compared in constant time.
- Separate secrets for preview and production.

### 8.6 XSS
- Any user-controlled value (name, email, passkey label) is rendered with `textContent`, or passed through a shared `escapeHtml()` helper before going into a template string.
- Add a lint rule or a code-review checklist item: no `${userValue}` inside `innerHTML` without escaping.

### 8.7 Privacy and compliance (UK GDPR / PECR)
- Collect the minimum data: email, optional display name, passkeys, sessions, and the Google account ID for members who use Google.
- Publish a privacy policy page explaining the data held, its purpose, retention, and the processors (Cloudflare and the email provider). It must also say what we receive from Google sign-in (name, email and Google account ID) and that we don't access anything else. **Google requires this page before the OAuth app can go to production.**
- Publish a terms page, which Google also requires.
- **Data export** (`GET /api/account/export`, returns JSON) and **account deletion** (with step-up re-authentication), which cascades to every user row. Audit rows are anonymised rather than deleted.
- The existing analytics need a cookie-consent banner under PECR. This is a separate piece of work, but it should land before launch.

### 8.8 Pre-launch security checklist
- [ ] Dependency audit, and Better Auth pinned to an exact version
- [ ] The route-walk test (§5.6) passes: every non-allowlisted route returns 401 anonymously, and the allowlist matches the table in §5.6 exactly
- [ ] Path-trick tests pass (case, `..`, `%2F`, trailing slash)
- [ ] Every `/api/content` and `/api/media` route tested with too low a tier (expect 403)
- [ ] Google: tampered `state`, a replayed callback, and an off-origin `callbackURL` are all rejected
- [ ] Google linking: auto-links for a Gmail address; refuses and asks for an email code for a non-Google-domain match; refuses when `email_verified` is false
- [ ] Test that a Stream URL without a valid token fails to play
- [ ] OTP brute-force and email-enumeration checks
- [ ] Header scan (securityheaders.com / Mozilla Observatory)
- [ ] Session revocation shown to take effect immediately
- [ ] Passkey flows tested on iOS Safari, Android Chrome, macOS Safari/Chrome and Windows Chrome/Edge
- [ ] External review or light pen test of the auth endpoints, if budget allows

---

## 9. Future: paid membership (designed for, not in v1)
- Stripe Checkout and the Customer Portal; no card data touches our system.
- `POST /api/billing/checkout` creates a Checkout Session. A webhook at `/api/billing/webhook` checks the Stripe signature and inserts or updates `entitlement` rows (`source = 'stripe'`, `ends_at` = end of the current period).
- Access checks still read only `entitlement`, so the content code doesn't change.

---

## 10. API surface (v1)

Anything not marked **public** goes through the auth middleware (§5.6). The allowlist is exactly the rows marked public.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| * | `/api/auth/*` | **public** | Better Auth: OTP send/verify, passkey register/authenticate, Google sign-in (`/sign-in/social`, `/callback/google`), linking, sign-out, sessions |
| GET | `/api/health` | **public** | Liveness |
| GET | `/api/me` | **public** | `{ user, tiers }` or `{ user: null }` |
| GET | `/api/content` | session | Catalogue of published content, each item marked locked or unlocked |
| GET | `/api/content/:slug` | session + tier | Content detail (article body or media reference) |
| GET | `/api/media/video/:id` | session + tier | Signed Stream token |
| GET | `/api/media/download/:id` | session + tier | Streamed file |
| POST | `/api/progress/:id` | session | Mark complete |
| GET | `/api/account/passkeys` | session | List passkeys |
| PATCH/DELETE | `/api/account/passkeys/:id` | session (+ step-up for the last one) | Rename or remove |
| GET | `/api/account/connections` | session | Connected sign-in methods (Google, if connected) |
| DELETE | `/api/account/connections/google` | session + step-up | Disconnect Google |
| GET | `/api/account/export` | session | GDPR data export |
| DELETE | `/api/account` | session + step-up | Delete account |

---

## 11. Repo changes

```
worker/
  index.js                # Hono app: mounts middleware in order, routes, scheduled() cleanup
  auth.js                 # Better Auth config: D1, passkey, email OTP, Google provider, linking hook
  middleware/
    security.js           # headers, request id, no-store, Origin check (§5.6 step 1)
    auth.js               # session resolution + deny-by-default (§5.6 step 2)
    public-routes.js      # the allowlist, and nothing else
  lib/access.js           # currentUser(), requireTier(), canAccess()
  routes/                 # me, content, media, progress, account
test/
  auth-middleware.test.js # route-walk + path-trick tests (vitest + @cloudflare/vitest-pool-workers)
src/members.js, src/login.js, src/account.js, src/watch.js
src/lib/escape-html.js, src/lib/api.js
login.html, members.html, account.html, watch.html, privacy.html, terms.html
migrations/0001_init.sql
content/seed/*.sql
public/_headers
wrangler.jsonc            # main = worker/index.js; assets (dist, run_worker_first /api/*); D1, R2, KV bindings; cron; vars per env
.dev.vars                 # gitignored
```

New dependencies: `better-auth`, its passkey and email-OTP plugins (Google is built in), `hono`, `wrangler`, `@cloudflare/vite-plugin`, `vitest` and `@cloudflare/vitest-pool-workers` (dev), plus a sanitiser for articles. Check current package names and versions when implementation starts.

Local dev: run `vite dev` with `@cloudflare/vite-plugin`. The Worker and `/api/*` run in `workerd`, with local D1 and R2 state. Deploy with `vite build && wrangler deploy`, or through Workers Builds on push to `main`.

---

## 12. Delivery phases

| Phase | Scope | Exit criteria |
|---|---|---|
| **0. Foundations** | Move the existing site from Vercel to a Cloudflare Worker with static assets (§3.1 cutover); `wrangler.jsonc`; D1, R2 and KV created; `worker/` scaffold; `_headers`; analytics removed from the new pages; email provider set up with SPF, DKIM and DMARC on `driveequalsbalance.com`; security and auth middleware with the route-walk test running in CI; `staging.driveequalsbalance.com` environment; Google Cloud project and OAuth clients created | The site is served by Cloudflare on `www.driveequalsbalance.com`, with no visual changes; `/api/health` responds in production and preview |
| **1. Accounts** | Email-OTP sign-up and sign-in, passkey registration and sign-in (including autofill), Google sign-in with linking rules, privacy and terms pages, Google consent screen moved to production, sessions, sign-out (one or all), account page, passkey management, notification emails, audit log, Turnstile and rate limits | A new user can sign up, add a passkey, and sign in on a second device with an email code then a passkey. A Google user can sign up, and an existing Gmail-address member is linked automatically on their first Google sign-in. |
| **2. Gated content** | Content table and seed, members catalogue, Stream signed playback, R2 downloads, progress, nav shows sign-in state | Exclusive video plays only for signed-in members; direct or URL-guessing access fails |
| **3. Hardening and launch** | §8.8 checklist, data export and deletion, cookie consent | Checklist complete; soft launch to a small group |
| **4. Paid tiers (optional)** | Stripe (§9), premium tier | Webhook-driven entitlements tested end to end in Stripe test mode |

---

## 13. Open questions
1. **Free or paid**: is v1 membership free (sign up and get access), or does it need payment from day one?
2. **Content**: what exclusive content is planned for launch (videos, PDFs, articles), and roughly how many hours of video? This drives the Stream cost estimate.
3. **Email sender**: which address should emails come from (e.g. `hello@…`), and do you have a preferred provider? Cloudflare Email Service is the default; Resend is the alternative.
4. **The `/test-plan` test-feedback tool**: should signed-in members be able to save practice plans to their account?
5. **Analytics**: are you happy to drop GA, Contentsquare and Hotjar from member pages (recommended), or do you want privacy-safe analytics there, such as Cloudflare Web Analytics?
6. **Google consent screen**: who will own the Google Cloud project, and which support email should appear on the consent screen? Do you want the logo shown? That needs brand verification, which takes a few days.

### Resolved
- **Production domain**: It's `driveequalsbalance.com`, on Cloudflare DNS, with the site currently hosted on Vercel (§2, §4).
- **Hosting**: Move to a Cloudflare Worker with static assets (§3.1).
- **Auth enforcement**: Deny-by-default middleware in front of the API (§5.6).
- **Social sign-in**: Google is in v1 (§5.5).
