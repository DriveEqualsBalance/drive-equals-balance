# Neon Auth setup guide

You do this part yourself, in Vercel, Neon, Google Cloud, Resend and the Vercel Firewall. The only automated part is the preview branches' Auth settings, which a preview build sets itself (section 9). The build tasks that need a real Neon branch or Google client wait for sections 1 to 4. Work through the sections in order.

Console wording below follows Neon's docs as of 2026-12-14 (<https://neon.com/docs/auth/overview>, `/guides/setup-oauth`, `/guides/webhooks`, `/production-checklist`, `/branching-authentication`). Neon changes its console often. Where the docs don't name a button, this guide describes the setting instead. If a label differs from what you see, go by the description.

**Secrets rule.** Secret values (the Resend key, the Google client secret, cookie secret, any Neon API key) go only in the Vercel dashboard, the Neon console, or git-ignored `.env.local` files. Never paste them into chat, a commit, or an issue. This guide lists variable names only.

## Variable names used by this work

| Where | Variable | What it is |
|---|---|---|
| web (Next.js) | `NEON_AUTH_BASE_URL` | The branch's Auth URL. |
| web (Next.js) | `NEON_AUTH_COOKIE_SECRET` | A long random string (at least 32 characters) that signs the session cookie. Required by `@neon/auth`'s Next.js guide, at build time as well as at runtime. Generate one yourself (for example `openssl rand -base64 32`); use a different one per environment. Secret. |
| web (Next.js), previews only | `NEON_API_KEY`, `NEON_PROJECT_ID`, `SIGNUP_MODE` | Read by the preview build's `scripts/neon-preview-auth.mjs` (section 9). The same project-level variables the api uses, so nothing extra to add if they are set for both services. |
| web (Next.js), previews only | `VERCEL_AUTOMATION_BYPASS_SECRET` | Set by Vercel itself when **Protection Bypass for Automation** is on (section 9). You don't add it. Secret. |
| api (Go) | `NEON_AUTH_BASE_URL` | Same value as the web service for that branch. Go uses it to find the signing keys and to check tokens. |
| api (Go) | `DATABASE_URL` | Pooled Postgres connection string for the same Neon branch. The build's `go run . migrate` uses it too (Go doesn't read `DATABASE_URL_UNPOOLED`). |
| api (Go) | `RESEND_API_KEY` | Sending-only Resend key (already used by the API). |
| api (Go) | `NEON_API_KEY` | A **project-scoped** Neon API key. Go uses it only to delete a member's Neon user when they delete their account. Secret. Section 8. |
| api (Go) | `NEON_PROJECT_ID` | The Neon project id (not secret). Section 8. |
| api (Go) | `SIGNUP_MODE` | `open` or `invite` (already used by the API). |
| api (Go) | `MAIL_MODE`, `MAIL_FROM` | `MAIL_MODE=resend` outside development, and the From address on your Resend domain (see `backend/README.md`). Unchanged. |
| api (Go) | `CRON_SECRET` | 16+ random characters; Vercel's hourly schedule sends it to the cleanup route. Already used. Secret. |
| Vercel (set by the Neon integration) | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Pooled and direct connection strings. |

Local files, both git-ignored (the repo's `.gitignore` has `*.local`, which covers them):

- `.env.local` in the repo root, read by Next.
- `backend/.env.local`, read by Go (it can start from `backend/.env.example`).

---

## 1. Add Neon to the Vercel project

1. Open the Vercel dashboard and choose this project.
2. Go to the **Storage** tab (or **Integrations**, then the **Marketplace**) and add **Neon** (Postgres). Follow the prompts to create a new Neon project, or connect an existing one. Pick an AWS region (Neon Auth is AWS only).
3. When asked which environments to connect, tick **Production** and **Preview** (Development is optional, see section 2).
4. In the Neon integration settings, turn on creating **a database branch for each preview deployment** (the integration describes this as a branch per preview).
5. Open the project's **Settings**, then **Environment Variables**. Check that `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` exist for **Production** and for **Preview**. Don't reveal or copy the values.

**You're done when** the Vercel environment variables page shows `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for both Production and Preview, and the Neon console lists your project with a `main` (production) branch.

## 2. Enable Neon Auth and make a `dev` branch

1. Open the Neon console (<https://console.neon.tech>) and choose the project the integration created.
2. Choose the **production** branch. Open the **Better Auth** page and click **Enable Auth**. Do this before creating `dev`, so `dev` starts with a copy of it.
3. On the project's **Branches** page, create a branch named `dev` from your production branch.
4. Still on that branch, go to **Settings**, then **Better Auth**, then **Project Info**, and copy the **Auth URL**. That is that branch's `NEON_AUTH_BASE_URL`. Keep it somewhere private for now.
5. Switch to the `dev` branch and do the same: enable Auth if it isn't on already, then copy its **Auth URL**. Each branch has its own URL, its own users and its own keys.
6. Put `NEON_AUTH_BASE_URL` for production into the project's Vercel environment variables for **Production** only, for both the web and api services (a variable on the project is visible to both). **Never set the production value for Preview** (or "All environments"): a preview would then sign people in against production and could delete production users. Each preview needs its own branch's Auth URL as `NEON_AUTH_BASE_URL`, set per preview by the Neon–Vercel integration when it makes the preview's branch. Whether the integration sets exactly that name (and not, say, `NEON_AUTH_URL`) is **not yet confirmed**: check it on the first preview (section 9) and correct this step if it differs. As a backstop, on a preview the API refuses to delete accounts if `NEON_AUTH_BASE_URL` turns out to name the project's default (production) branch.
7. Add `NEON_AUTH_COOKIE_SECRET` in Vercel for Production and Preview (a new random value for each). Confirm `SIGNUP_MODE`, `RESEND_API_KEY`, `MAIL_MODE=resend` and `MAIL_FROM` are set for the api service in Production and Preview, adding any that are missing (see the table above).
8. On your own computer, create two files (both are git-ignored):
   - `.env.local` in the repo root, with these names: `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`.
   - `backend/.env.local`, with these names: `NEON_AUTH_BASE_URL`, `DATABASE_URL`, `SIGNUP_MODE`. Add `RESEND_API_KEY` only if you want to test real sending locally.
   Fill in the `dev` branch's values: the dev Auth URL, the dev branch's pooled connection string (from the branch's **Connect** button in the Neon console), and a new random cookie secret.
9. Check git ignores them: run `git status` in the repo. Neither file should be listed.

**You're done when** you have an Auth URL for production and for `dev`, both `.env.local` files exist with every name above filled in, and `git status` doesn't show them.

## 3. Auth settings on each branch

Repeat on the production branch and on the `dev` branch (Neon's auth settings are per branch, and new branches copy their parent's settings when created).

1. In the Neon console choose the branch, then go to **Settings**, then **Better Auth**.
2. Sign-in methods: turn **on** magic link (sign-in link by email) and Google. Turn **off** email and password. Neon's docs don't name these switches, so look for the sign-in methods or authentication methods settings and switch off anything that isn't Magic Link or Google. Email codes (6 digits) stay off too, because the sign-in page doesn't use them.
3. Link lifetime: if the console offers a setting for how long a sign-in link lasts, pick a short lifetime, such as 10 to 15 minutes. If you can't find one, leave Neon's default. Either way, note the number, because the sign-in email and page copy will state it.
4. Trusted domains (where Neon may send people back to after sign-in):
   - `dev` branch: add `http://localhost:3000`.
   - Production branch: add your production domain, for example `https://www.example.com` (use your real one, with `https://`). Don't add localhost here. On production also turn off **Allow Localhost** if you see that setting.
   - Neon's docs say a branch's trusted domains and redirect URLs are set in that branch's Auth configuration and point to Neon's API for adding one. If you don't see a trusted-domains field in the console, say so and we'll add it through Neon's API instead.
5. Preview branches: Vercel previews use their own `*.vercel.app` addresses, not a custom domain. Neon can't trust a wildcard like `*.vercel.app`. So each preview Neon branch must trust exactly that git branch's **branch URL** (Vercel's `VERCEL_BRANCH_URL`, stable for the life of the git branch, for example `my-branch-yourproject.vercel.app`; it is not the per-commit URL). The preview build adds it for you (section 9). Sign-in on a per-commit preview URL will show Neon's untrusted-origin error; that is expected.

**You're done when** each of production and `dev` shows magic link and Google as the only sign-in methods, email and password is off, and the trusted domain list on `dev` is `http://localhost:3000` and on production is your production domain only.

## 4. Google Cloud OAuth client

Neon starts with shared Google keys marked **Shared keys**. They are for development only, so production needs your own client.

1. Open Google Cloud Console (<https://console.cloud.google.com>) and choose or create a project for this site.
2. Go to **APIs & Services**, then **OAuth consent screen**. Fill in the app name, user support email and developer contact email. Under **Authorized domains** add your production domain. Add only the basic scopes `openid`, `email` and `profile` (Neon's docs don't list scopes, these are the usual ones; don't add anything sensitive). While the app is in **Testing** status only listed test users can sign in, so before launch move it to **In production** (publish it).
3. Go to **Credentials**, then **Create credentials**, then **OAuth client ID**. Application type: **Web application**. Name it something like "Neon Auth".
4. In Neon, open the branch (production first), **Settings**, **Auth**, and under **OAuth providers** start adding or configuring Google. The dialog shows the **authorization callback URL**; copy it from there. It has the form `{NEON_AUTH_BASE_URL}/callback/google` (no extra slash before `/callback`).
5. Back in Google, under **Authorized redirect URIs**, add that URL. Add one for **every Neon branch you sign in on** (production, `dev`, and any preview you test Google on; each branch has its own URL). If Google asks for **Authorized JavaScript origins**, add your production domain, and `http://localhost:3000` for dev.
6. Click **Create** in Google. Copy the **Client ID** and **Client secret** into the Neon dialog (Client ID and Client Secret fields). Click **Add** (or **Update**). Don't paste the secret anywhere else.
7. If the Google row still says **Shared keys**, you can't switch it in the console. Open the provider's **⋮** menu, choose **Remove Google**, confirm, then **Add OAuth provider**, choose Google and enter your credentials. Do this before launch, because Google sign-in is off between the two steps.
8. Do the same on the `dev` branch (new branches copy their parent's OAuth settings as of when they were created, so check it shows your client, not shared keys).

**You're done when** the Google row on production and `dev` no longer shows **Shared keys**, and every branch's callback URL is listed under the client's Authorized redirect URIs in Google.

## 5. Resend sending domain

The API already sends mail through Resend (`backend/internal/mail/resend.go`), from the address in `MAIL_FROM` (for example `Drive Equals Balance <no-reply@your-domain>`). Sign-in emails reuse this.

1. Look at the value of `MAIL_FROM` in Vercel's environment variables for the api service (it is the part after the `@`) and note the domain.
2. Open Resend (<https://resend.com>), go to **Domains**, and find that domain.
3. Check its status is **Verified** (SPF and DKIM rows green). If not, add the DNS records Resend shows at your DNS provider and click **Verify**.
4. If you need a new `RESEND_API_KEY`, create a **sending-only** one under **API Keys** (**Sending access** permission) and add it in Vercel (section 2).

**You're done when** Resend shows your sending domain as Verified.

## 6. Webhooks (production; previews are automatic; not dev)

Neon calls the Go API to send the sign-in email (so it goes out branded through Resend instead of Neon's template). The `dev` branch skips this: Neon can't reach localhost, so dev uses Neon's built-in emails.

On the production branch (preview branches get theirs from the preview build, section 9):

1. In the Neon console choose the branch, then **Settings**, then **Better Auth**, then **Webhooks**.
2. Turn on webhook delivery.
3. **Webhook URL**: `https://<your production domain>/api/webhooks/neon`. It must be `https` with a real domain name. Neon rejects IP addresses, localhost and `neon.com` hosts, and it doesn't follow redirects, so give the final address (the path above, with no trailing slash).
4. Events to tick:
   - `send.magic_link` always.
   - `user.before_create` only if `SIGNUP_MODE=invite` for that environment. With `open`, leave it off.
5. Set the per-attempt timeout to **10 seconds** (the most Neon allows; sending through Resend can take a few seconds).
6. Click **Save**.

Good to know:

- Neon retries failed deliveries up to 3 times immediately, with the same event id; the API sends only one email per event.
- If delivery fails, the member sees an error saying the email couldn't be sent, and nobody else is told. Neon has no test button, no event log and no redelivery, so you check it by really signing in.
- Production isn't behind Deployment Protection, so its webhook needs no bypass. Previews are (section 9).

**You're done when** production shows webhooks on with the URL `https://<your production domain>/api/webhooks/neon`, the right events and a 10 second timeout saved.

## 7. Vercel Firewall rate limit on sending links

1. In the Vercel dashboard open the project, then **Firewall** (under **Security** or **Settings**), then **Configure**, then add a new **Custom Rule** (rate limiting).
2. Name it "Limit sign-in link requests".
3. Condition: **Request Path** equals `/auth/sign-in/magic-link` (confirmed after the first sign-in test; if the build changes the path, use the new one).
4. Rate limit: **Fixed window**, **10 minutes**, **5 requests**, keyed by **IP address**.
5. When the limit is exceeded: **Deny**, response status **429**.
6. Save the rule and publish the changes (Vercel's firewall rules need an explicit publish or review step).

**You're done when** the rule appears in the project's Firewall list as active, with path `/auth/sign-in/magic-link` (confirmed after the first sign-in test), 5 requests per 10 minutes per IP, and action Deny with 429.

## 8. Neon API key for account deletion

Neon doesn't let members delete themselves, so the Go API deletes the Neon user through Neon's API when a member deletes their account. Without these two variables, deleting an account answers "not available" and nothing is deleted.

1. In the Neon console open your organization's **Settings**, then **API keys**, then **Create new**, and choose a **Project-scoped** key for this project (if your console shows API keys under the project's own settings instead, create it there). Name it after its job, for example `deb-api-account-deletion`. It must be project-scoped, so it can't touch other projects. Copy it once; Neon won't show it again.
2. On the same project's **Settings**, **General** page, copy the **Project ID**.
3. In the Vercel dashboard, add both to the project's environment variables (project-level, so the api and, for previews, the web build both see them), for **Production** and **Preview**:
   - `NEON_API_KEY`: the key, marked **Sensitive**.
   - `NEON_PROJECT_ID`: the project id (not secret).
   One project-scoped key serves production and every preview, because preview branches are in the same project; Go finds each branch from that environment's `NEON_AUTH_BASE_URL`.
4. For local development, add the same two names to `backend/.env.local` (git-ignored). Never put the key in `.env.example`, a commit, an issue or a chat, including a chat with the build agent.
5. Redeploy so the api service picks up the new variables.

Good to know:

- `NEON_AUTH_BASE_URL` must be the branch's Auth URL as Neon gives it (its host starts with `ep-…`); the API finds the branch from that and refuses to serve otherwise.
- When the API starts without the key or project id it logs "account deletion is disabled". It never logs the key.
- After "Sign out everywhere" or a deleted account, other devices can still look signed in for up to 300 seconds (Neon's cached session data, `sessionDataTtl`), while Go already refuses their tokens.
- If the key leaks, revoke it on the same **API keys** page, create a new one, and replace `NEON_API_KEY` in Vercel and `backend/.env.local`.

**You're done when** `NEON_API_KEY` (Sensitive) and `NEON_PROJECT_ID` are set for the api service in Production and Preview, both names are in `backend/.env.local`, and the api's startup log no longer says account deletion is disabled.

## 9. Previews (set by the build) and the production checklist

Every preview deployment's web build runs `scripts/neon-preview-auth.mjs` before `next build` (the web service's `buildCommand` in `vercel.json`). It only acts when `VERCEL_ENV=preview`; production and local `npm run build` never run it against Neon. Using `NEON_API_KEY` it sets, on that preview's own Neon branch only (found from the `ep-…` host of `NEON_AUTH_BASE_URL`):

- trusted domain `https://<VERCEL_BRANCH_URL>`;
- email and password off, magic link on (previews copy production's settings when branched; this is a second check);
- the webhook: `https://<VERCEL_BRANCH_URL>/api/webhooks/neon`, timeout 10 seconds, event `send.magic_link`, plus `user.before_create` when `SIGNUP_MODE=invite`.

It reads each setting first and changes only what differs, so rebuilding is safe. It changes only a per-preview branch: one whose name starts with `preview/` (how the Neon–Vercel integration names them) and that has a parent branch. It refuses the project's default (production) branch, and it skips any other branch, such as `dev`, with the warning "not a per-preview branch; skipping" (for example if a preview's `NEON_AUTH_BASE_URL` points at a shared branch). Each Neon request gives up after 10 seconds, so a slow Neon API can't hold the build. It never fails the build: a missing variable, a Neon error or a timeout prints a warning starting `[neon-preview-auth] warning:` in the build log, and the preview still deploys (sign-in on it may then not work). It never prints the API key or the bypass secret.

**Where a preview's `NEON_AUTH_BASE_URL` comes from.** Not from you: the Neon–Vercel integration must give each preview its own branch's Auth URL (section 2, step 6). On the first preview, confirm in the deployment's environment variables (or the build log's `[neon-preview-auth]` lines, which name the branch) that `NEON_AUTH_BASE_URL` is set and that its `ep-…` host is the preview's `preview/…` branch, not production's; if the integration uses another name, note it here and in section 2. Never set production's value for Preview. If a preview does get production's Auth URL anyway, the build script refuses to touch that branch, and the API (with `VERCEL_ENV=preview`) answers "not available" (503) to account deletion rather than delete a production user.

**Deployment Protection.** Previews are behind Vercel Authentication, which would block Neon's webhook calls, and Neon's webhooks can't send custom headers. So the build appends Vercel's bypass token to the webhook URL as `?x-vercel-protection-bypass=…`. To allow that:

1. In the Vercel dashboard open the project, then **Settings**, then **Deployment Protection**.
2. Under **Protection Bypass for Automation**, create a secret (Vercel then exposes it to builds as `VERCEL_AUTOMATION_BYPASS_SECRET`; check **Automatically expose System Environment Variables** is on under **Settings**, **Environment Variables**). Don't copy it anywhere.
3. Redeploy the preview.

Without it the build warns, leaves `send.magic_link` unsubscribed on that preview, and Neon sends its own unbranded sign-in emails there. Branded emails are then checked on production. Invite mode on previews needs the bypass secret, or new sign-ups are refused. The secret ends up in the webhook URL stored on the preview's Neon branch (visible in the Neon console) and possibly in Vercel's request logs; anyone with it can open your previews, so if it leaks, regenerate it on the same page and redeploy.

**Production checklist** (nothing here is automated):

- Production branch: section 3 done (magic link and Google on, email and password off, trusted domain = your production domain only, **Allow Localhost** off).
- Production webhook (section 6): `https://<your production domain>/api/webhooks/neon`, timeout 10 seconds, `send.magic_link` (+ `user.before_create` with `SIGNUP_MODE=invite`).
- `NEON_API_KEY` in Vercel, **Sensitive**, a **project-scoped** key (section 8), plus `NEON_PROJECT_ID`.
- `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` (32+ characters) for web; `NEON_AUTH_BASE_URL`, `DATABASE_URL`, `SIGNUP_MODE`, `MAIL_MODE=resend`, `MAIL_FROM`, `RESEND_API_KEY`, `CRON_SECRET` (and the rest of `backend/README.md`'s table) for api.
- Deployment Protection's **Protection Bypass for Automation** on, for previews.

**You're done when** a preview build's log shows `[neon-preview-auth] VERCEL_ENV=preview` and the lines after it with no warning, and signing in on that git branch's branch URL sends a branded email.

---

## Order and what each later task needs

- Most of the build can proceed on local Postgres with test keys while you do this.
- The steps that need a real Neon branch or Google client wait for sections 1 to 4. Tell the build when they are done (never include secret values).
