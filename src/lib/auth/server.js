import 'server-only'

import { cookies } from 'next/headers'
import { createNeonAuth } from '@neon/auth/next/server'

/** Neon Auth's cookies share this prefix; the session cookie has the same name on http://localhost. */
const COOKIE_PREFIX = '__Secure-neon-auth'
export const SESSION_COOKIE = `${COOKIE_PREFIX}.session_token`

const baseUrl = process.env.NEON_AUTH_BASE_URL

/**
 * The Neon Auth server instance (managed Better Auth; docs: node_modules/@neon/auth/NEXT-JS.md).
 * NEON_AUTH_COOKIE_SECRET (32+ characters) must be set at `next build` too: createNeonAuth()
 * checks it when this module is first evaluated. NEON_AUTH_BASE_URL is read per request.
 */
export const auth = createNeonAuth({
  baseUrl,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET },
})

/**
 * `GET <NEON_AUTH_BASE_URL>/token` with the Neon cookies, ignoring any Set-Cookie. Used only when
 * auth.token() throws: it writes refreshed cookies through next/headers, which a Server Component
 * may not do, and a member must not look signed out just because Neon refreshed their session.
 */
async function fetchToken(jar) {
  const cookie = jar
    .getAll()
    .filter(({ name }) => name.startsWith(COOKIE_PREFIX))
    .map(({ name, value }) => `${name}=${value}`)
    .join('; ')
  const response = await fetch(new URL('token', baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`), {
    headers: { Cookie: cookie, Accept: 'application/json' },
    cache: 'no-store',
  })
  if (!response.ok) return null
  const body = await response.json().catch(() => null)
  return body?.token
}

/**
 * A short-lived Neon JWT for the current request's session, for `Authorization: Bearer` to Go.
 * `null` when signed out, without calling Neon when there is no session cookie at all.
 * @returns {Promise<string | null>}
 */
export async function getApiToken() {
  const jar = await cookies()
  if (!jar.has(SESSION_COOKIE)) return null
  let token
  try {
    const { data, error } = await auth.token()
    token = error ? null : data?.token
  } catch {
    token = await fetchToken(jar).catch(() => null)
  }
  return typeof token === 'string' && token ? token : null
}
