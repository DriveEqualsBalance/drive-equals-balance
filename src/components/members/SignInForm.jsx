'use client'

import { useState } from 'react'
import { ApiError, api, errorMessage, rememberPendingEmail, safeNext, waitText } from '@/lib/api'
import { forgotPasswordUrl, membersUrl, signupUrl, verifyEmailUrl } from '@/lib/site-urls'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import PasswordField from './PasswordField'
import TextField from './TextField'
import { rememberPendingNext } from './pending-next'
import { useFocusRequest } from './useFocusRequest'
import TextLink from '@/components/TextLink'

/**
 * /login/: email (`username`) + password (`current-password`). One message for a wrong email or a
 * wrong password; 403 email_not_verified goes to /verify-email/ with the email in sessionStorage.
 * @param {{ next: string | null, notice: string | null }} props
 */
export default function SignInForm({ next, notice }) {
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(notice ? { message: notice, kind: 'info' } : EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const requestFocus = useFocusRequest()

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email') || '').trim()
    const password = String(data.get('password') || '')

    const found = {}
    if (!email) found.email = 'Enter your email address.'
    else if (!form.elements.email.validity.valid) found.email = 'Enter an email address like name@example.com.'
    if (!password) found.password = 'Enter your password.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      setStatus({ message: 'Please fix the highlighted fields.', kind: 'error' })
      requestFocus(`login-${first}`)
      return
    }

    setPending(true)
    setStatus({ message: 'Signing in…', kind: 'info' })
    try {
      await api('POST', '/api/auth/sign-in', { email, password })
      setStatus({ message: 'Signed in. Taking you there…', kind: 'success' })
      // A full page load, so the nav and every layout pick up the new session.
      window.location.assign(safeNext(next) || membersUrl)
    } catch (error) {
      setPending(false)
      const code = error instanceof ApiError ? error.code : ''
      if (code === 'invalid_credentials') {
        form.elements.password.value = ''
        form.elements.password.dispatchEvent(new Event('input', { bubbles: true }))
        setErrors({ password: 'Email or password is incorrect.' })
        setStatus({ message: 'Email or password is incorrect.', kind: 'error' })
        requestFocus('login-password')
      } else if (code === 'email_not_verified') {
        rememberPendingEmail(email)
        rememberPendingNext(next)
        setStatus({ message: 'Please verify your email first. We’ve sent you a new code.', kind: 'info' })
        window.location.assign(verifyEmailUrl)
      } else if (code === 'rate_limited') {
        setStatus({
          message: `Too many sign-in attempts. Please wait and try again ${waitText(error.retryAfter)}, or reset your password.`,
          kind: 'error',
        })
      } else {
        setStatus({ message: errorMessage(error), kind: 'error' })
      }
    }
  }

  return (
    <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="login-status">
      <TextField
        id="login-email"
        name="email"
        label="Email address"
        type="email"
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        error={errors.email}
      />
      <PasswordField id="login-password" name="password" label="Password" autoComplete="current-password" error={errors.password} />
      <p className="member-form__link-row">
        <TextLink href={forgotPasswordUrl}>Forgot your password?</TextLink>
      </p>
      <FormStatus id="login-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
      <p className="member-form__alt">
        New here? <TextLink href={signupUrl}>Create a free account</TextLink>
      </p>
    </form>
  )
}
