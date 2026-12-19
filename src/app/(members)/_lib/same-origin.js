import 'server-only'

/** The first entry of a comma-separated forwarding header (`a, b` when proxies chain), or null. */
const first = (value) => value?.split(',')[0].trim() || null

/**
 * CSRF guard for Next's mutating Route Handlers: the browser's `Origin` must name this site,
 * scheme and host (port included). A request without one, or with `Origin: null`, is refused.
 * Host and scheme are the ones the request was made to: `X-Forwarded-Host` / `X-Forwarded-Proto`
 * behind Vercel's proxy, else the `Host` header and the request URL's scheme.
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
  const host = first(request.headers.get('x-forwarded-host')) || request.headers.get('host')
  const forwardedProto = first(request.headers.get('x-forwarded-proto'))
  const protocol = forwardedProto ? `${forwardedProto}:` : new URL(request.url).protocol
  return Boolean(host) && parsed.host === host && parsed.protocol === protocol
}
