/**
 * Saving the Pass Plan to the member's account: GET and PUT /api/pass-plan (members-api.md) with
 * the session's Neon JWT. The page also keeps its own copy in localStorage; the newer one wins.
 */
import { ApiError, api } from './api'
import { loadBrowserToken } from '@/components/members/load-auth-client'

const HINT_RE = /(?:^|;\s*)deb_signed_in=1(?:;|$)/

/** The `deb_signed_in` hint cookie (set beside the session; grants nothing). No hint: signed out. */
export const hasSignedInHint = () => typeof document !== 'undefined' && HINT_RE.test(document.cookie)

/**
 * The member's token, or null when signed out. Skips loading the auth client when there's no hint.
 * @returns {Promise<string | null>}
 */
export async function passPlanToken() {
  if (!hasSignedInHint()) return null
  return loadBrowserToken()
}

/**
 * The saved plan: `{ state, updatedAt }` (both null if none). Rejects with ApiError (401 when the
 * session has gone).
 * @param {string} token
 * @returns {Promise<{ state: object | null, updatedAt: string | null }>}
 */
export async function fetchSavedPlan(token) {
  const data = await api('GET', '/api/pass-plan', undefined, { token })
  return { state: data?.state ?? null, updatedAt: data?.updatedAt ?? null }
}

/**
 * Replaces the saved plan. Resolves true when saved, false if signed out; rejects on other errors.
 * @param {object} state
 */
export async function savePlan(state) {
  const token = await passPlanToken()
  if (!token) return false
  try {
    await api('PUT', '/api/pass-plan', { state }, { token })
    return true
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return false
    throw error
  }
}

/**
 * Changes the saved plan from outside the planner (the members area): reads the account's copy,
 * applies `change` to it and saves the result, stamped now so the planner prefers it.
 * Resolves the saved state; rejects with ApiError (401 when signed out).
 * @param {(state: object) => object} change gets and returns a plain state object
 */
export async function updateSavedPlan(change) {
  const token = await passPlanToken()
  if (!token) throw new ApiError(401, { error: 'unauthenticated' })
  const { state } = await fetchSavedPlan(token)
  const next = { ...change(state && typeof state === 'object' ? state : {}), savedAt: Date.now() }
  await api('PUT', '/api/pass-plan', { state: next }, { token })
  return next
}
