/**
 * /app/google/?token=…: where the phone app starts Google sign-in. A phone asks "… wants to use
 * <address> to sign in", naming the first address opened, so that is this site and not Neon
 * Auth's long one. The app gets the one-time token from Neon Auth; this page only takes the
 * token and builds the address itself, so it can't be used to send anyone elsewhere.
 * Google comes back through /app/sign-in/.
 */
const TOKEN = /^[A-Za-z0-9_-]{1,200}$/
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

export function GET(request) {
  const token = new URL(request.url).searchParams.get('token') ?? ''
  const authUrl = (process.env.NEON_AUTH_BASE_URL ?? '').replace(/\/$/, '')
  const location = TOKEN.test(token) && authUrl ? `${authUrl}/sign-in/social/init?token=${token}` : `${basePath}/app/sign-in/?error=google_failed`
  return new Response(null, {
    status: 307,
    headers: { Location: location, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}
