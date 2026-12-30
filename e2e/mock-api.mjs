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
 * - /api/theory/attempts (start, current, latest, answers/<question>, finish): practice theory
 *   tests drawn from the real bank (backend/internal/theory/bank), with Go's sizes (50, 3 or 4 per
 *   topic), 57 minutes, the 30-second grace and a pass mark of 43. Each start is recorded as
 *   `theory` with its answer key (question id -> right option as shown). POST
 *   /e2e/theory-clock?token=<session>&ms=<n> moves that session's clock n ms on, so a test can
 *   run the clock out.
 * - GET /api/quiz/attempts?scope=<scope>: that scope's finished quizzes, newest first.
 * - POST /api/theory/quizzes and /api/theory/quizzes/<id>/answers: 10-question topic quizzes
 *   (Go's StartTopicQuiz, AnswerTopicQuiz: 9 to pass, one that can't be passed counts as a fail).
 *   Each start is recorded as `topicQuiz` with its answer key.
 * - GET /api/theory/progress (each topic's run, Go's theory.Streak, and finished tests) and GET
 *   /api/theory/attempts/<id> (one finished test).
 * - GET /api/theory/topics/<topic>: every question in a topic, with answers, in a random order
 *   (Go's StudyTheory). Each is recorded as `theoryStudy` with its answer key, as for a test.
 * - /api/cbt/…: the CBT course's interactive lessons (mock-cbt.mjs). Each round started is recorded as `cbt`
 *   with its answer key, and each control opened as `cbtExplored`.
 * - Anything else answers 404, so a page that calls an unexpected endpoint fails visibly.
 *
 * Fixed dates and names keep screenshots stable.
 */
import { readFileSync, readdirSync } from 'node:fs'
import http from 'node:http'
import { cbtRoute } from './mock-cbt.mjs'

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

/** Go's quiz.InSet: the CBT course's questions, or everyone else's. */
const CBT_ONLY = ['CBT syllabus', 'ATB manual']
const inSet = (q, set) => (set === 'cbt' ? ['The Highway Code', 'National riding standard', ...CBT_ONLY].includes(q.src) : !CBT_ONLY.includes(q.src))

/** Go's quiz.Scope, quiz.Draw (round-robin over the areas, no repeats) and sizes. */
function drawQuiz(scope, areas, set = '') {
  if (set !== '' && set !== 'cbt') return null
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
  const decks = new Map(shuffled(draw).map((a) => [a, shuffled(BANK.filter((q) => inSet(q, set) && q.areas.includes(a)))]))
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

/** The theory test bank, as Go seeds it, by topic (Go's theory.Topics order). */
const THEORY_DIR = new URL('../backend/internal/theory/bank/', import.meta.url)
const THEORY_TOPICS = [
  'alertness', 'attitude', 'safety-motorcycle', 'safety-margins', 'hazard-awareness', 'vulnerable-road-users',
  'other-vehicles', 'road-conditions', 'motorway-rules', 'rules-of-the-road', 'signs', 'documents', 'incidents', 'loading',
]
const THEORY_BANK = readdirSync(THEORY_DIR)
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) => JSON.parse(readFileSync(new URL(name, THEORY_DIR), 'utf8')))
const THEORY = { size: 50, passMark: 43, duration: 57 * 60_000, grace: 30_000 }
/** Theory tests per session: { current, last }; each { id, questions (as shown, with answer), answers, flags, startedAt, deadline, finishedAt, score, topics }. */
const theory = new Map()
const theoryClock = new Map()
const theoryNow = (member) => Date.now() + (theoryClock.get(member) || 0)

/** Go's theory.Draw: 3 per topic, 4 for 8 of them, fresh questions before the last test's. */
function drawTheory(avoid) {
  const fours = new Set(shuffled(THEORY_TOPICS).slice(0, THEORY.size - 3 * THEORY_TOPICS.length))
  const out = []
  for (const topic of THEORY_TOPICS) {
    const pool = shuffled(THEORY_BANK.filter((q) => q.topic === topic))
    const ordered = [...pool.filter((q) => !avoid.has(q.id)), ...pool.filter((q) => avoid.has(q.id))]
    out.push(...ordered.slice(0, fours.has(topic) ? 4 : 3))
  }
  return shuffled(out).map(presentTheory)
}

/** Go's theory.Present: a question as shown, options shuffled, with its answer. */
function presentTheory(q) {
  const order = shuffled([0, 1, 2, 3])
  const shown = { id: q.id, topic: q.topic, prompt: q.q, options: order.map((i) => q.a[i]), answer: order.indexOf(0), explain: q.why, source: q.src }
  if (q.sign) Object.assign(shown, { sign: q.sign, alt: q.alt })
  return shown
}

/** Topic quizzes per session, newest first; each { id, topic, questions (with answer), answers, score, startedAt, finishedAt }. */
const topicQuizzes = new Map()
/** Go's theory.QuizSize, QuizPassMark and ProficientRun. */
const TOPIC_QUIZ = { size: 10, passMark: 9, run: 10 }
/** Go's theory.QuizOutcome: passed once finished with 9 right; failed as soon as 9 can't be reached. */
function topicQuizOutcome(q) {
  const answered = Object.keys(q.answers).length
  return { passed: answered >= TOPIC_QUIZ.size && q.score >= TOPIC_QUIZ.passMark, failed: answered - q.score > TOPIC_QUIZ.size - TOPIC_QUIZ.passMark }
}

/** Go's theory.Topics titles, for the study endpoint. */
const THEORY_TITLES = {
  alertness: 'Alertness', attitude: 'Attitude', 'safety-motorcycle': 'Safety and your motorcycle', 'safety-margins': 'Safety margins',
  'hazard-awareness': 'Hazard awareness', 'vulnerable-road-users': 'Vulnerable road users', 'other-vehicles': 'Other types of vehicle',
  'road-conditions': 'Road conditions and motorcycle handling', 'motorway-rules': 'Motorway rules', 'rules-of-the-road': 'Rules of the road',
  signs: 'Road and traffic signs', documents: 'Essential documents', incidents: 'Incidents, accidents and emergencies', loading: 'Motorcycle loading',
}

const iso = (ms) => new Date(ms).toISOString()
const theoryAttempt = (t, member) => ({
  id: t.id,
  startedAt: iso(t.startedAt),
  deadline: iso(t.deadline),
  now: iso(theoryNow(member)),
  passMark: THEORY.passMark,
  questions: t.questions.map(({ answer, explain, source, ...q }) => q),
  answers: { ...t.answers },
  flags: [...t.flags],
})
const theoryResult = (t) => ({
  id: t.id,
  score: t.score,
  total: t.questions.length,
  passMark: THEORY.passMark,
  passed: t.score >= THEORY.passMark,
  timedOut: t.finishedAt >= t.deadline,
  finishedAt: iso(t.finishedAt),
  topics: t.topics,
  questions: t.questions.map((q) => ({ ...q, choice: q.id in t.answers ? t.answers[q.id] : null })),
})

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
  if (request.method === 'POST' && pathname === '/e2e/theory-clock') {
    const token = searchParams.get('token')
    theoryClock.set(token, (theoryClock.get(token) || 0) + Number(searchParams.get('ms') || 0))
    return send(response, 200, { offset: theoryClock.get(token) })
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
  const cbt = await cbtRoute({
    method: request.method, pathname, member, body: () => readBody(request), record: (kind, body) => record(member, kind, body),
  })
  if (cbt) {
    if (cbt[0] !== 204) return send(response, ...cbt)
    response.writeHead(204)
    return response.end()
  }
  if (request.method === 'POST' && pathname === '/api/quiz/attempts') {
    const body = await readBody(request)
    const drawn = drawQuiz(body?.scope, body?.areas, body?.set)
    if (!drawn) return send(response, 400, { error: 'invalid_request' })
    const id = `qa_e2e${++attemptSeq}`
    const questions = drawn.map((q) => ({ q, order: shuffled([0, 1, 2, 3]) }))
    for (const [old, a] of attempts) if (a.member === member && a.scope === body.scope && !a.finishedAt) attempts.delete(old)
    attempts.set(id, { member, scope: body.scope, questions, answers: {}, score: 0, startedAt: Date.now(), finishedAt: null })
    const answers = Object.fromEntries(questions.map(({ q, order }) => [q.id, order.indexOf(0)]))
    record(member, 'quiz', { id, scope: body.scope, set: body.set, sources: [...new Set(drawn.map((q) => q.src))], answers })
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
    if (finished) attempt.finishedAt = Date.now()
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
  if (request.method === 'GET' && pathname === '/api/quiz/attempts') {
    const scope = searchParams.get('scope')
    if (scope !== 'final' && !AREAS.includes(scope)) return send(response, 400, { error: 'invalid_request' })
    const list = [...attempts.entries()]
      .filter(([, a]) => a.member === member && a.scope === scope && a.finishedAt)
      .sort(([, x], [, y]) => y.finishedAt - x.finishedAt)
      .map(([id, a]) => {
        const total = a.questions.length
        return { id, score: a.score, total, answered: total, passed: a.score >= Math.ceil((total * 4) / 5), finished: true, startedAt: iso(a.startedAt), finishedAt: iso(a.finishedAt) }
      })
    return send(response, 200, { attempts: list })
  }
  const quizzes = topicQuizzes.get(member) || []
  if (request.method === 'POST' && pathname === '/api/theory/quizzes') {
    const body = await readBody(request)
    const topic = body?.topic
    if (!THEORY_TITLES[topic]) return send(response, 404, { error: 'not_found' })
    const id = `tq_e2e${++attemptSeq}`
    const questions = shuffled(THEORY_BANK.filter((q) => q.topic === topic)).slice(0, TOPIC_QUIZ.size).map(presentTheory)
    const kept = quizzes.filter((q) => q.topic !== topic || q.finishedAt || topicQuizOutcome(q).failed)
    topicQuizzes.set(member, [{ id, topic, questions, answers: {}, score: 0, startedAt: theoryNow(member), finishedAt: null }, ...kept])
    record(member, 'topicQuiz', { id, topic, answers: Object.fromEntries(questions.map((q) => [q.id, q.answer])) })
    return send(response, 201, {
      id, topic, title: THEORY_TITLES[topic], passMark: TOPIC_QUIZ.passMark,
      questions: questions.map(({ answer, explain, source, ...q }) => q),
    })
  }
  const quizAnswering = pathname.match(/^\/api\/theory\/quizzes\/([^/]+)\/answers$/)
  if (request.method === 'POST' && quizAnswering) {
    const body = await readBody(request)
    const q = quizzes.find((x) => x.id === decodeURIComponent(quizAnswering[1]))
    if (!q) return send(response, 404, { error: 'not_found' })
    const choice = body?.choice
    const asked = q.questions.find((x) => x.id === body?.question)
    if (!asked || !Number.isInteger(choice) || choice < 0 || choice > 3) return send(response, 400, { error: 'invalid_request' })
    if (asked.id in q.answers) return send(response, 409, { error: 'already_answered' })
    q.answers[asked.id] = choice
    if (choice === asked.answer) q.score++
    const answered = Object.keys(q.answers).length
    const finished = answered === q.questions.length
    if (finished) q.finishedAt = theoryNow(member)
    return send(response, 200, {
      correct: choice === asked.answer, answer: asked.answer, explain: asked.explain, source: asked.source,
      score: q.score, answered, total: q.questions.length, finished, passed: topicQuizOutcome(q).passed,
    })
  }
  const tests = theory.get(member) || {}
  if (request.method === 'GET' && pathname === '/api/theory/progress') {
    const topics = THEORY_TOPICS.map((topic) => {
      const list = quizzes
        .filter((q) => q.topic === topic && (q.finishedAt || topicQuizOutcome(q).failed))
        .map((q) => ({
          id: q.id, score: q.score, total: q.questions.length, answered: Object.keys(q.answers).length,
          passed: topicQuizOutcome(q).passed, finished: Boolean(q.finishedAt),
          startedAt: iso(q.startedAt), finishedAt: q.finishedAt ? iso(q.finishedAt) : null,
        }))
      const firstFail = list.findIndex((q) => !q.passed)
      const streak = firstFail < 0 ? list.length : firstFail
      return {
        topic, title: THEORY_TITLES[topic], streak, target: TOPIC_QUIZ.run, proficient: streak >= TOPIC_QUIZ.run,
        taken: list.length, passed: list.filter((q) => q.passed).length, quizzes: list.slice(0, 20),
      }
    })
    const done = (tests.done || []).map((t) => ({
      id: t.id, score: t.score, total: t.questions.length, passed: t.score >= THEORY.passMark,
      timedOut: t.finishedAt >= t.deadline, finishedAt: iso(t.finishedAt),
    }))
    return send(response, 200, { topics, tests: done })
  }
  if (request.method === 'POST' && pathname === '/api/theory/attempts') {
    const now = theoryNow(member)
    const id = `ta_e2e${++attemptSeq}`
    const questions = drawTheory(new Set((tests.last?.questions || []).map((q) => q.id)))
    tests.current = { id, questions, answers: {}, flags: [], startedAt: now, deadline: now + THEORY.duration, finishedAt: null, score: 0, topics: [] }
    theory.set(member, tests)
    record(member, 'theory', { id, answers: Object.fromEntries(questions.map((q) => [q.id, q.answer])) })
    return send(response, 201, theoryAttempt(tests.current, member))
  }
  if (request.method === 'GET' && pathname === '/api/theory/attempts/current') {
    return tests.current ? send(response, 200, theoryAttempt(tests.current, member)) : send(response, 404, { error: 'not_found' })
  }
  if (request.method === 'GET' && pathname === '/api/theory/attempts/latest') {
    return tests.last ? send(response, 200, theoryResult(tests.last)) : send(response, 404, { error: 'not_found' })
  }
  const studying = pathname.match(/^\/api\/theory\/topics\/([^/]+)$/)
  if (request.method === 'GET' && studying) {
    const topic = decodeURIComponent(studying[1])
    if (!THEORY_TITLES[topic]) return send(response, 404, { error: 'not_found' })
    const questions = shuffled(THEORY_BANK.filter((q) => q.topic === topic)).map(presentTheory)
    record(member, 'theoryStudy', { topic, answers: Object.fromEntries(questions.map((q) => [q.id, q.answer])) })
    return send(response, 200, { topic, title: THEORY_TITLES[topic], questions })
  }
  const theoryTest = (id) => [tests.current, tests.last].find((t) => t && t.id === decodeURIComponent(id))
  const saving = pathname.match(/^\/api\/theory\/attempts\/([^/]+)\/answers\/([^/]+)$/)
  if (request.method === 'PUT' && saving) {
    const body = await readBody(request)
    const t = theoryTest(saving[1])
    const qid = decodeURIComponent(saving[2])
    const choice = body?.choice
    if (choice !== null && !(Number.isInteger(choice) && choice >= 0 && choice <= 3)) return send(response, 400, { error: 'invalid_request' })
    if (!t) return send(response, 404, { error: 'not_found' })
    if (!t.questions.some((q) => q.id === qid)) return send(response, 400, { error: 'invalid_request' })
    if (t.finishedAt !== null || theoryNow(member) > t.deadline + THEORY.grace) return send(response, 409, { error: 'test_over' })
    if (choice === null) delete t.answers[qid]
    else t.answers[qid] = choice
    t.flags = t.flags.filter((f) => f !== qid)
    if (body?.flagged) t.flags.push(qid)
    response.writeHead(204)
    return response.end()
  }
  const finishing = pathname.match(/^\/api\/theory\/attempts\/([^/]+)\/finish$/)
  if (request.method === 'POST' && finishing) {
    const t = theoryTest(finishing[1])
    if (!t) return send(response, 404, { error: 'not_found' })
    if (t.finishedAt === null) {
      const now = theoryNow(member)
      if (Object.keys(t.answers).length < t.questions.length && now < t.deadline) return send(response, 409, { error: 'unanswered' })
      t.finishedAt = now
      t.score = t.questions.filter((q) => t.answers[q.id] === q.answer).length
      t.topics = THEORY_TOPICS.map((topic) => {
        const qs = t.questions.filter((q) => q.topic === topic)
        return { topic, right: qs.filter((q) => t.answers[q.id] === q.answer).length, total: qs.length }
      }).filter((ts) => ts.total)
      tests.last = t
      tests.current = null
      tests.done = [t, ...(tests.done || [])]
    }
    return send(response, 200, theoryResult(t))
  }
  const oneTest = pathname.match(/^\/api\/theory\/attempts\/([^/]+)$/)
  if (request.method === 'GET' && oneTest) {
    const t = (tests.done || []).find((x) => x.id === decodeURIComponent(oneTest[1]))
    return t ? send(response, 200, theoryResult(t)) : send(response, 404, { error: 'not_found' })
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
