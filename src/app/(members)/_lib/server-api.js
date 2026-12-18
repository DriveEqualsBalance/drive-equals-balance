import 'server-only'

import { cache } from 'react'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getApiToken } from '@/lib/auth/server'
import { loginUrl, welcomeUrl } from '@/lib/site-urls'

/** Where the Go API listens (same variable next.config.mjs uses for the /api rewrite). */
const API_ORIGIN = process.env.API_ORIGIN || 'http://localhost:8080'

/** The session's Neon JWT, fetched once per request and shared by every apiGet. */
const requestToken = cache(getApiToken)

/**
 * GET from the Go API on the server. Go trusts only `Authorization: Bearer <Neon JWT>`, so the
 * member's identity goes as the session's short-lived token, never as cookies.
 * Rendering a member page this way makes it dynamic: nothing member-specific is prerendered.
 * Cached per request (React `cache`), so generateMetadata and the page share one call.
 * @returns {Promise<{ status: number, data: any }>}
 */
export const apiGet = cache(async (path) => {
  const token = await requestToken()
  const incoming = await headers()
  const forward = { Accept: 'application/json' }
  if (token) forward.Authorization = `Bearer ${token}`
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
    if (!(await requestToken())) return { user: null }
    const { status, data } = await apiGet('/api/me')
    if (status === 200 && data && 'user' in data) return data
  } catch {
    /* API down: treat as signed out; member pages then send the user to /login/. */
  }
  return { user: null }
})

/** `/login/?next=<path>` for a path inside the site. */
export function loginWithNext(path) {
  return `${loginUrl}?next=${encodeURIComponent(path)}`
}

/** `/welcome/?next=<path>`: the first-name step, then on to the page. */
export function welcomeWithNext(path) {
  return `${welcomeUrl}?next=${encodeURIComponent(path)}`
}

/**
 * The real gate for member pages (proxy.js only makes an optimistic check).
 * Redirects to /login/ when there is no valid session, and to /welcome/ when the member has no
 * name yet (a new account: docs/superpowers/specs/2026-12-18-welcome-first-name-design.md);
 * returns the `/api/me` body otherwise. /welcome/ itself checks the session with getMe.
 * @param {string} path the page being requested, for `?next=`
 */
export async function requireMember(path) {
  const me = await getMe()
  if (!me.user) redirect(loginWithNext(path))
  if (!me.user.name?.trim()) redirect(welcomeWithNext(path))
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
