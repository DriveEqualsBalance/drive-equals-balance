'use client'

import { useCallback, useState } from 'react'
import { ApiError, api, errorMessage, waitText } from '@/lib/api'
import { homeUrl, loginUrl } from '@/lib/site-urls'
import Dialog from './Dialog'
import PasswordField from './PasswordField'
import { useFocusRequest } from './useFocusRequest'

/**
 * Account page: delete the account with password step-up (members-api.md "Step-up").
 * 1. Confirm → DELETE /api/account.
 * 2. 403 reauth_required → ask for the password → POST /api/account/reauth → retry DELETE once.
 * @param {{ email: string }} props
 */
export default function DeleteAccount({ email }) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState('confirm') // 'confirm' | 'password'
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const requestFocus = useFocusRequest()

  const close = useCallback(() => {
    setOpen(false)
    setStep('confirm')
    setError('')
    setFieldError('')
    setPending(false)
  }, [])

  async function deleteAccount() {
    await api('DELETE', '/api/account')
    window.location.replace(homeUrl)
  }

  async function confirm() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await deleteAccount()
    } catch (err) {
      setPending(false)
      if (err instanceof ApiError && err.code === 'reauth_required') {
        setStep('password')
        requestFocus('delete-password')
      } else if (err instanceof ApiError && err.status === 401) {
        window.location.replace(loginUrl)
      } else {
        setError(errorMessage(err))
      }
    }
  }

  async function reauthAndDelete(event) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const password = String(new FormData(form).get('password') || '')
    if (!password) {
      setFieldError('Enter your password.')
      requestFocus('delete-password')
      return
    }
    setPending(true)
    setFieldError('')
    setError('')
    try {
      await api('POST', '/api/account/reauth', { password })
    } catch (err) {
      setPending(false)
      if (err instanceof ApiError && err.code === 'invalid_credentials') {
        form.elements.password.value = ''
        setFieldError('That password isn’t right.')
        requestFocus('delete-password')
      } else if (err instanceof ApiError && err.code === 'rate_limited') {
        setError(`Too many attempts. Please try again ${waitText(err.retryAfter)}.`)
      } else {
        setError(errorMessage(err))
      }
      return
    }
    try {
      await deleteAccount()
    } catch (err) {
      setPending(false)
      setError(errorMessage(err))
    }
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
        initialFocusId={step === 'confirm' ? 'delete-cancel' : 'delete-password'}
      >
        <h2 id="delete-title">Delete your account?</h2>
        <p id="delete-desc">
          This permanently deletes your account, your sign-in sessions and your progress. It can’t be undone.
        </p>
        {step === 'confirm' ? (
          <>
            <p className="member-status member-status--error" role="status" aria-live="polite">
              {error}
            </p>
            <div className="member-form__actions">
              <button type="button" className="button button--danger" onClick={confirm} aria-disabled={pending || undefined}>
                {pending ? 'Deleting…' : 'Delete my account'}
              </button>
              <button type="button" id="delete-cancel" className="button button--secondary" onClick={close}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <form method="post" noValidate onSubmit={reauthAndDelete} className="member-form member-form--dialog">
            <p>For your security, enter your password to confirm.</p>
            <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
            <PasswordField id="delete-password" name="password" label="Password" autoComplete="current-password" error={fieldError} />
            <p className="member-status member-status--error" role="status" aria-live="polite">
              {error}
            </p>
            <div className="member-form__actions">
              <button type="submit" className="button button--danger" aria-disabled={pending || undefined}>
                {pending ? 'Deleting…' : 'Confirm and delete'}
              </button>
              <button type="button" className="button button--secondary" onClick={close}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  )
}
