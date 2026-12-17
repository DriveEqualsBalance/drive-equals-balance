'use client'

import { useState } from 'react'
import { loadAuthClient } from './load-auth-client'

/**
 * "Continue with Google": Neon Auth's OAuth redirect with our own Google client. Neon links it
 * to an existing account with the same verified email, so it signs in or signs up.
 * @param {object} props
 * @param {string} props.returnPath where to land after signing in (already checked by the page)
 * @param {string} props.errorPath where Neon sends a cancelled or failed sign-in (`?error=` added)
 * @param {(message: string) => void} props.onError shows a message in the form's status region
 */
export default function GoogleButton({ returnPath, errorPath, onError }) {
  const [pending, setPending] = useState(false)

  async function signIn() {
    if (pending) return
    setPending(true)
    const absolute = (path) => new URL(path, window.location.origin).href
    let failed = false
    try {
      const authClient = await loadAuthClient()
      // On success Better Auth's client navigates to Google itself.
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: absolute(returnPath),
        errorCallbackURL: absolute(errorPath),
      })
      failed = Boolean(error)
    } catch {
      failed = true
    }
    setPending(false)
    if (failed) onError('We couldn’t reach Google. Please try again.')
  }

  return (
    <button type="button" className="button button--secondary" onClick={signIn} aria-busy={pending || undefined}>
      Continue with Google
    </button>
  )
}
