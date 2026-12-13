'use client'

import { useEffect, useRef, useState } from 'react'
import { ApiError, api, errorMessage, forgetPendingEmail, readPendingEmail, waitText } from '@/lib/api'
import { membersUrl, signupUrl } from '@/lib/site-urls'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import TextField from './TextField'
import { takePendingNext } from './pending-next'
import { useFocusRequest } from './useFocusRequest'
import TextLink from '@/components/TextLink'

const RESEND_COOLDOWN = 30

/**
 * /verify-email/: email (prefilled from sessionStorage, never from the URL) + the 6-digit code,
 * and "Send a new code". POST /api/auth/verify-email signs the member in.
 * @param {{ devHint: boolean }} props shows where codes go in local development
 */
export default function VerifyEmailForm({ devHint }) {
  const [email, setEmail] = useState('')
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const requestFocus = useFocusRequest()
  const codeRef = useRef(null)

  // sessionStorage exists only in the browser: the server renders an empty email field.
  useEffect(() => {
    const saved = readPendingEmail()
    if (saved) {
      setEmail(saved)
      requestFocus('verify-code')
    }
  }, [requestFocus])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  function checkEmail() {
    const field = document.getElementById('verify-email')
    if (!email.trim()) return 'Enter the email address you signed up with.'
    if (!field.validity.valid) return 'Enter an email address like name@example.com.'
    return ''
  }

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const code = String(new FormData(event.currentTarget).get('code') || '').replace(/\s+/g, '')
    const found = {}
    const emailError = checkEmail()
    if (emailError) found.email = emailError
    if (!/^\d{6}$/.test(code)) found.code = 'Enter the 6-digit code from the email.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      setStatus({ message: 'Please fix the highlighted fields.', kind: 'error' })
      requestFocus(`verify-${first}`)
      return
    }

    setPending(true)
    setStatus({ message: 'Checking your code…', kind: 'info' })
    try {
      await api('POST', '/api/auth/verify-email', { email: email.trim(), code })
      forgetPendingEmail()
      setStatus({ message: 'Email verified. Taking you to the members area…', kind: 'success' })
      // A brand-new member: /members/ greets them with "Welcome" rather than "Welcome back".
      window.location.assign(takePendingNext() || `${membersUrl}?welcome=1`)
    } catch (error) {
      setPending(false)
      if (error instanceof ApiError && error.code === 'invalid_token') {
        setErrors({ code: 'That code isn’t right or has expired. Check the latest email, or send a new code.' })
        setStatus({ message: 'The code wasn’t accepted.', kind: 'error' })
        requestFocus('verify-code', { select: true })
      } else if (error instanceof ApiError && error.code === 'signup_closed') {
        setStatus({
          message: 'Sign-up is by invitation at the moment, and this email isn’t on the list. Your account wasn’t created.',
          kind: 'error',
        })
      } else if (error instanceof ApiError && error.code === 'invalid_request') {
        setErrors({ email: 'Check the email address and the code.' })
        setStatus({ message: 'Please fix the highlighted fields.', kind: 'error' })
        requestFocus('verify-email')
      } else {
        setStatus({ message: errorMessage(error), kind: 'error' })
      }
    }
  }

  async function resend() {
    if (cooldown > 0 || pending) return
    const emailError = checkEmail()
    if (emailError) {
      setErrors({ email: emailError })
      setStatus({ message: 'Enter your email address first.', kind: 'error' })
      requestFocus('verify-email')
      return
    }
    setErrors({})
    try {
      await api('POST', '/api/auth/verify-email/resend', { email: email.trim() })
      setCooldown(RESEND_COOLDOWN)
      setStatus({
        message: `If ${email.trim()} has an account waiting for verification, a new code is on its way. Earlier codes no longer work.`,
        kind: 'success',
      })
      if (codeRef.current) codeRef.current.value = ''
      requestFocus('verify-code')
    } catch (error) {
      if (error instanceof ApiError && error.code === 'rate_limited') {
        setCooldown(Math.min(error.retryAfter || RESEND_COOLDOWN, 3600))
        setStatus({ message: `Too many codes requested. You can ask again ${waitText(error.retryAfter)}.`, kind: 'error' })
      } else {
        setStatus({ message: errorMessage(error), kind: 'error' })
      }
    }
  }

  return (
    <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="verify-status">
      <TextField
        id="verify-email"
        name="email"
        label="Email address"
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={errors.email}
      />
      <TextField
        id="verify-code"
        name="code"
        label="6-digit code"
        hint={devHint ? 'Local development: the code is printed in the API console ([dev-mail]).' : 'It expires 10 minutes after we send it.'}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        required
        className="field--code"
        error={errors.code}
        ref={codeRef}
      />
      <FormStatus id="verify-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>
          {pending ? 'Verifying…' : 'Verify email'}
        </button>
        <button
          type="button"
          className="button button--secondary"
          onClick={resend}
          aria-disabled={cooldown > 0 || undefined}
          aria-describedby={cooldown > 0 ? 'verify-cooldown' : undefined}
        >
          Send a new code
        </button>
      </div>
      {cooldown > 0 ? (
        <p className="member-form__small" id="verify-cooldown">
          You can request another code in {cooldown}s.
        </p>
      ) : null}
      <p className="member-form__alt">
        Wrong email or no account yet? <TextLink href={signupUrl}>Start again</TextLink>
      </p>
    </form>
  )
}
