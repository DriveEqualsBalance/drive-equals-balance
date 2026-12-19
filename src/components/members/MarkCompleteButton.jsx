'use client'

import { useState } from 'react'
import { ApiError, api, errorMessage, loginRedirectUrl } from '@/lib/api'
import { loadBrowserToken } from './load-auth-client'

/**
 * PUT /api/progress/{slug} { completed }, with the session's Neon JWT as the Bearer (Go trusts nothing else).
 * The label says the current state; a polite status announces each change.
 * @param {{ slug: string, completed: boolean }} props
 */
export default function MarkCompleteButton({ slug, completed: initial }) {
  const [completed, setCompleted] = useState(Boolean(initial))
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState({ message: '', kind: 'info' })

  async function toggle() {
    if (pending) return
    const next = !completed
    setPending(true)
    setStatus({ message: 'Saving…', kind: 'info' })
    try {
      const token = await loadBrowserToken()
      if (!token) throw new ApiError(401, { error: 'unauthenticated' })
      const data = await api('PUT', `/api/progress/${encodeURIComponent(slug)}`, { completed: next }, { token })
      const saved = typeof data?.completed === 'boolean' ? data.completed : next
      setCompleted(saved)
      setStatus({ message: saved ? 'Marked as complete.' : 'Marked as not complete.', kind: 'success' })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        window.location.assign(loginRedirectUrl())
        return
      }
      setStatus({ message: errorMessage(error), kind: 'error' })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="progress-toggle">
      <button
        type="button"
        className={`button ${completed ? 'button--done' : 'button--primary'}`}
        aria-disabled={pending || undefined}
        onClick={toggle}
      >
        {completed ? (
          <span className="progress-toggle__tick" aria-hidden="true">
            ✓
          </span>
        ) : null}
        {completed ? 'Completed' : 'Mark as complete'}
      </button>
      <p className={`status status--${status.message ? status.kind : 'info'}`} role="status" aria-live="polite">
        {status.message}
      </p>
    </div>
  )
}
