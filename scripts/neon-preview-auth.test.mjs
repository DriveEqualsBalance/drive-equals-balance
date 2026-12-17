// node --test scripts/  (npm run test:scripts). Never calls Neon: every test uses a fake fetch.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  endpointIdFromAuthUrl,
  trustedDomainFor,
  webhookConfigFor,
  redact,
  isProductionBranch,
  isPerPreviewBranch,
  sameWebhookConfig,
  run,
} from './neon-preview-auth.mjs'

const API = 'https://console.neon.tech/api/v2'
const KEY = 'napi_secret_key_value'
const BYPASS = 'bypass-secret-value-123'
const AUTH_URL = 'https://ep-cool-river-a1b2c3d4.neonauth.us-east-2.aws.neon.tech/neondb/auth'

test('endpointIdFromAuthUrl takes the ep-… first host label', () => {
  assert.equal(endpointIdFromAuthUrl(AUTH_URL), 'ep-cool-river-a1b2c3d4')
  assert.equal(endpointIdFromAuthUrl('https://auth.example.com/x'), null)
  assert.equal(endpointIdFromAuthUrl('not a url'), null)
  assert.equal(endpointIdFromAuthUrl(''), null)
  assert.equal(endpointIdFromAuthUrl(undefined), null)
})

test('trustedDomainFor makes an https origin from VERCEL_BRANCH_URL', () => {
  assert.equal(trustedDomainFor('my-branch-proj.vercel.app'), 'https://my-branch-proj.vercel.app')
  assert.equal(trustedDomainFor('https://my-branch-proj.vercel.app/'), 'https://my-branch-proj.vercel.app')
})

test('webhookConfigFor with a bypass secret subscribes send.magic_link and appends the bypass', () => {
  const c = webhookConfigFor({ branchUrl: 'b.vercel.app', signupMode: 'open', bypassSecret: BYPASS })
  assert.deepEqual(c, {
    enabled: true,
    webhook_url: `https://b.vercel.app/api/webhooks/neon?x-vercel-protection-bypass=${BYPASS}`,
    enabled_events: ['send.magic_link'],
    timeout_seconds: 10,
  })
  const inv = webhookConfigFor({ branchUrl: 'b.vercel.app', signupMode: 'invite', bypassSecret: BYPASS })
  assert.deepEqual(inv.enabled_events, ['send.magic_link', 'user.before_create'])
})

test('webhookConfigFor encodes the bypass secret', () => {
  const c = webhookConfigFor({ branchUrl: 'b.vercel.app', signupMode: 'open', bypassSecret: 'a&b=c' })
  assert.equal(c.webhook_url, 'https://b.vercel.app/api/webhooks/neon?x-vercel-protection-bypass=a%26b%3Dc')
})

test('webhookConfigFor without a bypass secret leaves send.magic_link to Neon', () => {
  const open = webhookConfigFor({ branchUrl: 'b.vercel.app', signupMode: 'open', bypassSecret: '' })
  assert.equal(open.enabled, false)
  assert.deepEqual(open.enabled_events, [])
  assert.equal(open.webhook_url, 'https://b.vercel.app/api/webhooks/neon')
  const inv = webhookConfigFor({ branchUrl: 'b.vercel.app', signupMode: 'invite' })
  assert.equal(inv.enabled, true)
  assert.deepEqual(inv.enabled_events, ['user.before_create'])
})

test('redact hides the key, the bypass secret and any bypass query value', () => {
  const s = `Bearer ${KEY} https://b/api/webhooks/neon?x-vercel-protection-bypass=${BYPASS} and ?x-vercel-protection-bypass=other`
  const r = redact(s, [KEY, BYPASS, '', undefined])
  assert.ok(!r.includes(KEY))
  assert.ok(!r.includes(BYPASS))
  assert.ok(!r.includes('other'))
  assert.match(r, /x-vercel-protection-bypass=\*\*\*/)
  assert.equal(redact('plain', []), 'plain')
})

test('isProductionBranch is true for the default or primary branch', () => {
  assert.equal(isProductionBranch({ default: true }), true)
  assert.equal(isProductionBranch({ primary: true }), true)
  assert.equal(isProductionBranch({ default: false, primary: false }), false)
  assert.equal(isProductionBranch({}), false)
  // Unknown is not "safe": no branch object means refuse.
  assert.equal(isProductionBranch(undefined), true)
})

test('sameWebhookConfig ignores event order', () => {
  const a = { enabled: true, webhook_url: 'u', enabled_events: ['a', 'b'], timeout_seconds: 10 }
  assert.equal(sameWebhookConfig(a, { ...a, enabled_events: ['b', 'a'] }), true)
  assert.equal(sameWebhookConfig(a, { ...a, timeout_seconds: 5 }), false)
  assert.equal(sameWebhookConfig(a, { ...a, webhook_url: 'v' }), false)
  assert.equal(sameWebhookConfig(a, undefined), false)
})

// A fake Neon API: routes "METHOD /path" to a handler; records every call.
function fakeNeon(overrides = {}) {
  const calls = []
  const state = {
    branch: { id: 'br-preview-1', name: 'preview/my-branch', parent_id: 'br-main', default: false, primary: false },
    domains: [{ domain: 'https://other.vercel.app', auth_provider: 'better_auth' }],
    emailPassword: { enabled: true },
    plugins: { magic_link: { enabled: false } },
    webhooks: { enabled: false, enabled_events: [], timeout_seconds: 5 },
    ...overrides,
  }
  const P = '/projects/proj-1'
  const B = `${P}/branches/br-preview-1`
  const routes = {
    [`GET ${P}/endpoints/ep-cool-river-a1b2c3d4`]: () => [200, { endpoint: { branch_id: 'br-preview-1' } }],
    [`GET ${B}`]: () => [200, { branch: state.branch }],
    [`GET ${B}/auth/domains`]: () => [200, { domains: state.domains }],
    [`POST ${B}/auth/domains`]: (b) => (state.domains.push(b), [201, {}]),
    [`GET ${B}/auth/email_and_password`]: () => [200, state.emailPassword],
    [`PATCH ${B}/auth/email_and_password`]: (b) => ((state.emailPassword = { ...state.emailPassword, ...b }), [200, state.emailPassword]),
    [`GET ${B}/auth/plugins`]: () => [200, state.plugins],
    [`PATCH ${B}/auth/plugins/magic-link`]: (b) => ((state.plugins.magic_link = { ...state.plugins.magic_link, ...b }), [200, {}]),
    [`GET ${B}/auth/webhooks`]: () => [200, state.webhooks],
    [`PUT ${B}/auth/webhooks`]: (b) => ((state.webhooks = b), [200, b]),
    ...(overrides.routes || {}),
  }
  const fetch = async (url, init = {}) => {
    const method = init.method || 'GET'
    assert.ok(url.startsWith(API), `unexpected host ${url}`)
    assert.equal(init.headers?.Authorization, `Bearer ${KEY}`)
    const path = url.slice(API.length)
    const body = init.body ? JSON.parse(init.body) : undefined
    calls.push({ method, path, body })
    const h = routes[`${method} ${path}`]
    const [status, json] = h ? h(body) : [404, { message: 'not found' }]
    return { ok: status >= 200 && status < 300, status, json: async () => json, text: async () => JSON.stringify(json) }
  }
  return { fetch, calls, state }
}

function logger() {
  const lines = []
  return { lines, log: (m) => lines.push(['log', m]), warn: (m) => lines.push(['warn', m]) }
}

const ENV = {
  VERCEL_ENV: 'preview',
  VERCEL_BRANCH_URL: 'my-branch-proj.vercel.app',
  NEON_AUTH_BASE_URL: AUTH_URL,
  NEON_API_KEY: KEY,
  NEON_PROJECT_ID: 'proj-1',
  SIGNUP_MODE: 'open',
  VERCEL_AUTOMATION_BYPASS_SECRET: BYPASS,
}

const mutations = (calls) => calls.filter((c) => c.method !== 'GET')

test('run does nothing outside previews', async () => {
  for (const VERCEL_ENV of [undefined, 'production', 'development']) {
    const neon = fakeNeon()
    const out = logger()
    await run({ env: { ...ENV, VERCEL_ENV }, fetch: neon.fetch, logger: out })
    assert.equal(neon.calls.length, 0)
  }
})

test('run warns and stops when a variable is missing', async () => {
  for (const name of ['NEON_API_KEY', 'NEON_PROJECT_ID', 'NEON_AUTH_BASE_URL', 'VERCEL_BRANCH_URL']) {
    const neon = fakeNeon()
    const out = logger()
    await run({ env: { ...ENV, [name]: '' }, fetch: neon.fetch, logger: out })
    assert.equal(neon.calls.length, 0, name)
    assert.ok(out.lines.some(([lvl, m]) => lvl === 'warn' && m.includes(name)), name)
  }
})

test('run refuses the production (default or primary) branch', async () => {
  for (const branch of [{ id: 'br-preview-1', default: true }, { id: 'br-preview-1', primary: true }]) {
    const neon = fakeNeon({ branch })
    const out = logger()
    await run({ env: ENV, fetch: neon.fetch, logger: out })
    assert.deepEqual(mutations(neon.calls), [])
    assert.ok(out.lines.some(([lvl, m]) => lvl === 'warn' && /production|default/i.test(m)))
  }
})

test('run sets domain, methods and webhook, then is idempotent', async () => {
  const neon = fakeNeon()
  const out = logger()
  await run({ env: ENV, fetch: neon.fetch, logger: out })
  const B = '/projects/proj-1/branches/br-preview-1'
  assert.deepEqual(mutations(neon.calls), [
    { method: 'POST', path: `${B}/auth/domains`, body: { domain: 'https://my-branch-proj.vercel.app', auth_provider: 'better_auth' } },
    { method: 'PATCH', path: `${B}/auth/email_and_password`, body: { enabled: false } },
    { method: 'PATCH', path: `${B}/auth/plugins/magic-link`, body: { enabled: true } },
    {
      method: 'PUT',
      path: `${B}/auth/webhooks`,
      body: {
        enabled: true,
        webhook_url: `https://my-branch-proj.vercel.app/api/webhooks/neon?x-vercel-protection-bypass=${BYPASS}`,
        enabled_events: ['send.magic_link'],
        timeout_seconds: 10,
      },
    },
  ])
  const all = out.lines.map(([, m]) => m).join('\n')
  assert.ok(!all.includes(KEY), 'logged the API key')
  assert.ok(!all.includes(BYPASS), 'logged the bypass secret')

  // Second run against the now-configured branch changes nothing.
  neon.calls.length = 0
  await run({ env: ENV, fetch: neon.fetch, logger: logger() })
  assert.deepEqual(mutations(neon.calls), [])
})

test('run without a bypass secret leaves magic-link emails to Neon and warns', async () => {
  const neon = fakeNeon()
  const out = logger()
  const env = { ...ENV, VERCEL_AUTOMATION_BYPASS_SECRET: '' }
  await run({ env, fetch: neon.fetch, logger: out })
  const put = neon.calls.find((c) => c.method === 'PUT')
  assert.deepEqual(put.body.enabled_events, [])
  assert.equal(put.body.enabled, false)
  assert.ok(out.lines.some(([lvl, m]) => lvl === 'warn' && m.includes('VERCEL_AUTOMATION_BYPASS_SECRET')))
})

test('run never throws on API errors or a network failure, and redacts', async () => {
  const neon = fakeNeon({
    routes: { 'GET /projects/proj-1/branches/br-preview-1/auth/domains': () => [500, { message: `boom ${KEY}` }] },
  })
  const out = logger()
  await run({ env: ENV, fetch: neon.fetch, logger: out })
  assert.ok(out.lines.some(([lvl]) => lvl === 'warn'))
  assert.ok(!out.lines.map(([, m]) => m).join('\n').includes(KEY))

  const out2 = logger()
  await run({
    env: ENV,
    fetch: async () => {
      throw new Error(`connect failed for ${KEY}`)
    },
    logger: out2,
  })
  assert.ok(out2.lines.some(([lvl]) => lvl === 'warn'))
  assert.ok(!out2.lines.map(([, m]) => m).join('\n').includes(KEY))
})

test('run warns when the Auth URL has no ep-… endpoint id', async () => {
  const neon = fakeNeon()
  const out = logger()
  await run({ env: { ...ENV, NEON_AUTH_BASE_URL: 'https://auth.example.com' }, fetch: neon.fetch, logger: out })
  assert.equal(neon.calls.length, 0)
  assert.ok(out.lines.some(([lvl, m]) => lvl === 'warn' && m.includes('ep-')))
})

test('run honours NEON_API_URL', async () => {
  const seen = []
  await run({
    env: { ...ENV, NEON_API_URL: 'https://neon.fake/api/v2' },
    fetch: async (url) => (seen.push(url), { ok: false, status: 404, json: async () => ({}), text: async () => '' }),
    logger: logger(),
  })
  assert.ok(seen[0].startsWith('https://neon.fake/api/v2/projects/proj-1/endpoints/'))
})

test('isPerPreviewBranch needs a preview/ name and a parent', () => {
  assert.equal(isPerPreviewBranch({ name: 'preview/x', parent_id: 'br-main' }), true)
  assert.equal(isPerPreviewBranch({ name: 'dev', parent_id: 'br-main' }), false)
  assert.equal(isPerPreviewBranch({ name: 'preview/x', parent_id: '' }), false)
  assert.equal(isPerPreviewBranch({ name: 'preview/x' }), false)
  assert.equal(isPerPreviewBranch(undefined), false)
})

test('run skips a branch that is not a per-preview branch', async () => {
  for (const branch of [
    { id: 'br-preview-1', name: 'dev', parent_id: 'br-main' },
    { id: 'br-preview-1', name: 'preview/x', parent_id: null },
  ]) {
    const neon = fakeNeon({ branch })
    const out = logger()
    await run({ env: ENV, fetch: neon.fetch, logger: out })
    assert.deepEqual(mutations(neon.calls), [])
    assert.ok(out.lines.some(([lvl, m]) => lvl === 'warn' && m.includes('not a per-preview branch; skipping')))
  }
})

test('run makes no changes when the branch GET fails or is empty', async () => {
  const B = '/projects/proj-1/branches/br-preview-1'
  for (const answer of [[500, { message: 'boom' }], [200, {}]]) {
    const neon = fakeNeon({ routes: { [`GET ${B}`]: () => answer } })
    const out = logger()
    await run({ env: ENV, fetch: neon.fetch, logger: out })
    assert.deepEqual(mutations(neon.calls), [], String(answer[0]))
    assert.ok(out.lines.some(([lvl]) => lvl === 'warn'))
  }
})

test('run makes no changes when the endpoint has no branch_id', async () => {
  const neon = fakeNeon({ routes: { 'GET /projects/proj-1/endpoints/ep-cool-river-a1b2c3d4': () => [200, { endpoint: {} }] } })
  const out = logger()
  await run({ env: ENV, fetch: neon.fetch, logger: out })
  assert.deepEqual(mutations(neon.calls), [])
  assert.ok(out.lines.some(([lvl, m]) => lvl === 'warn' && m.includes('branch_id')))
})

test('run reads domains given as a bare array', async () => {
  const B = '/projects/proj-1/branches/br-preview-1'
  const domains = [{ domain: 'https://my-branch-proj.vercel.app', auth_provider: 'better_auth' }]
  const neon = fakeNeon({ routes: { [`GET ${B}/auth/domains`]: () => [200, domains] } })
  await run({ env: ENV, fetch: neon.fetch, logger: logger() })
  assert.ok(!neon.calls.some((c) => c.method === 'POST'), 'added a domain that was already trusted')
  assert.ok(neon.calls.some((c) => c.method === 'PUT' && c.path === `${B}/auth/webhooks`), 'stopped before the webhook')
})

test('run stops with a warning when a request stalls', async () => {
  const calls = []
  const stalled = (url, init) => {
    calls.push(url)
    // AbortSignal.timeout's timer doesn't hold the event loop open (a real socket would), so hold it here.
    const keepAlive = setTimeout(() => {}, 60_000)
    return new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => {
        clearTimeout(keepAlive)
        reject(init.signal.reason)
      })
    })
  }
  const out = logger()
  await run({ env: ENV, fetch: stalled, logger: out, timeoutMs: 20 })
  assert.equal(calls.length, 1)
  assert.ok(out.lines.some(([lvl, m]) => lvl === 'warn' && /no answer within 20 ms/.test(m)))
})

test('run logs one line saying whether it acts', async () => {
  const out = logger()
  await run({ env: { VERCEL_ENV: 'production' }, fetch: async () => assert.fail('fetched'), logger: out })
  assert.deepEqual(out.lines, [['log', '[neon-preview-auth] VERCEL_ENV=production: not a preview, nothing to do.']])
})

test('redact runs before truncation of an error body', async () => {
  const long = 'x'.repeat(290) + KEY
  const neon = fakeNeon({ routes: { 'GET /projects/proj-1/endpoints/ep-cool-river-a1b2c3d4': () => [500, long] } })
  const out = logger()
  await run({ env: ENV, fetch: neon.fetch, logger: out })
  const all = out.lines.map(([, m]) => m).join('\n')
  assert.ok(!all.includes(KEY.slice(0, 10)), 'a truncated key prefix leaked')
})
