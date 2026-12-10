import { NextResponse } from 'next/server'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
const isDev = process.env.NODE_ENV === 'development'

/** Session cookie names (docs/specs/members-api.md §1). Only their presence is checked here. */
const SESSION_COOKIES = ['deb_session', '__Host-deb_session']

/** Pages that need a session. The page itself does the real check through GET /api/me. */
const MEMBER_ONLY = ['/members/', '/account/']

/** The (members) route group: dynamic pages that get a per-request nonce CSP. */
const MEMBER_GROUP = [
  ...MEMBER_ONLY,
  '/signup/',
  '/login/',
  '/verify-email/',
  '/forgot-password/',
  '/reset-password/',
]

/** Pages that read a secret from the URL fragment (`#token=`): never send a Referer from them. */
const NO_REFERRER = ['/reset-password/']

const under = (path, prefixes) => prefixes.some((prefix) => path === prefix || path.startsWith(prefix))

/**
 * Strict CSP for member pages (spec §8.1, adapted for Next: its inline bootstrap and RSC payload
 * scripts carry this nonce automatically, see node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * No third-party origins: no analytics, no Google, no Turnstile, no Stream in v1.
 */
function contentSecurityPolicy(nonce, https) {
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${isDev ? " 'unsafe-inline'" : ''}`,
    `img-src 'self' data:`,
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

/**
 * 1. Page URLs end in a slash: `/test-plan` → 308 `/test-plan/`, as the Vite build's folder pages did.
 *    next.config.mjs sets `skipTrailingSlashRedirect` so /api/* is proxied to the Go server unchanged;
 *    this adds the redirect back for pages only (the matcher skips /api, /_next and files like /r1-series.html).
 * 2. Member-only pages without any session cookie → 307 /login/?next=… (optimistic, UX only).
 * 3. The (members) pages get a nonce CSP and security headers. Marketing pages are untouched and stay static.
 */
export function proxy(request) {
  // A plain URL (basePath included), not request.nextUrl: NextURL re-formats the path and drops the slash.
  const url = new URL(request.url)
  if (!url.pathname.endsWith('/')) {
    url.pathname = `${url.pathname}/`
    return NextResponse.redirect(url, 308)
  }

  const path = basePath && url.pathname.startsWith(basePath) ? url.pathname.slice(basePath.length) || '/' : url.pathname
  if (!under(path, MEMBER_GROUP)) return NextResponse.next()

  if (under(path, MEMBER_ONLY) && !SESSION_COOKIES.some((name) => request.cookies.has(name))) {
    const login = new URL(`${basePath}/login/`, url)
    login.search = `?next=${encodeURIComponent(url.pathname + url.search)}`
    return NextResponse.redirect(login, 307)
  }

  const https = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https'
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const csp = contentSecurityPolicy(nonce, https)

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', under(path, NO_REFERRER) ? 'no-referrer' : 'strict-origin-when-cross-origin')
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)'
  )
  if (https) response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains')
  return response
}

export const config = {
  matcher: ['/((?!api(?:/|$)|_next/|.*\\.[^/]+$).+)'],
}
