'use client'

import { useState } from 'react'
import { ApiError, api, errorMessage, loginRedirectUrl, waitText, weakPasswordMessage } from '@/lib/api'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import PasswordField, { passwordLength } from './PasswordField'
import { useFocusRequest } from './useFocusRequest'

/**
 * Account page: POST /api/account/password { currentPassword, newPassword }. On 204 Go signs out
 * every other device and rotates this session. A hidden `username` field lets password managers
 * update the right saved login.
 * @param {{ email: string, minLength: number, maxLength: number }} props
 */
export default function ChangePasswordForm({ email, minLength, maxLength }) {
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState(EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const requestFocus = useFocusRequest()

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const data = new FormData(form)
    const currentPassword = String(data.get('current') || '')
    const newPassword = String(data.get('password') || '')
    const confirm = String(data.get('confirm') || '')
    const length = passwordLength(newPassword)
    const found = {}
    if (!currentPassword) found.current = 'Enter your current password.'
    if (!newPassword) found.password = 'Choose a new password.'
    else if (length < minLength) found.password = `Your password needs at least ${minLength} characters. It has ${length}.`
    else if (length > maxLength) found.password = `Your password can be at most ${maxLength} characters.`
    if (!found.password && confirm !== newPassword) found.confirm = 'The new passwords don’t match.'
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      setStatus({ message: 'Please fix the highlighted fields.', kind: 'error' })
      requestFocus(`change-${first}`)
      return
    }

    setPending(true)
    setStatus({ message: 'Changing your password…', kind: 'info' })
    try {
      await api('POST', '/api/account/password', { currentPassword, newPassword })
      form.reset()
      setStatus({ message: 'Password changed. Every other device has been signed out.', kind: 'success' })
      requestFocus('password-heading')
    } catch (error) {
      const code = error instanceof ApiError ? error.code : ''
      if (code === 'invalid_credentials') {
        form.elements.current.value = ''
        setErrors({ current: 'That isn’t your current password.' })
        setStatus({ message: 'Your current password wasn’t accepted.', kind: 'error' })
        requestFocus('change-current')
      } else if (code === 'weak_password') {
        setErrors({ password: weakPasswordMessage(error) })
        setStatus({ message: 'Please choose a different new password.', kind: 'error' })
        requestFocus('change-password', { select: true })
      } else if (code === 'rate_limited') {
        setStatus({ message: `Too many attempts. Please try again ${waitText(error.retryAfter)}.`, kind: 'error' })
      } else if (error instanceof ApiError && error.status === 401) {
        window.location.assign(loginRedirectUrl())
      } else {
        setStatus({ message: errorMessage(error), kind: 'error' })
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="change-status">
      {/* For password managers: which saved login this new password belongs to. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordField id="change-current" name="current" label="Current password" autoComplete="current-password" error={errors.current} />
      <PasswordField
        id="change-password"
        name="password"
        label="New password"
        hint="Use a long passphrase: three or four unrelated words work well."
        autoComplete="new-password"
        minLength={minLength}
        maxLength={maxLength}
        error={errors.password}
      />
      <PasswordField id="change-confirm" name="confirm" label="Confirm new password" autoComplete="new-password" error={errors.confirm} />
      <FormStatus id="change-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="btn btn--primary member-submit" aria-disabled={pending || undefined}>
          {pending ? 'Changing…' : 'Change password'}
        </button>
      </div>
    </form>
  )
}
