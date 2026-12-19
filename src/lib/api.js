/**
 * Browser client for the Go API (docs/specs/members-api.md).
 * The browser calls same-origin `/api/...`; Next proxies it to Go (next.config.mjs).
 * Go trusts only `Authorization: Bearer <Neon JWT>`: callers pass the session's short-lived
 * token (getBrowserToken in src/lib/auth/client.js). No Server Actions and no `src/app/api`.
 */
import { apiUrl, loginUrl, membersUrl } from './site-urls'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** An error response from the API (`{ error, message?, ...extra }`), or a network failure (`status` 0). */
export class ApiError extends Error {
  constructor(status, body = {}) {
    super(body.message || body.error || `HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.code = body.error || (status === 0 ? 'network' : 'unknown')
    this.body = body
    this.retryAfter = body.retryAfter ?? null
  }
}

/**
 * JSON request to `/api/...`. Resolves with the parsed body (or `null` for 204), rejects with ApiError.
 * @param {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} method
 * @param {string} path e.g. `/api/progress/slow-control` (no trailing slash)
 * @param {object} [body]
 * @param {{ token?: string | null }} [options] `token`: the Neon JWT sent as `Authorization: Bearer`
 */
export async function api(method, path, body, { token } = {}) {
  const init = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } }
  if (token) init.headers.Authorization = `Bearer ${token}`
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch(apiUrl(path), init)
  } catch {
    throw new ApiError(0, { error: 'network' })
  }
  let data = null
  if (response.status !== 204) {
    try {
      data = await response.json()
    } catch {
      data = null
    }
  }
  if (!response.ok) {
    const retryAfter = Number(response.headers.get('Retry-After'))
    throw new ApiError(response.status, { ...(data || {}), retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null })
  }
  return data
}

/**
 * A `next` redirect target is honoured only if it is a same-origin path inside the site:
 * starts with `/` (after basePath), not `//` or `/\`, no scheme, no control characters.
 * @returns {string | null}
 */
export function safeNext(next) {
  if (typeof next !== 'string' || next.length > 512) return null
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null
  if (/[\u0000-\u001f\\]/.test(next)) return null
  try {
    const url = new URL(next, 'http://site.invalid')
    if (url.origin !== 'http://site.invalid') return null
    const path = url.pathname + url.search + url.hash
    if (basePath && !path.startsWith(`${basePath}/`)) return null
    return path
  } catch {
    return null
  }
}

/** `path` percent-decoded until it stops changing (a few rounds at most), or null if it won't decode. */
function fullyDecoded(path) {
  let current = path
  for (let round = 0; round < 4; round += 1) {
    let decoded
    try {
      decoded = decodeURIComponent(current)
    } catch {
      return null
    }
    if (decoded === current) return current
    current = decoded
  }
  return null
}

/**
 * Where sign-in returns to: a safe `next` (see safeNext) that isn't under Neon Auth's handler
 * (`/auth`, `/auth/…`: sending a member back to, say, `/auth/sign-out` would sign them out),
 * else the members area. The path is decoded and lower-cased before that check, so `/AUTH/…`,
 * `/%61uth/…` and `/auth%2f…` are refused too.
 * @returns {string}
 */
export function signInReturnPath(next) {
  const safe = safeNext(next)
  if (!safe) return membersUrl
  const path = fullyDecoded(safe.slice(basePath.length))?.toLowerCase()
  if (!path || /^\/+auth(?:[/?#\\]|$)/.test(path)) return membersUrl
  return safe
}

/** `/login/?next=<current path>`: where to send someone whose session has gone (any 401). */
export function loginRedirectUrl(next = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '') {
  const safe = safeNext(next)
  return safe ? `${loginUrl}?next=${encodeURIComponent(safe)}` : loginUrl
}

const minutes = (seconds) => Math.max(1, Math.ceil(seconds / 60))

/** "in 30 seconds" / "in 15 minutes" from a Retry-After value. */
export function waitText(seconds) {
  if (!seconds) return 'in a few minutes'
  if (seconds < 90) return `in ${seconds} second${seconds === 1 ? '' : 's'}`
  const m = minutes(seconds)
  return `in ${m} minute${m === 1 ? '' : 's'}`
}

/** Fallback message for codes a form doesn't handle itself. */
export function errorMessage(error) {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.'
  switch (error.code) {
    case 'network':
      return 'Couldn’t reach the server. Check your connection and try again.'
    case 'rate_limited':
      return `Too many attempts. Please try again ${waitText(error.retryAfter)}.`
    case 'invalid_request':
      return 'Please check the details and try again.'
    case 'bad_origin':
      return 'This request was blocked for security. Reload the page and try again.'
    case 'unavailable':
      return 'This isn’t available right now. Please try again later.'
    case 'unauthenticated':
      return 'Your session has ended. Please sign in again.'
    case 'not_found':
      return 'We couldn’t find that.'
    default:
      return 'Something went wrong. Please try again.'
  }
}
