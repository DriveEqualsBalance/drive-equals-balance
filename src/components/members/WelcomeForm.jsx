'use client'

import { useState } from 'react'
import { loginRedirectUrl } from '@/lib/api'
import { firstNameProblem, MAX_NAME, SAVE_FAILED } from './first-name'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import { loadAuthClient } from './load-auth-client'
import TextField from './TextField'
import { useFocusRequest } from './useFocusRequest'

/**
 * The welcome step's one field: the member's first name, saved to Neon Auth (`updateUser({ name })`
 * through Next's /auth/ handler, as the account page does), then a full page load of `next`, so
 * the page renders with the name Go now reads from `neon_auth.user`.
 * @param {{ next: string }} props
 */
export default function WelcomeForm({ next }) {
  const [error, setError] = useState('')
  const [status, setStatus] = useState(EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const requestFocus = useFocusRequest()

  async function submit(event) {
    event.preventDefault()
    if (pending) return
    const value = String(new FormData(event.currentTarget).get('name') || '').trim()
    const problem = firstNameProblem(value)
    if (problem) {
      setError(problem)
      setStatus({ message: 'Please fix the highlighted field.', kind: 'error' })
      requestFocus('welcome-name')
      return
    }
    setError('')
    setPending(true)
    setStatus({ message: 'Saving…', kind: 'info' })
    try {
      const authClient = await loadAuthClient()
      const { error: failure } = await authClient.updateUser({ name: value })
      if (failure?.status === 401) {
        window.location.assign(loginRedirectUrl())
        return
      }
      if (failure) {
        setStatus({ message: SAVE_FAILED, kind: 'error' })
        setPending(false)
        return
      }
      window.location.assign(next)
    } catch {
      setStatus({ message: SAVE_FAILED, kind: 'error' })
      setPending(false)
    }
  }

  return (
    <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="welcome-status">
      <TextField
        id="welcome-name"
        name="name"
        label="First name"
        type="text"
        autoComplete="given-name"
        maxLength={MAX_NAME}
        required
        error={error}
      />
      <FormStatus id="welcome-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>
          {pending ? 'Saving…' : 'Continue'}
        </button>
      </div>
    </form>
  )
}
