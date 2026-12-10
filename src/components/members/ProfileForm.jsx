'use client'

import { useState } from 'react'
import { ApiError, api, errorMessage, loginRedirectUrl } from '@/lib/api'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import TextField from './TextField'
import { useFocusRequest } from './useFocusRequest'

const MAX_NAME = 80

/**
 * Account page: display name (PATCH /api/account). An empty field clears it (`name: null`).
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
    if ([...value].length > MAX_NAME) {
      setError(`Use ${MAX_NAME} characters or fewer.`)
      setStatus({ message: 'Please fix the highlighted field.', kind: 'error' })
      requestFocus('profile-name')
      return
    }
    setError('')
    setPending(true)
    setStatus({ message: 'Saving…', kind: 'info' })
    try {
      const data = await api('PATCH', '/api/account', { name: value || null })
      const next = data?.user?.name || ''
      setSaved(next)
      setStatus({ message: next ? 'Name saved.' : 'Name removed.', kind: 'success' })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.assign(loginRedirectUrl())
        return
      }
      if (err instanceof ApiError && err.code === 'invalid_request') {
        setError('That name can’t be used. Try a shorter one.')
        requestFocus('profile-name')
      }
      setStatus({ message: errorMessage(err), kind: 'error' })
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="member-form member-form--inline" method="post" noValidate onSubmit={submit} aria-describedby="profile-status">
      <TextField
        id="profile-name"
        name="name"
        label="Display name"
        hint="Optional. Leave it empty to remove it."
        type="text"
        autoComplete="name"
        maxLength={MAX_NAME}
        defaultValue={saved}
        key={saved}
        error={error}
      />
      <FormStatus id="profile-status" status={status} />
      <div className="member-form__actions">
        <button type="submit" className="btn btn--primary member-submit" aria-disabled={pending || undefined}>
          {pending ? 'Saving…' : 'Save name'}
        </button>
      </div>
    </form>
  )
}
