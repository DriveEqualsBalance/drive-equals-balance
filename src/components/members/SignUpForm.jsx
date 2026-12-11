'use client'

import { useState } from 'react'
import { ApiError, api, errorMessage, rememberPendingEmail, weakPasswordMessage } from '@/lib/api'
import { loginUrl, privacyUrl, termsUrl, verifyEmailUrl } from '@/lib/site-urls'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import PasswordField, { passwordLength } from './PasswordField'
import TextField from './TextField'
import { useFocusRequest } from './useFocusRequest'
import { rememberPendingNext } from './pending-next'
import TextLink from '@/components/TextLink'

/**
 * /signup/: email, optional name, new password + confirm. POST /api/auth/sign-up always answers
 * 202 (new, existing or unverified email alike), so the next step is always "enter the code we sent".
 * @param {{ minLength: number, maxLength: number, next: string | null }} props
 */
export default function SignUpForm({ minLength, maxLength, next }) {
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const requestFocus = useFocusRequest()

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email') || '').trim()
    const name = String(data.get('name') || '').trim()
    const password = String(data.get('password') || '')
    const confirm = String(data.get('confirm') || '')

    const found = {}
    if (!email) found.email = 'Enter your email address.'
    else if (!form.elements.email.validity.valid) found.email = 'Enter an email address like name@example.com.'
    const length = passwordLength(password)
    if (!password) found.password = 'Choose a password.'
    else if (length < minLength) found.password = `Your password needs at least ${minLength} characters. It has ${length}.`
    else if (length > maxLength) found.password = `Your password can be at most ${maxLength} characters.`
    if (!found.password && confirm !== password) found.confirm = 'The passwords don’t match.'

    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      setStatus({ message: 'Please fix the highlighted fields.', kind: 'error' })
      requestFocus(`signup-${first}`)
      return
    }

    setPending(true)
    setStatus({ message: 'Creating your account…', kind: 'info' })
    try {
      await api('POST', '/api/auth/sign-up', { email, password, ...(name ? { name } : {}) })
      rememberPendingEmail(email)
      rememberPendingNext(next)
      setStatus({ message: 'Check your email for a 6-digit code.', kind: 'success' })
      window.location.assign(verifyEmailUrl)
    } catch (error) {
      setPending(false)
      if (error instanceof ApiError && error.code === 'weak_password') {
        setErrors({ password: weakPasswordMessage(error) })
        setStatus({ message: 'Please choose a different password.', kind: 'error' })
        requestFocus('signup-password', { select: true })
      } else if (error instanceof ApiError && error.code === 'invalid_request') {
        setErrors({ email: 'Check your email address and try again.' })
        setStatus({ message: 'Please fix the highlighted fields.', kind: 'error' })
        requestFocus('signup-email')
      } else {
        setStatus({ message: errorMessage(error), kind: 'error' })
      }
    }
  }

  return (
    <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="signup-status">
      <TextField
        id="signup-email"
        name="email"
        label="Email address"
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        error={errors.email}
      />
      <TextField
        id="signup-name"
        name="name"
        label="Name (optional)"
        hint="How we greet you on the members page."
        type="text"
        autoComplete="name"
        maxLength={80}
      />
      <PasswordField
        id="signup-password"
        name="password"
        label="Password"
        hint="Use a long passphrase: three or four unrelated words work well."
        autoComplete="new-password"
        minLength={minLength}
        maxLength={maxLength}
        error={errors.password}
      />
      <PasswordField
        id="signup-confirm"
        name="confirm"
        label="Confirm password"
        autoComplete="new-password"
        error={errors.confirm}
      />
      <p className="member-form__small">
        By creating an account you agree to the <TextLink href={termsUrl}>terms</TextLink>. Read how we handle your data in our{' '}
        <TextLink href={privacyUrl}>privacy policy</TextLink>.
      </p>
      <FormStatus id="signup-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>
          {pending ? 'Creating account…' : 'Create account'}
        </button>
      </div>
      <p className="member-form__alt">
        Already a member? <TextLink href={loginUrl}>Sign in</TextLink>
      </p>
    </form>
  )
}
