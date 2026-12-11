'use client'

import { useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { homeUrl } from '@/lib/site-urls'

/**
 * POST /api/auth/sign-out (204, idempotent), then replace the page so Back doesn't show member data.
 * @param {{ className?: string, statusId?: string }} props
 */
export default function SignOutButton({ className = 'button button--secondary' }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function signOut() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await api('POST', '/api/auth/sign-out', {})
      window.location.replace(homeUrl)
    } catch (err) {
      setPending(false)
      setError(errorMessage(err))
    }
  }

  return (
    <span className="sign-out">
      <button type="button" className={className} onClick={signOut} aria-disabled={pending || undefined}>
        {pending ? 'Signing out…' : 'Sign out'}
      </button>
      <span className="member-status member-status--error sign-out__error" role="status" aria-live="polite">
        {error}
      </span>
    </span>
  )
}
