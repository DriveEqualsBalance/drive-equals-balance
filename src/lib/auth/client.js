'use client'

import { createAuthClient } from '@neon/auth'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/**
 * The browser's Neon Auth client, talking to Next's handler at `/auth/*`
 * (src/app/auth/[...path]/route.js). Created from `@neon/auth`, not `@neon/auth/next`, whose
 * client assumes `/api/auth` (vercel.json sends all of `/api/*` to Go). `null` on the server.
 */
export const authClient = typeof window === 'undefined' ? null : createAuthClient(`${window.location.origin}${basePath}/auth`)

/** Fetch a new token this long before the cached one expires (clock skew, request time). */
const REFRESH_EARLY_MS = 60_000

/** The last JWT and when to stop using it. Memory only: never written to storage. */
let cached = null

/** A JWT's `exp` in ms, or NaN if it can't be read. Not verified: Go does that. */
function expiresAt(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const exp = JSON.parse(atob(payload)).exp
    return typeof exp === 'number' ? exp * 1000 : Number.NaN
  } catch {
    return Number.NaN
  }
}

/**
 * The current session's short-lived Neon JWT, for `Authorization: Bearer` on browser calls to Go.
 * Fetched from Next's handler at `/auth/token` (proxied to Neon's `/token` with the session
 * cookie), never taken from `getSession()`: its `session.token` is Better Auth's opaque session
 * token, which Go rejects. Cached in memory until shortly before its `exp`; never stored.
 * `null` when signed out or on any failure.
 * @returns {Promise<string | null>}
 */
export async function getBrowserToken() {
  if (typeof window === 'undefined') return null
  if (cached && Date.now() < cached.refreshAt) return cached.token
  cached = null
  try {
    const response = await fetch(`${basePath}/auth/token`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const token = (await response.json())?.token
    if (typeof token !== 'string' || !token) return null
    const exp = expiresAt(token)
    if (Number.isFinite(exp)) cached = { token, refreshAt: exp - REFRESH_EARLY_MS }
    return token
  } catch {
    return null
  }
}

/** Drops the cached JWT (on signing out, or when Go has refused it). */
export function forgetBrowserToken() {
  cached = null
}
