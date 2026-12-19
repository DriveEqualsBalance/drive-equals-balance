import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth, getApiToken } from '@/lib/auth/server'
import { isSameOrigin } from '../../_lib/same-origin'

/** Deleting needs a sign-in this recent (spec "Recent sign-in"); Go checks it again. */
const RECENT_SIGN_IN_MS = 10 * 60 * 1000

/** Where the Go API listens (as in _lib/server-api.js). */
const API_ORIGIN = process.env.API_ORIGIN || 'http://localhost:8080'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
const NEON_COOKIE_PREFIX = '__Secure-neon-auth.'
/** Neon Auth's cookies (spec "Answers from the spike", 7), cleared even if this request lacked one. */
const NEON_COOKIES = ['session_token', 'session_data', 'local.session_data', 'dont_remember', 'session_challenge', 'session_challange'].map(
  (name) => NEON_COOKIE_PREFIX + name
)
const HINT_COOKIE = 'deb_signed_in'

const answer = (status, reason) => NextResponse.json({ reason }, { status, headers: { 'Cache-Control': 'no-store' } })

/** When this session was created (the member signed in), in ms, or NaN. */
function signedInAt(session) {
  return session?.createdAt ? new Date(session.createdAt).getTime() : Number.NaN
}

/**
 * POST /account/delete/: delete the member's account (spec "Deleting an account").
 * In this order: same-origin check → recent sign-in (session `createdAt`, so the member sees
 * "sign in again" without a trip to Go) → Go `DELETE /api/account/data`, which deletes our data
 * and the Neon user and sends the email → clear this browser's Neon cookies → 200
 * `{reason:"deleted"}`; the page then goes to `/login/?deleted=1` itself. JSON, not a redirect,
 * so nothing else (a redirect to sign in, say) can be mistaken for success. Next never asks
 * Neon to delete anything itself.
 *
 * Other answers: 403 `{reason:"origin"}`, 401 `{reason:"signed_out"}`, 409 `{reason:"reauth"}`
 * (ours or Go's), 502 `{reason:"retry"}` (Go's: our data is gone, Neon's delete failed; repeating
 * is safe), 502 `{reason:"error"}` (Go couldn't be reached), 503 `{reason:"unavailable"}`
 * (deletion not configured in Go), 500 `{reason:"failed"}` (any other answer from Go).
 */
export async function POST(request) {
  if (!isSameOrigin(request)) return answer(403, 'origin')

  let session = null
  try {
    session = (await auth.getSession())?.data?.session ?? null
  } catch {
    session = null
  }
  if (!session) return answer(401, 'signed_out')
  const age = Date.now() - signedInAt(session)
  if (!(age >= 0 && age <= RECENT_SIGN_IN_MS)) return answer(409, 'reauth')

  const token = await getApiToken()
  if (!token) return answer(401, 'signed_out')

  let response
  try {
    response = await fetch(`${API_ORIGIN}/api/account/data`, {
      method: 'DELETE',
      // Go refuses an unsafe request without an Origin it knows, and Node's fetch sends none:
      // forward the browser's, which isSameOrigin has already checked. Go checks it again
      // against PUBLIC_ORIGIN, as it would a browser call.
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', Origin: request.headers.get('origin') },
      cache: 'no-store',
    })
  } catch {
    return answer(502, 'error')
  }

  switch (response.status) {
    case 204:
      break
    case 401:
      return answer(401, 'signed_out')
    case 409:
      return answer(409, 'reauth')
    case 502:
      return answer(502, 'retry')
    case 503:
      return answer(503, 'unavailable')
    default:
      return answer(500, 'failed')
  }

  // Gone in Go and in Neon: clear every Neon cookie this browser holds (the session would
  // otherwise linger in Neon's cached session_data for a few minutes) and the sign-in hint.
  // Through cookies(), so these expiries replace any refreshed cookie auth.token() set above.
  // Neon's cookies always carry Secure, on http://localhost too (its handler forces it, and the
  // `__Secure-` prefix requires it), so their expiry must as well; the hint follows the scheme.
  const https = (request.headers.get('x-forwarded-proto') || new URL(request.url).protocol).startsWith('https')
  const jar = await cookies()
  const names = new Set([...NEON_COOKIES, ...jar.getAll().map(({ name }) => name).filter((name) => name.startsWith(NEON_COOKIE_PREFIX))])
  for (const name of names) jar.set(name, '', { path: '/', maxAge: 0, secure: true, httpOnly: true, sameSite: 'lax' })
  jar.set(HINT_COOKIE, '', { path: `${basePath}/`, maxAge: 0, secure: https, sameSite: 'lax' })

  return answer(200, 'deleted')
}
