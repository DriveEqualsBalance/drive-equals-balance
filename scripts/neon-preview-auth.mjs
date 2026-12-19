#!/usr/bin/env node
/**
 * Preview builds only (VERCEL_ENV=preview): point this preview's Neon branch's Auth at the git
 * branch's stable URL (VERCEL_BRANCH_URL). Run by the web service's buildCommand in vercel.json,
 * before `next build`. Idempotent: it reads each setting first and changes only what differs.
 *
 *   1. Find the Neon branch from the ep-… endpoint id in NEON_AUTH_BASE_URL's host.
 *   2. Refuse the project's default/primary (production) branch, and any branch that isn't a
 *      per-preview branch (name starting preview/, as the Neon–Vercel integration names them, with
 *      a parent), so a shared branch such as dev is never touched.
 *   3. Trust https://$VERCEL_BRANCH_URL.
 *   4. Email and password off, magic link on (previews inherit production's settings; this is a
 *      second line of defence).
 *   5. Webhook https://$VERCEL_BRANCH_URL/api/webhooks/neon, timeout 10 s, send.magic_link
 *      (+ user.before_create with SIGNUP_MODE=invite). Neon can't send custom headers, so Vercel
 *      Deployment Protection is passed with ?x-vercel-protection-bypass=$VERCEL_AUTOMATION_BYPASS_SECRET;
 *      without that secret send.magic_link stays off and Neon sends its own emails.
 *
 * It never fails the build: any missing variable or API error is a warning, and it exits 0.
 * It never prints NEON_API_KEY or the bypass secret. Setup: docs/neon-auth-setup.md, section 9.
 */
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DEFAULT_API = 'https://console.neon.tech/api/v2'
const BYPASS_PARAM = 'x-vercel-protection-bypass'
const WEBHOOK_PATH = '/api/webhooks/neon'
const TIMEOUT_SECONDS = 10
const REQUEST_TIMEOUT_MS = 10_000
const PREFIX = '[neon-preview-auth]'

/** The ep-… endpoint id that starts NEON_AUTH_BASE_URL's host, or null. */
export function endpointIdFromAuthUrl(authUrl) {
  if (!authUrl) return null
  let host
  try {
    host = new URL(authUrl).hostname
  } catch {
    return null
  }
  const label = host.split('.')[0]
  return /^ep-[a-z0-9-]+$/.test(label) ? label : null
}

/** VERCEL_BRANCH_URL (a bare host) as the https origin Neon should trust. */
export function trustedDomainFor(branchUrl) {
  const host = String(branchUrl).replace(/^https?:\/\//, '').replace(/\/+$/, '')
  return `https://${host}`
}

/** The webhook config this preview should have. */
export function webhookConfigFor({ branchUrl, signupMode, bypassSecret }) {
  let url = trustedDomainFor(branchUrl) + WEBHOOK_PATH
  const events = []
  if (bypassSecret) {
    url += `?${BYPASS_PARAM}=${encodeURIComponent(bypassSecret)}`
    events.push('send.magic_link')
  }
  if (signupMode === 'invite') events.push('user.before_create')
  return { enabled: events.length > 0, webhook_url: url, enabled_events: events, timeout_seconds: TIMEOUT_SECONDS }
}

/** Removes every secret, and any bypass query value, from text meant for the build log. */
export function redact(text, secrets = []) {
  let out = String(text)
  for (const s of secrets) {
    if (!s) continue
    out = out.split(s).join('***')
    const enc = encodeURIComponent(s)
    if (enc !== s) out = out.split(enc).join('***')
  }
  return out.replace(new RegExp(`(${BYPASS_PARAM}=)[^&\\s"']*`, 'g'), '$1***')
}

/** True for the project's default or primary branch, and for an unknown branch (refuse when unsure). */
export function isProductionBranch(branch) {
  if (!branch || typeof branch !== 'object') return true
  return branch.default === true || branch.primary === true
}

/** True only for a per-preview branch made by the Neon–Vercel integration: preview/… with a parent. */
export function isPerPreviewBranch(branch) {
  return (
    typeof branch?.name === 'string' &&
    branch.name.startsWith('preview/') &&
    typeof branch.parent_id === 'string' &&
    branch.parent_id !== ''
  )
}

export function sameWebhookConfig(want, have) {
  if (!have) return false
  const sorted = (a) => [...(a || [])].sort().join(',')
  return (
    Boolean(have.enabled) === want.enabled &&
    (have.webhook_url || '') === want.webhook_url &&
    sorted(have.enabled_events) === sorted(want.enabled_events) &&
    Number(have.timeout_seconds) === want.timeout_seconds
  )
}

function domainList(body) {
  const list = Array.isArray(body) ? body : body?.domains || []
  return list.map((d) => (typeof d === 'string' ? d : d?.domain)).filter(Boolean).map((d) => d.replace(/\/+$/, ''))
}

function magicLinkEnabled(plugins) {
  const ml = plugins?.magic_link ?? plugins?.['magic-link'] ?? plugins?.magicLink
  return ml?.enabled === true
}

class NeonError extends Error {}

/**
 * Does the work. `fetch` and `logger` ({log, warn}) are injected so tests use fakes.
 * Resolves in every case; it never throws.
 */
export async function run({ env, fetch, logger = console, timeoutMs = REQUEST_TIMEOUT_MS }) {
  const preview = env.VERCEL_ENV === 'preview'
  logger.log(`${PREFIX} VERCEL_ENV=${env.VERCEL_ENV || '(unset)'}: ${preview ? 'configuring this preview’s Neon Auth.' : 'not a preview, nothing to do.'}`)
  if (!preview) return

  const secrets = [env.NEON_API_KEY, env.VERCEL_AUTOMATION_BYPASS_SECRET]
  const log = (m) => logger.log(`${PREFIX} ${redact(m, secrets)}`)
  const warn = (m) => logger.warn(`${PREFIX} warning: ${redact(m, secrets)} Neon Auth on this preview was not (fully) configured; see docs/neon-auth-setup.md section 9.`)

  const missing = ['NEON_API_KEY', 'NEON_PROJECT_ID', 'NEON_AUTH_BASE_URL', 'VERCEL_BRANCH_URL'].filter((n) => !env[n])
  if (missing.length) return warn(`missing ${missing.join(', ')}.`)

  const ep = endpointIdFromAuthUrl(env.NEON_AUTH_BASE_URL)
  if (!ep) return warn(`NEON_AUTH_BASE_URL's host doesn't start with an ep-… endpoint id.`)

  const api = (env.NEON_API_URL || DEFAULT_API).replace(/\/+$/, '')
  const project = `/projects/${encodeURIComponent(env.NEON_PROJECT_ID)}`
  const call = async (method, path, body) => {
    const res = await fetch(api + path, {
      method,
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Authorization: `Bearer ${env.NEON_API_KEY}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    if (!res.ok) {
      let detail = ''
      try {
        detail = redact(await res.text(), secrets).slice(0, 300)
      } catch {}
      throw new NeonError(`${method} ${path} answered ${res.status}${detail ? `: ${detail}` : ''}`)
    }
    try {
      return await res.json()
    } catch {
      return {}
    }
  }

  try {
    const endpoint = await call('GET', `${project}/endpoints/${ep}`)
    const branchId = endpoint?.endpoint?.branch_id
    if (!branchId) return warn(`endpoint ${ep} has no branch_id.`)
    const b = `${project}/branches/${encodeURIComponent(branchId)}`

    const branch = (await call('GET', b))?.branch
    if (isProductionBranch(branch)) {
      return warn(`branch ${branchId} is the project's default (production) branch, or its flags are unknown; refusing to change it from a preview build.`)
    }
    if (!isPerPreviewBranch(branch)) {
      return warn(`branch ${branchId} (name preview/… with a parent required): not a per-preview branch; skipping.`)
    }

    const domain = trustedDomainFor(env.VERCEL_BRANCH_URL)
    if (domainList(await call('GET', `${b}/auth/domains`)).includes(domain)) {
      log(`trusted domain ${domain} already set on ${branchId}.`)
    } else {
      await call('POST', `${b}/auth/domains`, { domain, auth_provider: 'better_auth' })
      log(`trusted ${domain} on ${branchId}.`)
    }

    if ((await call('GET', `${b}/auth/email_and_password`))?.enabled === false) {
      log('email and password already off.')
    } else {
      await call('PATCH', `${b}/auth/email_and_password`, { enabled: false })
      log('turned email and password off.')
    }

    if (magicLinkEnabled(await call('GET', `${b}/auth/plugins`))) {
      log('magic link already on.')
    } else {
      await call('PATCH', `${b}/auth/plugins/magic-link`, { enabled: true })
      log('turned magic link on.')
    }

    const want = webhookConfigFor({
      branchUrl: env.VERCEL_BRANCH_URL,
      signupMode: env.SIGNUP_MODE,
      bypassSecret: env.VERCEL_AUTOMATION_BYPASS_SECRET,
    })
    if (!env.VERCEL_AUTOMATION_BYPASS_SECRET) {
      logger.warn(
        `${PREFIX} warning: VERCEL_AUTOMATION_BYPASS_SECRET is not set (Protection Bypass for Automation is off), so Neon can't reach this preview's webhook: send.magic_link stays unsubscribed and Neon sends its own sign-in emails.` +
          (env.SIGNUP_MODE === 'invite' ? ' Invite mode on previews needs the bypass secret, or new sign-ups are refused (user.before_create is subscribed but Deployment Protection blocks it).' : ''),
      )
    }
    if (sameWebhookConfig(want, await call('GET', `${b}/auth/webhooks`))) {
      log('webhook already up to date.')
    } else {
      await call('PUT', `${b}/auth/webhooks`, want)
      log(`webhook set: ${want.enabled ? `${want.webhook_url} [${want.enabled_events.join(', ')}]` : 'off'}.`)
    }
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      warn(`a Neon API request got no answer within ${timeoutMs} ms; stopped.`)
    } else {
      warn(err instanceof NeonError ? `Neon API: ${err.message}.` : `request failed: ${err?.message || err}.`)
    }
  }
}

function isMain() {
  try {
    return Boolean(process.argv[1]) && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
  } catch {
    return false
  }
}

if (isMain()) {
  run({ env: process.env, fetch: globalThis.fetch, logger: console })
    .catch((err) => console.warn(`${PREFIX} warning: ${redact(err?.message || err, [process.env.NEON_API_KEY, process.env.VERCEL_AUTOMATION_BYPASS_SECRET])}`))
    .finally(() => process.exit(0))
}
