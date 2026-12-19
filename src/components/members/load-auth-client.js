'use client'

/**
 * The Neon Auth browser client, loaded on first use: it is most of the sign-in page's script,
 * and the page needs it only once someone presses a button (keeps /login/ in the script budget).
 * Rejects if the chunk can't load; callers treat that like any failed request.
 */
export async function loadAuthClient() {
  const { authClient } = await import('@/lib/auth/client')
  if (!authClient) throw new Error('Neon Auth client is browser-only')
  return authClient
}

/**
 * The session's short-lived Neon JWT for `Authorization: Bearer` to Go, loading the client the
 * same way. `null` when signed out or when the client can't load. Memory only: never stored.
 * @returns {Promise<string | null>}
 */
export async function loadBrowserToken() {
  try {
    const { getBrowserToken } = await import('@/lib/auth/client')
    return await getBrowserToken()
  } catch {
    return null
  }
}

/**
 * Ends this browser's Neon session through Next's /auth/sign-out (which clears the cookies).
 * Resolves true when Neon accepted it.
 */
export async function signOutHere() {
  try {
    const { authClient, forgetBrowserToken } = await import('@/lib/auth/client')
    if (!authClient) return false
    forgetBrowserToken()
    const { error } = await authClient.signOut()
    return !error
  } catch {
    return false
  }
}
