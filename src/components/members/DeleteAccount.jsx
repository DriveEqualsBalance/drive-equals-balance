'use client'

import { useCallback, useEffect, useState } from 'react'
import { loginRedirectUrl } from '@/lib/api'
import { accountUrl, loginUrl } from '@/lib/site-urls'
import Dialog from './Dialog'
import GoogleButton from './GoogleButton'
import { loadAuthClient } from './load-auth-client'
import { useFocusRequest } from './useFocusRequest'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** Signing in again comes back here, with the delete step open. */
const RETURN_PATH = `${accountUrl}?delete=1`

const MESSAGES = {
  retry: 'We couldn’t finish deleting your account. Your progress, Pass Plan and theory test results are already gone; press Try again to finish.',
  // Go couldn't be reached, or the connection dropped after it finished: we can't tell which.
  error: 'We couldn’t confirm your account was deleted. Try again.',
  unavailable: 'Deleting accounts isn’t available right now. Please try again later.',
  network: 'Couldn’t reach the server. Check your connection and try again.',
  failed: 'Something went wrong. Please try again.',
}

/**
 * POST /account/delete/ (src/app/(members)/account/delete/route.js). Resolves with the route's
 * `reason`: `deleted` only when the route says so, else `reauth`, `retry`, `error`,
 * `unavailable`, `signed_out`, `failed`, or `network` when the route couldn't be reached.
 */
async function requestDelete() {
  let response
  try {
    response = await fetch(`${basePath}/account/delete/`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
  } catch {
    return 'network'
  }
  const body = await response.json().catch(() => null)
  if (body?.reason === 'deleted') return response.ok ? 'deleted' : 'failed'
  return typeof body?.reason === 'string' ? body.reason : 'failed'
}

/**
 * Account page: delete the account. Needs a sign-in in the last 10 minutes; otherwise the dialog
 * offers a fresh emailed link or Google, both coming back to `/account/?delete=1`, which opens
 * this dialog again (`initiallyOpen`). If Neon's delete fails after our data is gone, the dialog
 * offers "Try again", which repeats the whole (repeatable) request.
 * @param {{ email: string, initiallyOpen?: boolean }} props
 */
export default function DeleteAccount({ email, initiallyOpen = false }) {
  const [open, setOpen] = useState(initiallyOpen)
  const [step, setStep] = useState('confirm') // 'confirm' | 'retry' | 'reauth'
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [linkSent, setLinkSent] = useState(false)
  const requestFocus = useFocusRequest()

  // Back from signing in again: the dialog is open; drop `?delete=1` so a reload doesn't reopen it.
  useEffect(() => {
    if (!initiallyOpen) return
    const url = new URL(window.location.href)
    if (!url.searchParams.has('delete')) return
    url.searchParams.delete('delete')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }, [initiallyOpen])

  const close = useCallback(() => {
    setOpen(false)
    setStep('confirm')
    setError('')
    setLinkSent(false)
    setPending(false)
  }, [])

  async function confirm() {
    if (pending) return
    setPending(true)
    setError('')
    const outcome = await requestDelete()
    if (outcome === 'deleted') {
      window.location.replace(`${loginUrl}?deleted=1`)
      return
    }
    setPending(false)
    if (outcome === 'reauth') {
      setStep('reauth')
      requestFocus('delete-reauth')
    } else if (outcome === 'signed_out') window.location.replace(loginRedirectUrl(RETURN_PATH))
    else {
      if (outcome === 'retry') setStep('retry')
      setError(MESSAGES[outcome] || MESSAGES.failed)
    }
  }

  async function sendLink() {
    if (pending) return
    setPending(true)
    setError('')
    const absolute = (path) => new URL(path, window.location.origin).href
    let ok = false
    try {
      const authClient = await loadAuthClient()
      const { error: failure } = await authClient.signIn.magicLink({
        email,
        callbackURL: absolute(RETURN_PATH),
        errorCallbackURL: absolute(`${loginUrl}?next=${encodeURIComponent(RETURN_PATH)}`),
      })
      ok = !failure
    } catch {
      ok = false
    }
    setPending(false)
    if (ok) setLinkSent(true)
    else setError('We couldn’t send the email. Try again in a minute.')
  }

  return (
    <>
      <button type="button" className="button button--danger" onClick={() => setOpen(true)}>
        Delete my account
      </button>
      <Dialog
        open={open}
        onClose={close}
        labelledBy="delete-title"
        describedBy="delete-desc"
        initialFocusId={step === 'reauth' ? 'delete-reauth' : 'delete-cancel'}
      >
        <h2 id="delete-title">Delete your account?</h2>
        <p id="delete-desc">
          This permanently deletes your account, your sign-in sessions, your progress, your Pass Plan and your
          theory test results. It can’t be undone.
        </p>
        {step === 'reauth' ? (
          <div className="member-form member-form--dialog">
            <p id="delete-reauth" tabIndex={-1}>
              <strong>For your security, sign in again to delete your account.</strong> We’ll bring you back here.
            </p>
            {linkSent ? (
              <p>
                We’ve sent a sign-in link to <strong>{email}</strong>. Open it to come back and delete your account.
              </p>
            ) : null}
            <p className="status status--error" role="status" aria-live="polite">
              {error}
            </p>
            <div className="member-form__actions">
              {linkSent ? null : (
                <button type="button" className="button button--primary" onClick={sendLink} aria-busy={pending || undefined}>
                  Email me a sign-in link
                </button>
              )}
              <GoogleButton returnPath={RETURN_PATH} errorPath={`${loginUrl}?next=${encodeURIComponent(RETURN_PATH)}`} onError={setError} />
              <button type="button" className="button button--quiet" onClick={close}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="status status--error" role="status" aria-live="polite">
              {error}
            </p>
            <div className="member-form__actions">
              <button type="button" className="button button--danger" onClick={confirm} aria-disabled={pending || undefined}>
                {pending ? 'Deleting…' : step === 'retry' ? 'Try again' : 'Delete my account'}
              </button>
              <button type="button" id="delete-cancel" className="button button--secondary" onClick={close}>
                Cancel
              </button>
            </div>
          </>
        )}
      </Dialog>
    </>
  )
}
