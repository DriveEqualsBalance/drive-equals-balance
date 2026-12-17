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
