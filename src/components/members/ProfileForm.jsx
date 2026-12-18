'use client'

import { useState } from 'react'
import { loginRedirectUrl } from '@/lib/api'
import { firstNameProblem, MAX_NAME, SAVE_FAILED } from './first-name'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import { loadAuthClient } from './load-auth-client'
import TextField from './TextField'
import { useFocusRequest } from './useFocusRequest'

/**
 * Account page: first name, saved to Neon Auth (`updateUser({ name })` through Next's /auth/
 * handler); Go reads it from `neon_auth.user`. Required: it can be changed, not cleared, since a
 * member with no name is sent through the welcome step (/welcome/) again.
 * @param {{ name: string | null }} props
 */
export default function ProfileForm({ name }) {
  const [saved, setSaved] = useState(name || '')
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
      requestFocus('profile-name')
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
        return
      }
      setSaved(value)
      setStatus({ message: 'Name saved.', kind: 'success' })
    } catch {
      setStatus({ message: SAVE_FAILED, kind: 'error' })
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="member-form member-form--inline" method="post" noValidate onSubmit={submit} aria-describedby="profile-status">
      <TextField
        id="profile-name"
        name="name"
        label="First name"
        type="text"
        autoComplete="given-name"
        required
        maxLength={MAX_NAME}
        defaultValue={saved}
        key={saved}
        error={error}
      />
      <FormStatus id="profile-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>
          {pending ? 'Saving…' : 'Save name'}
        </button>
      </div>
    </form>
  )
}
