import { NextResponse } from 'next/server'
import { auth, SESSION_COOKIE } from '@/lib/auth/server'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
const isDev = process.env.NODE_ENV === 'development'

/** Pages that need a session. The page itself does the real check (Neon token, then GET /api/me). */
const MEMBER_ONLY = ['/members/', '/account/', '/welcome/']

/** The (members) route group: dynamic pages that get a per-request nonce CSP. */
const MEMBER_GROUP = [...MEMBER_ONLY, '/login/']

/**
 * Display-only "signed in" hint for the static pages' nav (SiteNav.jsx). It grants nothing:
 * kept in step with the presence of the HTTP-only Neon session cookie, on every page response.
 */
const HINT_COOKIE = 'deb_signed_in'

/**
 * Back from Google or an emailed link, Neon Auth adds `?neon_auth_session_verifier=…` to the
 * return URL, to be swapped for the session cookie.
 * - Google: the swap also needs the challenge cookie set when sign-in started. Neon's middleware
 *   does that swap, so it handles exactly these requests.
 * - An emailed link (verifier `ml-…`): the verifier stands on its own and no challenge cookie is
 *   set, so Neon's middleware never swaps it. exchangeEmailedLink does.
 */
const VERIFIER_PARAM = 'neon_auth_session_verifier'
const EMAILED_LINK_VERIFIER = 'ml-'
const CHALLENGE_COOKIES = ['__Secure-neon-auth.session_challenge', '__Secure-neon-auth.session_challange']
/** The way back into the phone app: it swaps the verifier itself, so this site must not use it up. */
const APP_SIGN_IN = `${basePath}/app/sign-in/`
const neonMiddleware = auth.middleware({ basePath: `${basePath}/auth`, loginUrl: `${basePath}/login/` })
const neonHandler = auth.handler()

/**
 * Swaps an emailed link's verifier for the session cookie through Neon's own handler
 * (GET /auth/get-session?neon_auth_session_verifier=…, which sets the cookies), then redirects to
 * the same URL without it. A link that didn't work comes back with Neon's `?error=` code instead.
 * The Origin is this site's: Neon reads it from the Referer otherwise, and a link clicked in a
 * mail site's page would name that site.
 */
async function exchangeEmailedLink(request, url) {
  const session = new URL(`${basePath}/auth/get-session`, url)
  session.searchParams.set(VERIFIER_PARAM, url.searchParams.get(VERIFIER_PARAM))
  const headers = new Headers(request.headers)
  headers.set('origin', url.origin)
  headers.delete('referer')
  const response = await neonHandler.GET(new Request(session, { headers }), {
    params: Promise.resolve({ path: ['get-session'] }),
  })
  const body = await response
    .clone()
    .json()
    .catch(() => null)

  const back = new URL(url)
  back.searchParams.delete(VERIFIER_PARAM)
  const signedIn = response.ok && Boolean(body?.session)
  // Neon answers 4xx for a link already used or past its 10 minutes: the sign-in page says it has
  // expired (INVALID_TOKEN, as Neon's own verify step does). Anything else is a plain failure.
  const failure = response.status >= 400 && response.status < 500 ? 'INVALID_TOKEN' : 'link_failed'
  if (!signedIn && !back.searchParams.has('error')) back.searchParams.set('error', failure)
  const redirect = NextResponse.redirect(back, 307)
  if (signedIn) for (const cookie of response.headers.getSetCookie()) redirect.headers.append('Set-Cookie', cookie)
  return redirect
}

const under = (path, prefixes) => prefixes.some((prefix) => path === prefix || path.startsWith(prefix))

/**
 * Strict CSP for member pages (spec §8.1, adapted for Next: its inline bootstrap and RSC payload
 * scripts carry this nonce automatically, see node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * No third-party scripts, frames or connections: no analytics, no Google, no Turnstile, no Stream in v1.
 * The one outside origin is i.ytimg.com, for YouTube thumbnail images.
 */
function contentSecurityPolicy(nonce, https) {
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${isDev ? " 'unsafe-inline'" : ''}`,
    // YouTube's video thumbnails (the Pass Plan's next video and "more videos"); images only.
    `img-src 'self' data: https://i.ytimg.com`,
    `font-src 'self'`,
    // Dev only: the HMR websocket (ws://localhost:3000/_next/hmr) isn't matched by 'self' in every browser.
    `connect-src 'self'${isDev ? ' ws:' : ''}`,
    `media-src 'self'`,
    `object-src 'none'`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ')
}

/** Sets or clears the sign-in hint so it matches the session cookie the browser sent. */
function syncHint(request, response, https) {
  const signedIn = request.cookies.has(SESSION_COOKIE)
  const hinted = request.cookies.get(HINT_COOKIE)?.value === '1'
  if (signedIn && !hinted) {
    response.cookies.set(HINT_COOKIE, '1', { path: `${basePath}/`, sameSite: 'lax', secure: https })
  } else if (!signedIn && hinted) {
    response.cookies.set(HINT_COOKIE, '', { path: `${basePath}/`, maxAge: 0 })
  }
  return response
}

/**
 * 1. Page URLs end in a slash: `/pass-plan` → 308 `/pass-plan/`, as the Vite build's folder pages did.
 *    next.config.mjs sets `skipTrailingSlashRedirect` so /api/* is proxied to the Go server unchanged;
 *    this adds the redirect back for pages only (the matcher skips /api, Neon Auth's /auth,
 *    /_next and files like /r1-series.html).
 * 2. A return from Neon Auth with a session verifier: Neon's middleware swaps it for the session
 *    cookie and redirects to the same URL without it.
 * 3. Member-only pages (GET/HEAD) without the Neon session cookie → 307 /login/?next=… (optimistic, UX only).
 * 4. The home page (GET/HEAD) with the session cookie → 307 /members/ (My ride), the member's home.
 *    `/?view=site` (publicHomeUrl) still shows the public page.
 * 5. The (members) pages get a nonce CSP and security headers. Marketing pages are untouched and stay static.
 * Every page response also keeps the display-only sign-in hint in step (syncHint).
 */
export async function proxy(request) {
  // A plain URL (basePath included), not request.nextUrl: NextURL re-formats the path and drops the slash.
  const url = new URL(request.url)
  if (!url.pathname.endsWith('/')) {
    url.pathname = `${url.pathname}/`
    return NextResponse.redirect(url, 308)
  }

  if (url.pathname === APP_SIGN_IN) return NextResponse.next()

  const verifier = url.searchParams.get(VERIFIER_PARAM)
  if (verifier?.startsWith(EMAILED_LINK_VERIFIER)) return exchangeEmailedLink(request, url)

  const hasChallenge = CHALLENGE_COOKIES.some((name) => request.cookies.has(name))
  if (verifier && hasChallenge) {
    const exchanged = await neonMiddleware(request)
    // Only the swap's own redirect (same path, verifier removed); anything else carries on below.
    const location = exchanged.headers.get('location')
    if (location && new URL(location, url).pathname === url.pathname) return exchanged
  }

  const https = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
  const path = basePath && url.pathname.startsWith(basePath) ? url.pathname.slice(basePath.length) || '/' : url.pathname

  // Pages only (GET, HEAD): a POST to a member Route Handler (e.g. /account/delete/) goes through
  // to it, so it answers 401 itself instead of a redirect a fetch would follow or misread.
  const readsPage = request.method === 'GET' || request.method === 'HEAD'
  if (readsPage && path === '/' && url.searchParams.get('view') !== 'site' && request.cookies.has(SESSION_COOKIE)) {
    const response = NextResponse.redirect(new URL(`${basePath}/members/`, url), 307)
    response.headers.set('Cache-Control', 'private, no-store') // it depends on the cookie
    return syncHint(request, response, https)
  }

  if (!under(path, MEMBER_GROUP)) return syncHint(request, NextResponse.next(), https)

  if (readsPage && under(path, MEMBER_ONLY) && !request.cookies.has(SESSION_COOKIE)) {
    // `next` is the page without Neon's one-time additions: a spent verifier or an old error
    // must not come back after the member signs in.
    const back = new URL(url)
    back.searchParams.delete('error')
    back.searchParams.delete(VERIFIER_PARAM)
    const login = new URL(`${basePath}/login/`, url)
    login.search = `?next=${encodeURIComponent(back.pathname + back.search)}`
    // A sign-in that failed on the way back (Neon adds `?error=`): say so on the sign-in page.
    const error = url.searchParams.get('error')
    if (error) login.searchParams.set('error', error)
    // A verifier but no challenge cookie to swap it with: the link was opened in another browser.
    else if (url.searchParams.has(VERIFIER_PARAM) && !hasChallenge) login.searchParams.set('link', 'other-browser')
    return syncHint(request, NextResponse.redirect(login, 307), https)
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const csp = contentSecurityPolicy(nonce, https)

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)'
  )
  if (https) response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains')
  return syncHint(request, response, https)
}

export const config = {
  // The home page (for My ride and the sign-in hint), and every other page: not /api (Go), /auth (Neon Auth's
  // handler wants its exact paths, no added slash), /_next or files.
  matcher: ['/', '/((?!api(?:/|$)|auth(?:/|$)|_next/|.*\\.[^/]+$).+)'],
}
