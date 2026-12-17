'use client'

import { useCallback, useState } from 'react'
import { loginUrl } from '@/lib/site-urls'
import Dialog from './Dialog'
import { loadAuthClient, signOutHere } from './load-auth-client'

const FAILED = 'We couldn’t sign you out everywhere. Please try again.'

/**
 * Account page: Neon Auth revokes every session of this member, this one included
 * (`revokeSessions`), then this browser's cookies are cleared through Next's /auth/sign-out.
 */
export default function SignOutEverywhere() {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const close = useCallback(() => {
    setOpen(false)
    setError('')
  }, [])

  async function confirm() {
    if (pending) return
    setPending(true)
    setError('')
    let revoked = false
    try {
      const authClient = await loadAuthClient()
      const { error: failure } = await authClient.revokeSessions()
      // 401: this session had already gone, which is what the member asked for.
      revoked = !failure || failure.status === 401
    } catch {
      revoked = false
    }
    if (!revoked) {
      setPending(false)
      setError(FAILED)
      return
    }
    // This session was revoked with the rest; this only clears its cookies, so failing is fine.
    await signOutHere()
    window.location.replace(`${loginUrl}?signedOut=everywhere`)
  }

  return (
    <>
      <button type="button" className="button button--secondary" onClick={() => setOpen(true)}>
        Sign out everywhere
      </button>
      <Dialog open={open} onClose={close} labelledBy="everywhere-title" describedBy="everywhere-desc" initialFocusId="everywhere-cancel">
        <h2 id="everywhere-title">Sign out everywhere?</h2>
        <p id="everywhere-desc">
          This signs you out on every device and browser, including this one. You can sign in again with an emailed link or Google.
        </p>
        <p className="status status--error" role="status" aria-live="polite">
          {error}
        </p>
        <div className="member-form__actions">
          <button type="button" className="button button--primary" onClick={confirm} aria-disabled={pending || undefined}>
            {pending ? 'Signing out…' : 'Sign out everywhere'}
          </button>
          <button type="button" id="everywhere-cancel" className="button button--secondary" onClick={close}>
            Cancel
          </button>
        </div>
      </Dialog>
    </>
  )
}
