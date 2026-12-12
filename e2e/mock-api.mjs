/**
 * A stand-in for the Go members API, so the e2e suite can render member pages signed in.
 * Started by playwright.config.mjs next to the app (API_ORIGIN points here).
 *
 * - With no session cookie, /api/me says signed out: pages render exactly as with no API at all.
 * - A `deb_session=e2e-member` cookie (see SIGNED_IN_COOKIE in pages.js) is a verified member
 *   with a fixed catalogue: one completed lesson, one open lesson with a body, one locked item.
 * - POST /api/auth/sign-out clears both cookies (204).
 * - Anything else answers 404, so a page that calls an unexpected endpoint fails visibly.
 *
 * Fixed dates and names keep screenshots stable.
 */
import http from 'node:http'

const PORT = Number(process.env.MOCK_API_PORT || 3199)
export const SESSION = 'e2e-member'

const USER = {
  id: 'u_e2e',
  email: 'rider@example.com',
  name: 'Sam',
  emailVerified: true,
  tier: 'member',
  createdAt: '2026-03-14T10:00:00Z',
}

const ITEMS = [
  {
    slug: 'slow-control',
    title: 'Slow control: clutch, rear brake and eyes up',
    summary: 'The three habits behind a tidy U-turn and figure of eight, with drills for a car park.',
    kind: 'video',
    requiredTier: 'member',
    locked: false,
    completed: true,
  },
  {
    slug: 'mod-2-roundabouts',
    title: 'Mod 2 roundabouts without the hesitation',
    summary: 'Lane choice, signals and when to commit, using real test-route footage.',
    kind: 'article',
    requiredTier: 'member',
    locked: false,
    completed: false,
  },
  {
    slug: 'advanced-cornering',
    title: 'Advanced cornering: limit points and vision',
    summary: 'Reading the road to set your speed before the bend, not in it.',
    kind: 'download',
    requiredTier: 'premium',
    locked: true,
    completed: false,
  },
]

const BODY = `<p>Most hesitation at roundabouts comes from deciding too late. Pick your lane on the approach, then look right early.</p>
<h3>On the approach</h3>
<ul><li>Check the signs for lane markings.</li><li>Mirrors, signal, position, then speed.</li></ul>
<p>Practise on quiet roundabouts first, then busier ones at the same time of day as your test.</p>`

function signedIn(request) {
  return (request.headers.cookie || '').split(/;\s*/).includes(`deb_session=${SESSION}`)
}

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(body))
}

const server = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')
  const member = signedIn(request)

  if (request.method === 'GET' && pathname === '/api/auth/config') {
    return send(response, 200, { passwordMinLength: 15, passwordMaxLength: 128, signUp: 'open' })
  }
  if (request.method === 'GET' && pathname === '/api/me') {
    return send(response, 200, { user: member ? USER : null })
  }
  if (request.method === 'POST' && pathname === '/api/auth/sign-out') {
    // Idempotent, like Go: clears the session and the display-only sign-in hint.
    response.writeHead(204, {
      'Set-Cookie': ['deb_session=; Path=/; Max-Age=0', 'deb_signed_in=; Path=/; Max-Age=0'],
    })
    return response.end()
  }
  if (!member) return send(response, 401, { error: { code: 'unauthenticated' } })

  if (request.method === 'GET' && pathname === '/api/content') {
    return send(response, 200, { items: ITEMS })
  }
  const match = pathname.match(/^\/api\/content\/([^/]+)$/)
  if (request.method === 'GET' && match) {
    const item = ITEMS.find((entry) => entry.slug === decodeURIComponent(match[1]))
    if (!item) return send(response, 404, { error: { code: 'not_found' } })
    if (item.locked) return send(response, 403, { error: { code: 'forbidden' }, requiredTier: item.requiredTier })
    return send(response, 200, {
      item: {
        ...item,
        bodyHtml: BODY,
        media: { type: item.kind === 'video' ? 'video' : 'download', available: false },
      },
    })
  }
  return send(response, 404, { error: { code: 'not_found' } })
})

server.listen(PORT, '127.0.0.1', () => console.log(`mock API on http://127.0.0.1:${PORT}`))
