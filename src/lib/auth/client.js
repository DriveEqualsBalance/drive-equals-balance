'use client'

import { createAuthClient } from '@neon/auth'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/**
 * The browser's Neon Auth client, talking to Next's handler at `/auth/*`
 * (src/app/auth/[...path]/route.js). Created from `@neon/auth`, not `@neon/auth/next`, whose
 * client assumes `/api/auth` (vercel.json sends all of `/api/*` to Go). `null` on the server.
 */
export const authClient = typeof window === 'undefined' ? null : createAuthClient(`${window.location.origin}${basePath}/auth`)

/**
 * The current session's short-lived Neon JWT, for `Authorization: Bearer` on browser calls to Go.
 * Kept in memory only: never write it to storage. `null` when signed out or on any failure.
 * @returns {Promise<string | null>}
 */
export async function getBrowserToken() {
  if (!authClient) return null
  try {
    const { data } = await authClient.getSession()
    const token = data?.session?.token
    return typeof token === 'string' && token ? token : null
  } catch {
    return null
  }
}
