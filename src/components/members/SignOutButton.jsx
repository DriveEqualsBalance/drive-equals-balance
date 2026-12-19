'use client'

import { useState } from 'react'
import { homeUrl } from '@/lib/site-urls'
import { signOutHere } from './load-auth-client'

/**
 * Ends the Neon session (Next's /auth/sign-out clears the cookies), then replaces the page so
 * Back doesn't show member data.
 * @param {{ className?: string }} props
 */
export default function SignOutButton({ className = 'button button--secondary' }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function signOut() {
    if (pending) return
    setPending(true)
    setError('')
    if (await signOutHere()) {
      window.location.replace(homeUrl)
      return
    }
    setPending(false)
    setError('We couldn’t sign you out. Please try again.')
  }

  return (
    <span className="sign-out">
      <button type="button" className={className} onClick={signOut} aria-disabled={pending || undefined}>
        {pending ? 'Signing out…' : 'Sign out'}
      </button>
      <span className="status status--error sign-out__error" role="status" aria-live="polite">
        {error}
      </span>
    </span>
  )
}
