import 'server-only'

/**
 * CSRF guard for Next's mutating Route Handlers: the browser's `Origin` must name this site.
 * A request without one (old browsers, scripts, forms from `null` origins) is refused too.
 * The host is the one the request was made to (`X-Forwarded-Host` behind Vercel's proxy).
 * @param {Request} request
 */
export function isSameOrigin(request) {
  const origin = request.headers.get('origin')
  if (!origin || origin === 'null') return false
  let parsed
  try {
    parsed = new URL(origin)
  } catch {
    return false
  }
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host')
  return Boolean(host) && parsed.host === host
}
