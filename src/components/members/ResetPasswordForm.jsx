'use client'

import { useEffect, useRef, useState } from 'react'
import { ApiError, api, errorMessage, waitText, weakPasswordMessage } from '@/lib/api'
import { forgotPasswordUrl, membersUrl } from '@/lib/site-urls'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import PasswordField, { passwordLength } from './PasswordField'
import { useFocusRequest } from './useFocusRequest'

/**
 * /reset-password/#token=…: reads the token from the fragment (never sent to a server or in a
 * Referer), removes it from the address bar with history.replaceState, then sets a new password.
 * POST /api/auth/password/reset signs the member in and revokes every other session.
 * @param {{ minLength: number, maxLength: number }} props
 */
export default function ResetPasswordForm({ minLength, maxLength }) {
  const tokenRef = useRef('')
  const [tokenState, setTokenState] = useState('reading') // 'reading' | 'ok' | 'missing' | 'used'
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const requestFocus = useFocusRequest()

  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token') || ''
    // Keep a token read earlier: Strict Mode runs this effect twice in development, after the hash is gone.
    if (token) tokenRef.current = token
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
    setTokenState(tokenRef.current ? 'ok' : 'missing')
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (pending || tokenState !== 'ok') return
    const data = new FormData(event.currentTarget)
    const password = String(data.get('password') || '')
    const confirm = String(data.get('confirm') || '')
    const length = passwordLength(password)
    const found = {}
    if (!password) found.password = 'Choose a new password.'
    else if (length < minLength) found.password = `Your password needs at least ${minLength} characters. It has ${length}.`
    else if (length > maxLength) found.password = `Your password can be at most ${maxLength} characters.`
    if (!found.password && confirm !== password) found.confirm = 'The passwords don’t match.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      setStatus({ message: 'Please fix the highlighted fields.', kind: 'error' })
      requestFocus(`reset-${first}`)
      return
    }

    setPending(true)
    setStatus({ message: 'Saving your new password…', kind: 'info' })
    try {
      await api('POST', '/api/auth/password/reset', { token: tokenRef.current, password })
      setStatus({ message: 'Password changed. You’re signed in, and every other device has been signed out.', kind: 'success' })
      window.location.assign(membersUrl)
    } catch (error) {
      setPending(false)
      const code = error instanceof ApiError ? error.code : ''
      if (code === 'invalid_token') {
        tokenRef.current = ''
        setTokenState('used')
        setStatus(EMPTY_STATUS)
        requestFocus('reset-problem-title')
      } else if (code === 'weak_password') {
        setErrors({ password: weakPasswordMessage(error) })
        setStatus({ message: 'Please choose a different password.', kind: 'error' })
        requestFocus('reset-password', { select: true })
      } else if (code === 'rate_limited') {
        setStatus({ message: `Too many attempts. Please try again ${waitText(error.retryAfter)}.`, kind: 'error' })
      } else {
        setStatus({ message: errorMessage(error), kind: 'error' })
      }
    }
  }

  if (tokenState === 'missing' || tokenState === 'used') {
    return (
      <div className="member-form member-confirm">
        <h2 id="reset-problem-title" tabIndex={-1}>
          {tokenState === 'used' ? 'This link has expired or was already used' : 'This reset link is incomplete'}
        </h2>
        <p>
          {tokenState === 'used'
            ? 'Reset links work once and expire after 30 minutes. Request a new one and use the latest email.'
            : 'Open the link from the email again, or request a new one.'}
        </p>
        <div className="member-form__actions">
          <a className="btn btn--primary member-submit" href={forgotPasswordUrl}>
            Request a new link
          </a>
        </div>
      </div>
    )
  }

  return (
    <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="reset-status" aria-busy={tokenState === 'reading' || undefined}>
      <PasswordField
        id="reset-password"
        name="password"
        label="New password"
        hint="Use a long passphrase: three or four unrelated words work well."
        autoComplete="new-password"
        minLength={minLength}
        maxLength={maxLength}
        error={errors.password}
      />
      <PasswordField id="reset-confirm" name="confirm" label="Confirm new password" autoComplete="new-password" error={errors.confirm} />
      <FormStatus id="reset-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="btn btn--primary member-submit" aria-disabled={pending || tokenState !== 'ok' || undefined}>
          {pending ? 'Saving…' : 'Set new password'}
        </button>
      </div>
    </form>
  )
}
