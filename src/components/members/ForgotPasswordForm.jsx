'use client'

import { useState } from 'react'
import { ApiError, api, errorMessage, waitText } from '@/lib/api'
import { loginUrl } from '@/lib/site-urls'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import TextField from './TextField'
import { useFocusRequest } from './useFocusRequest'
import TextLink from '@/components/TextLink'

/**
 * /forgot-password/: POST /api/auth/password/forgot always answers 202, so the confirmation
 * never says whether the email has an account. The link arrives by email (dev: the API console).
 * @param {{ devHint: boolean }} props
 */
export default function ForgotPasswordForm({ devHint }) {
  const [error, setError] = useState('')
  const [status, setStatus] = useState(EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const requestFocus = useFocusRequest()

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const email = String(new FormData(form).get('email') || '').trim()
    if (!email || !form.elements.email.validity.valid) {
      setError(email ? 'Enter an email address like name@example.com.' : 'Enter your email address.')
      setStatus({ message: 'Please fix the highlighted field.', kind: 'error' })
      requestFocus('forgot-email')
      return
    }
    setError('')
    setPending(true)
    setStatus({ message: 'Sending…', kind: 'info' })
    try {
      await api('POST', '/api/auth/password/forgot', { email })
      setSentTo(email)
      setStatus(EMPTY_STATUS)
      requestFocus('forgot-sent-title')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'rate_limited') {
        setStatus({ message: `Too many reset requests. Please try again ${waitText(err.retryAfter)}.`, kind: 'error' })
      } else if (err instanceof ApiError && err.code === 'invalid_request') {
        setError('Check your email address and try again.')
        setStatus({ message: 'Please fix the highlighted field.', kind: 'error' })
        requestFocus('forgot-email')
      } else {
        setStatus({ message: errorMessage(err), kind: 'error' })
      }
    } finally {
      setPending(false)
    }
  }

  if (sentTo) {
    return (
      <div className="member-form member-confirm">
        <h2 id="forgot-sent-title" tabIndex={-1}>
          Check your email
        </h2>
        <p>
          If there’s an account for <strong>{sentTo}</strong>, we’ve sent a link to reset the password. It works once and
          expires in 30 minutes.
        </p>
        {devHint ? <p className="member-form__small">Local development: the link is printed in the API console ([dev-mail]).</p> : null}
        <p className="member-form__small">Nothing there? Check your spam folder, or try again in a few minutes.</p>
        <div className="member-form__actions">
          <a className="button button--primary" href={loginUrl}>
            Back to sign in
          </a>
          <button type="button" className="button button--secondary" onClick={() => { setSentTo(''); requestFocus('forgot-email') }}>
            Use a different email
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="forgot-status">
      <TextField
        id="forgot-email"
        name="email"
        label="Email address"
        type="email"
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        error={error}
      />
      <FormStatus id="forgot-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>
          {pending ? 'Sending…' : 'Email me a reset link'}
        </button>
      </div>
      <p className="member-form__alt">
        Remembered it? <TextLink href={loginUrl}>Sign in</TextLink>
      </p>
    </form>
  )
}
