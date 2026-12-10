'use client'

import { useCallback, useState } from 'react'
import { api, errorMessage } from '@/lib/api'
import { loginUrl } from '@/lib/site-urls'
import Dialog from './Dialog'

/** Account page: DELETE /api/account/sessions revokes every session, this one included. */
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
    try {
      await api('DELETE', '/api/account/sessions')
      window.location.replace(`${loginUrl}?signedOut=everywhere`)
    } catch (err) {
      setPending(false)
      // 401: already signed out here, which is what the member asked for.
      if (err.status === 401) window.location.replace(loginUrl)
      else setError(errorMessage(err))
    }
  }

  return (
    <>
      <button type="button" className="btn member-btn--quiet" onClick={() => setOpen(true)}>
        Sign out everywhere
      </button>
      <Dialog open={open} onClose={close} labelledBy="everywhere-title" describedBy="everywhere-desc" initialFocusId="everywhere-cancel">
        <h2 id="everywhere-title">Sign out everywhere?</h2>
        <p id="everywhere-desc">
          This signs you out on every device and browser, including this one. You’ll need your password to sign in again.
        </p>
        <p className="member-status member-status--error" role="status" aria-live="polite">
          {error}
        </p>
        <div className="member-form__actions">
          <button type="button" className="btn btn--primary member-submit" onClick={confirm} aria-disabled={pending || undefined}>
            {pending ? 'Signing out…' : 'Sign out everywhere'}
          </button>
          <button type="button" id="everywhere-cancel" className="btn member-btn--quiet" onClick={close}>
            Cancel
          </button>
        </div>
      </Dialog>
    </>
  )
}
