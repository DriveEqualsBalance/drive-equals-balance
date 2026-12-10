import 'server-only'

import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { loginUrl, verifyEmailUrl } from '@/lib/site-urls'

/** Where the Go API listens (same variable next.config.mjs uses for the /api rewrite). */
const API_ORIGIN = process.env.API_ORIGIN || 'http://localhost:8080'

/** Session cookie names (members-api.md §1): dev `deb_session`, staging/production `__Host-deb_session`. */
export const SESSION_COOKIES = ['deb_session', '__Host-deb_session']

/**
 * GET from the Go API on the server, forwarding only the session cookie.
 * Rendering a member page this way makes it dynamic: nothing member-specific is prerendered.
 * Cached per request (React `cache`), so generateMetadata and the page share one call.
 * @returns {Promise<{ status: number, data: any }>}
 */
export const apiGet = cache(async (path) => {
  const jar = await cookies()
  const cookieHeader = SESSION_COOKIES.filter((name) => jar.has(name))
    .map((name) => `${name}=${jar.get(name).value}`)
    .join('; ')
  const incoming = await headers()
  const forward = { Accept: 'application/json' }
  if (cookieHeader) forward.Cookie = cookieHeader
  const userAgent = incoming.get('user-agent')
  if (userAgent) forward['User-Agent'] = userAgent

  const response = await fetch(`${API_ORIGIN}${path}`, { headers: forward, cache: 'no-store' })
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  return { status: response.status, data }
})

/** `GET /api/me`, once per render. `{ user: null }` when signed out or when the API can't be reached. */
export const getMe = cache(async () => {
  try {
    const { status, data } = await apiGet('/api/me')
    if (status === 200 && data && 'user' in data) return data
  } catch {
    /* API down: treat as signed out; member pages then send the user to /login/. */
  }
  return { user: null }
})

const DEFAULT_CONFIG = { passwordMinLength: 15, passwordMaxLength: 128, signUp: 'open' }

/** `GET /api/auth/config` (public): password limits for the forms. Falls back to the v1 policy. */
export const getAuthConfig = cache(async () => {
  try {
    const { status, data } = await apiGet('/api/auth/config')
    if (status === 200 && data) return { ...DEFAULT_CONFIG, ...data }
  } catch {
    /* fall through */
  }
  return DEFAULT_CONFIG
})

/** Show "the code / link is in the API console" hints only in local development. */
export const showDevMailHint = () => process.env.NODE_ENV === 'development' || process.env.MAIL_MODE === 'console'

/** `/login/?next=<path>` for a path inside the site. */
export function loginWithNext(path) {
  return `${loginUrl}?next=${encodeURIComponent(path)}`
}

/**
 * The real gate for member pages (proxy.js only makes an optimistic check).
 * Redirects to /login/ when there is no valid session; returns the `/api/me` body otherwise.
 * @param {string} path the page being requested, for `?next=`
 */
export async function requireMember(path) {
  const me = await getMe()
  if (!me.user) redirect(loginWithNext(path))
  if (!me.user.emailVerified) redirect(verifyEmailUrl)
  return me
}

/**
 * GET an API resource for a member page: 401 → /login/, 404 → notFound(), other errors throw
 * (the group's error.jsx shows them). 403 is returned to the caller, which renders a locked state.
 */
export async function getForMember(apiPath, pagePath) {
  const result = await apiGet(apiPath)
  if (result.status === 401) redirect(loginWithNext(pagePath))
  if (result.status === 404) notFound()
  if (result.status === 403 || result.status === 200) return result
  throw new Error(`API ${apiPath} returned ${result.status}`)
}
