/**
 * A stand-in for the Go members API and for Neon Auth's server-side token call, so the e2e
 * suite can render member pages signed in. Started by playwright.config.mjs next to the app
 * (API_ORIGIN and NEON_AUTH_BASE_URL point here).
 *
 * Sessions: the Neon session cookie `__Secure-neon-auth.session_token` is `e2e-member`, or
 * `e2e-member.<tag>` for a test that needs its own state (signIn in pages.js). Like Neon, the
 * session's token (the cookie value, and `session.token` from get-session) is opaque and is NOT
 * what Go accepts: /neon-auth/token mints a separate JWT-shaped token (no sid, no jti, like
 * Neon's), and /api/* accepts only that. Calls are still recorded per session token. Tags:
 *   - `fresh…`: signed in a minute ago; `stale…`: 11 minutes ago; otherwise a fixed old date.
 *   - `…noname…`: the member has no name yet (as a new Neon user does), until update-user sets one.
 *   - for DELETE /api/account/data: `…reauth…` 409, `…retry…` 502 once then 204,
 *     `…off…` 503, `…down…` drops the connection (Go unreachable), otherwise 204. Calls are counted per token (GET /e2e/calls?token=…).
 *
 * - GET /neon-auth/token: Neon's "JWT for this session": `{ token }` (plus a refreshed
 *   Set-Cookie when `__Secure-neon-auth.e2e_refresh=1` is sent too); without a session, 401.
 * - GET /neon-auth/get-session: the session, or the swap of a session verifier on the way back
 *   from an emailed link (`ml-good`, no challenge cookie needed) or Google (`good`, with the
 *   challenge cookie); any other value is spent.
 * - POST /neon-auth/sign-out, /revoke-sessions, /update-user: Neon's answers (sign-out clears
 *   the session cookie; update-user's name is the session's name from then on, in /api/me and
 *   get-session). Each body is recorded for /e2e/calls too.
 * - /api/*: like Go, an unsafe method (PUT, POST, PATCH, DELETE) without this site's `Origin`
 *   is 403 `bad_origin`, server-to-server calls included (MOCK_ALLOWED_ORIGINS, comma-separated;
 *   default the e2e app's own origin). Identity is `Authorization: Bearer <JWT>` only, and only a
 *   JWT from /neon-auth/token: the opaque session token is refused. Without one /api/me says
 *   signed out, so pages render exactly as with no API at all. With it, a verified member
 *   with a fixed catalogue: one completed lesson, one open lesson with a body, one locked item.
 * - GET/PUT /api/pass-plan: the session's saved Pass Plan, kept in memory (PUT bodies recorded as `passPlan`).
 * - POST /api/quiz/attempts and /api/quiz/attempts/<id>/answers: quizzes drawn from the real bank
 *   (backend/internal/quiz/bank), with Go's checks, sizes and pass mark. Options are shuffled; each
 *   start is recorded as `quiz` with its answer key (`answers`: question id -> right option as
 *   shown), so a test can answer right or wrong on purpose.
 * - Anything else answers 404, so a page that calls an unexpected endpoint fails visibly.
 *
 * Fixed dates and names keep screenshots stable.
 */
import { readFileSync, readdirSync } from 'node:fs'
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

const NEON_SESSION_COOKIE = '__Secure-neon-auth.session_token'

const isSession = (value) => value === SESSION || (typeof value === 'string' && value.startsWith(`${SESSION}.`))

/** The Neon session cookie's value when it names a mock session, else null. */
function neonSession(request) {
  for (const pair of (request.headers.cookie || '').split(/;\s*/)) {
    const [name, ...rest] = pair.split('=')
    if (name === NEON_SESSION_COOKIE && isSession(rest.join('='))) return rest.join('=')
  }
  return null
}

/** Origins Go accepts on unsafe requests (PUBLIC_ORIGIN and friends). */
const ALLOWED_ORIGINS = (process.env.MOCK_ALLOWED_ORIGINS || 'http://localhost:3100').split(',')
const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** JWTs minted by /neon-auth/token, mapped to their session token. */
const jwts = new Map()

/**
 * A JWT-shaped token for a session, as Neon's /token returns: EdDSA header, iss/aud the auth
 * origin, sub, iat and exp 15 minutes on, and no sid or jti. The signature is not real; the mock
 * knows its own tokens. Never equal to the session token.
 */
function mintJwt(session) {
  const now = Math.floor(Date.now() / 1000)
  const origin = `http://127.0.0.1:${PORT}`
  const token = [
    b64url({ alg: 'EdDSA', kid: 'e2e-key', typ: 'JWT' }),
    b64url({ iss: origin, aud: origin, sub: USER.id, iat: now, exp: now + 15 * 60 }),
    Buffer.from(`e2e-signature-${jwts.size}`).toString('base64url'),
  ].join('.')
  jwts.set(token, session)
  return token
}

/** The session behind a Bearer JWT this mock minted, else null (the session token itself is refused). */
function bearer(request) {
  const token = (request.headers.authorization || '').replace(/^Bearer /, '')
  return jwts.get(token) ?? null
}

/** Calls the tests read back, per session token: `{ deleteData, signOut, revokeSessions, updateUser, progress, badOrigin }`. */
const calls = new Map()
function record(token, kind, body = null) {
  const entry = calls.get(token) || {}
  ;(entry[kind] ||= []).push(body)
  calls.set(token, entry)
  return entry[kind].length
}

function readBody(request) {
  return new Promise((resolve) => {
    let raw = ''
    request.on('data', (chunk) => (raw += chunk))
    request.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : null)
      } catch {
        resolve(null)
      }
    })
  })
}

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(body))
}

/** The quiz bank, as Go seeds it. Options[0] is the right answer. */
const BANK_DIR = new URL('../backend/internal/quiz/bank/', import.meta.url)
const BANK = readdirSync(BANK_DIR)
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) => JSON.parse(readFileSync(new URL(name, BANK_DIR), 'utf8')))
const AREAS = JSON.parse(readFileSync(new URL('../backend/internal/quiz/areas.json', import.meta.url), 'utf8'))
const shuffled = (list) => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
/** Quiz attempts by id: { member, questions: [{ q, order }], answers: {}, score }. */
const attempts = new Map()
let attemptSeq = 0

/** Go's quiz.Scope, quiz.Draw (round-robin over the areas, no repeats) and sizes. */
function drawQuiz(scope, areas) {
  let draw
  let n
  if (scope === 'final') {
    if (!Array.isArray(areas) || !areas.length || areas.length > 60 || new Set(areas).size !== areas.length) return null
    if (!areas.every((a) => AREAS.includes(a))) return null
    draw = areas
    n = Math.min(Math.max(3 * areas.length, 10), 40)
  } else {
    if (areas?.length || !AREAS.includes(scope)) return null
    draw = [scope]
    n = 10
  }
  const decks = new Map(shuffled(draw).map((a) => [a, shuffled(BANK.filter((q) => q.areas.includes(a)))]))
  const used = new Set()
  const out = []
  while (out.length < n) {
    let added = false
    for (const deck of decks.values()) {
      if (out.length === n) break
      while (deck.length) {
        const q = deck.shift()
        if (!used.has(q.id)) {
          used.add(q.id)
          out.push(q)
          added = true
          break
        }
      }
    }
    if (!added) break
  }
  return out
}

/** Saved Pass Plans (GET/PUT /api/pass-plan), per session token. */
const passPlans = new Map()

/** Names set with update-user, per session token. */
const names = new Map()

/** The member as this session sees it: no name for a `noname` tag until update-user sets one. */
function userFor(token) {
  // A tag with `alpha` is in the alpha group (Neon Auth role alpha): the site shows Alpha features.
  const alpha = token.includes('alpha')
  if (names.has(token)) return { ...USER, name: names.get(token), alpha }
  return token.includes('noname') ? { ...USER, name: null, alpha } : { ...USER, alpha }
}

/** When the session was created (signed in): see the tags above. */
function signedInAt(token) {
  const tag = token.slice(SESSION.length + 1)
  if (tag.startsWith('fresh')) return new Date(Date.now() - 60_000).toISOString()
  if (tag.startsWith('stale')) return new Date(Date.now() - 11 * 60_000).toISOString()
  return '2026-03-14T10:00:00Z'
}

const neonSessionFor = (token) => ({
  ...NEON_SESSION,
  session: { ...NEON_SESSION.session, token, createdAt: signedInAt(token), updatedAt: signedInAt(token) },
  user: { ...NEON_SESSION.user, name: userFor(token).name ?? '' },
})

const NEON_SESSION = {
  session: {
    id: 's_e2e',
    token: SESSION,
    userId: USER.id,
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
    expiresAt: '2099-01-01T00:00:00Z',
  },
  user: {
    id: USER.id,
    email: USER.email,
    name: USER.name,
    emailVerified: true,
    createdAt: '2026-03-14T10:00:00Z',
    updatedAt: '2026-03-14T10:00:00Z',
  },
}

const server = http.createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost')
  const member = bearer(request)
  const session = neonSession(request)

  if (request.method === 'GET' && pathname === '/e2e/calls') {
    return send(response, 200, calls.get(searchParams.get('token')) || {})
  }

  if (request.method === 'GET' && pathname === '/neon-auth/get-session') {
    // Back from an emailed link or Google: `good` / `ml-good` are swapped for the session, any
    // other value is spent. Like Neon: an emailed link's verifier (`ml-…`) stands on its own, while
    // a Google one also needs the challenge cookie set when sign-in started. Neon reads the
    // request's Origin as the site; one from elsewhere (a mail client's Referer) gets no session.
    const verifier = searchParams.get('neon_auth_session_verifier')
    const emailed = verifier?.startsWith('ml-')
    if (verifier && !emailed && !/(^|;\s*)__Secure-neon-auth\.session_challeng[ea]=/.test(request.headers.cookie || '')) {
      return send(response, 400, { code: 'SESSION_CHALLENGE_COOKIE_NOT_FOUND', message: 'Session challenge cookie not found' })
    }
    if (verifier && request.headers.origin && !ALLOWED_ORIGINS.includes(request.headers.origin)) {
      return send(response, 403, { code: 'INVALID_ORIGIN', message: 'Invalid origin' })
    }
    if (verifier === 'good' || verifier === 'ml-good') {
      response.setHeader('Set-Cookie', `${NEON_SESSION_COOKIE}=${SESSION}; Path=/; HttpOnly; Secure; SameSite=Lax`)
      return send(response, 200, NEON_SESSION)
    }
    if (verifier) return send(response, 400, { code: 'VERIFICATION_NOT_FOUND', message: 'Verification not found' })
    if (!session) return send(response, 200, null)
    // Like Neon: a cached copy of the session in cookies of their own.
    response.setHeader('Set-Cookie', [
      `__Secure-neon-auth.session_data=e2e; Path=/; HttpOnly; Secure; SameSite=Lax`,
      `__Secure-neon-auth.local.session_data=e2e; Path=/; HttpOnly; Secure; SameSite=Lax`,
    ])
    return send(response, 200, neonSessionFor(session))
  }
  if (request.method === 'POST' && pathname === '/neon-auth/sign-out') {
    if (session) record(session, 'signOut')
    response.setHeader('Set-Cookie', `${NEON_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`)
    return send(response, 200, { success: true })
  }
  if (request.method === 'POST' && (pathname === '/neon-auth/revoke-sessions' || pathname === '/neon-auth/update-user')) {
    if (!session) return send(response, 401, { code: 'UNAUTHORIZED' })
    const body = await readBody(request)
    record(session, pathname === '/neon-auth/update-user' ? 'updateUser' : 'revokeSessions', body)
    if (pathname === '/neon-auth/update-user' && typeof body?.name === 'string') names.set(session, body.name)
    return send(response, 200, { status: true })
  }
  if (request.method === 'GET' && pathname === '/neon-auth/token') {
    if (!session) return send(response, 401, { code: 'UNAUTHORIZED' })
    // Neon refreshes a session now and then, answering with Set-Cookie; a test asks for that here.
    if ((request.headers.cookie || '').includes(`${NEON_SESSION_COOKIE.replace('session_token', 'e2e_refresh')}=1`)) {
      response.setHeader('Set-Cookie', `${NEON_SESSION_COOKIE}=${session}; Path=/; HttpOnly; Secure; SameSite=Lax`)
    }
    return send(response, 200, { token: mintJwt(session) })
  }
  // Like Go's requestChecks, before identity: an unsafe /api/* request needs this site's Origin.
  if (pathname.startsWith('/api/') && UNSAFE.has(request.method) && !ALLOWED_ORIGINS.includes(request.headers.origin)) {
    if (member) record(member, 'badOrigin', { method: request.method, path: pathname, origin: request.headers.origin ?? null })
    return send(response, 403, { error: 'bad_origin' })
  }
  if (request.method === 'GET' && pathname === '/api/me') {
    return send(response, 200, { user: member ? userFor(member) : null })
  }
  if (!member) return send(response, 401, { error: { code: 'unauthenticated' } })

  if (request.method === 'DELETE' && pathname === '/api/account/data') {
    // Go: recent sign-in check, our data, the Neon user, the email; repeatable (see the tags above).
    const count = record(member, 'deleteData', { origin: request.headers.origin })
    if (member.includes('reauth')) return send(response, 409, { reason: 'reauth' })
    if (member.includes('off')) return send(response, 503, { reason: 'unavailable' })
    if (member.includes('down')) return request.socket.destroy()
    if (member.includes('retry') && count === 1) return send(response, 502, { reason: 'retry' })
    response.writeHead(204)
    return response.end()
  }
  if (pathname === '/api/pass-plan' && request.method === 'GET') {
    const saved = passPlans.get(member)
    return send(response, 200, saved ?? { state: null, updatedAt: null })
  }
  if (pathname === '/api/pass-plan' && request.method === 'PUT') {
    const body = await readBody(request)
    record(member, 'passPlan', body)
    if (!body?.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
      return send(response, 400, { error: 'invalid_request' })
    }
    const saved = { state: body.state, updatedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z') }
    passPlans.set(member, saved)
    return send(response, 200, saved)
  }
  if (request.method === 'POST' && pathname === '/api/quiz/attempts') {
    const body = await readBody(request)
    const drawn = drawQuiz(body?.scope, body?.areas)
    if (!drawn) return send(response, 400, { error: 'invalid_request' })
    const id = `qa_e2e${++attemptSeq}`
    const questions = drawn.map((q) => ({ q, order: shuffled([0, 1, 2, 3]) }))
    attempts.set(id, { member, questions, answers: {}, score: 0 })
    const answers = Object.fromEntries(questions.map(({ q, order }) => [q.id, order.indexOf(0)]))
    record(member, 'quiz', { id, scope: body.scope, answers })
    const passMark = Math.ceil((drawn.length * 4) / 5)
    return send(response, 201, {
      id,
      scope: body.scope,
      passMark,
      questions: questions.map(({ q, order }) => ({ id: q.id, prompt: q.q, options: order.map((i) => q.a[i]) })),
    })
  }
  const answering = pathname.match(/^\/api\/quiz\/attempts\/([^/]+)\/answers$/)
  if (request.method === 'POST' && answering) {
    const body = await readBody(request)
    const attempt = attempts.get(decodeURIComponent(answering[1]))
    if (!attempt || attempt.member !== member) return send(response, 404, { error: 'not_found' })
    const choice = body?.choice
    const entry = attempt.questions.find(({ q }) => q.id === body?.question)
    if (!entry || !Number.isInteger(choice) || choice < 0 || choice > 3) return send(response, 400, { error: 'invalid_request' })
    if (entry.q.id in attempt.answers) return send(response, 409, { error: 'already_answered' })
    const answer = entry.order.indexOf(0)
    attempt.answers[entry.q.id] = choice
    if (choice === answer) attempt.score++
    const answered = Object.keys(attempt.answers).length
    const total = attempt.questions.length
    const finished = answered === total
    return send(response, 200, {
      correct: choice === answer,
      answer,
      explain: entry.q.why,
      source: entry.q.src,
      score: attempt.score,
      answered,
      total,
      finished,
      passed: finished && attempt.score >= Math.ceil((total * 4) / 5),
    })
  }
  const progress = pathname.match(/^\/api\/progress\/([^/]+)$/)
  if (request.method === 'PUT' && progress) {
    const body = await readBody(request)
    record(member, 'progress', body)
    return send(response, 200, { slug: decodeURIComponent(progress[1]), completed: Boolean(body?.completed) })
  }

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
