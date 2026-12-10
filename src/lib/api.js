/**
 * Browser client for the Go API (docs/specs/members-api.md).
 * The browser calls same-origin `/api/...`; Next proxies it to Go (next.config.mjs).
 * No Server Actions and no `src/app/api`: every mutation is a JSON fetch straight to Go,
 * so Go's Origin check is the only CSRF defence and its Set-Cookie reaches the browser.
 */
import { apiUrl, loginUrl } from './site-urls'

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
 * @param {string} path e.g. `/api/auth/sign-in` (no trailing slash)
 * @param {object} [body]
 */
export async function api(method, path, body) {
  const init = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } }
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

/** `/login/?next=<current path>`: where to send someone whose session has gone (any 401). */
export function loginRedirectUrl(next = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '') {
  const safe = safeNext(next)
  return safe ? `${loginUrl}?next=${encodeURIComponent(safe)}` : loginUrl
}

/** Email handed from sign-up / sign-in to /verify-email/ (never in the URL). */
export const PENDING_EMAIL_KEY = 'deb.pendingEmail'

export function rememberPendingEmail(email) {
  try {
    sessionStorage.setItem(PENDING_EMAIL_KEY, email)
  } catch {
    /* Private mode: the verify page just asks for the email again. */
  }
}

export function readPendingEmail() {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) || ''
  } catch {
    return ''
  }
}

export function forgetPendingEmail() {
  try {
    sessionStorage.removeItem(PENDING_EMAIL_KEY)
  } catch {
    /* ignore */
  }
}

const minutes = (seconds) => Math.max(1, Math.ceil(seconds / 60))

/** "in 30 seconds" / "in 15 minutes" from a Retry-After value. */
export function waitText(seconds) {
  if (!seconds) return 'in a few minutes'
  if (seconds < 90) return `in ${seconds} second${seconds === 1 ? '' : 's'}`
  const m = minutes(seconds)
  return `in ${m} minute${m === 1 ? '' : 's'}`
}

/** Plain-English messages for `weak_password` reasons. No composition advice (NIST SP 800-63B-4). */
export function weakPasswordMessage(error) {
  const reasons = error?.body?.reasons || []
  const min = error?.body?.minLength || 15
  if (reasons.includes('too_short')) return `Your password needs at least ${min} characters.`
  if (reasons.includes('too_long')) return 'Your password is too long. Use 128 characters or fewer.'
  if (reasons.includes('contains_email')) return 'Your password can’t contain your email address. Try a few unrelated words.'
  if (reasons.includes('breached')) return 'That password has appeared in a data breach. Choose a different one.'
  if (reasons.includes('common')) return 'That password is too common and easy to guess. Try a few unrelated words.'
  return 'Choose a different password.'
}

/** Fallback message for codes a form doesn't handle itself. */
export function errorMessage(error) {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.'
  switch (error.code) {
    case 'network':
      return 'Couldn’t reach the server. Check your connection and try again.'
    case 'rate_limited':
      return `Too many attempts. Please try again ${waitText(error.retryAfter)}.`
    case 'invalid_credentials':
      return 'Email or password is incorrect.'
    case 'weak_password':
      return weakPasswordMessage(error)
    case 'invalid_token':
      return 'That code isn’t right or has expired.'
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
