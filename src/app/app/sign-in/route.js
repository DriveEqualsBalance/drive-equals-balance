import { APP_SCHEME } from '@/lib/site-constants'

/**
 * /app/sign-in/: the way back into the phone app after Google or an emailed link. Neon Auth only
 * returns to web addresses, so it comes here with `?neon_auth_session_verifier=…` (or `?error=…`)
 * and this page passes just that on to the app. src/proxy.js leaves the verifier alone on this
 * page: the app swaps it for a session, never this site.
 *
 * The app only takes an emailed link's verifier if it asked for one (see its src/lib/auth.ts).
 */
const VERIFIER_PARAM = 'neon_auth_session_verifier'
const SAFE = /^[A-Za-z0-9._~+/=-]{1,1024}$/

/** The app's address, carrying only a well-formed verifier or error code. */
function appLink(params) {
  const verifier = params.get(VERIFIER_PARAM)
  const error = params.get('error')
  const query = new URLSearchParams()
  if (verifier && SAFE.test(verifier)) query.set('verifier', verifier)
  else query.set('error', error && SAFE.test(error) ? error : 'link_failed')
  return `${APP_SCHEME}://sign-in?${query}`
}

export function GET(request) {
  const link = appLink(new URL(request.url).searchParams)
  const nonce = crypto.randomUUID()
  // `link` is URLSearchParams output on a fixed scheme, so it holds no quotes or angle brackets.
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Back to the app — Drive Equals Balance</title>
<style nonce="${nonce}">
body{margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;background:#16181b;color:#f2f3f4;font:18px/1.5 system-ui,sans-serif;text-align:center}
a{display:inline-block;padding:14px 24px;border-radius:8px;background:#ff6a13;color:#16181b;font-weight:600;text-decoration:none}
p{max-width:32ch}
</style>
</head>
<body>
<main>
<h1>Back to the app</h1>
<p><a id="open" href="${link.replaceAll('&', '&amp;')}">Open Drive Equals Balance</a></p>
<p>Nothing happening? Open this link on the phone that has the app.</p>
</main>
<script nonce="${nonce}">location.href=document.getElementById('open').href</script>
</body>
</html>`
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
