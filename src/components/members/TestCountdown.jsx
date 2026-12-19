'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useId, useState } from 'react'
import { updateSavedPlan } from '@/lib/pass-plan-account'

const DAY = 24 * 60 * 60 * 1000

/** Whole days from today (local time) to a `YYYY-MM-DD` date; negative once it's passed. */
function daysUntil(date) {
  const [y, m, d] = date.split('-').map(Number)
  const today = new Date()
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((Date.UTC(y, m - 1, d) - start) / DAY)
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "About 2 things a day", "About 3 things a week"… to finish `left` items in `days`. */
function pace(left, days) {
  if (!left) return 'You’ve done everything in your plan. Keep practising what you find hard.'
  if (days <= 0) return null
  const perDay = left / days
  if (perDay >= 1) return `About ${plural(Math.ceil(perDay), 'thing')} a day finishes your plan in time.`
  const perWeek = Math.ceil(left / Math.max(1, days / 7))
  return `About ${plural(perWeek, 'thing')} a week finishes your plan in time.`
}

/**
 * The rider's test date (saved in their Pass Plan): a countdown and a pace to finish the plan,
 * or a date field to add one.
 * @param {{ testDate: string, left: number }} props `left`: videos and guidance not yet ticked
 */
export default function TestCountdown({ testDate, left }) {
  const router = useRouter()
  const fieldId = useId()
  const [editing, setEditing] = useState(!testDate)
  const [value, setValue] = useState(testDate)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [days, setDays] = useState(null) // worked out in the browser: today is the rider's today

  useEffect(() => {
    setDays(testDate ? daysUntil(testDate) : null)
  }, [testDate])

  async function save(event) {
    event.preventDefault()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setError('Choose your test date.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await updateSavedPlan((state) => ({ ...state, testDate: value }))
      setEditing(false)
      router.refresh()
    } catch {
      setError('Couldn’t save your test date just now. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <form className="countdown countdown--form" onSubmit={save} noValidate>
        <h3>When’s your test?</h3>
        <p className="countdown__hint">We’ll count down the days and tell you how much to do each week.</p>
        <label className="field__label" htmlFor={fieldId}>
          Test date
        </label>
        <div className="countdown__row">
          <input
            id={fieldId}
            className="input countdown__input"
            type="date"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-describedby={error ? `${fieldId}-error` : undefined}
          />
          <button className="button button--primary" type="submit" aria-disabled={saving || undefined}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
        <p id={`${fieldId}-error`} className="status status--error" role="status">
          {error}
        </p>
      </form>
    )
  }

  const message =
    days === null
      ? ''
      : days > 1
        ? `${days} days to go`
        : days === 1
          ? 'Your test is tomorrow'
          : days === 0
            ? 'Your test is today. Good luck!'
            : 'Your test date has passed'
  return (
    <div className="countdown">
      <h3>Your test</h3>
      <p className="countdown__days">{message}</p>
      {days !== null && days >= 0 ? <p className="countdown__pace">{pace(left, days)}</p> : null}
      {days !== null && days < 0 ? (
        <p className="countdown__pace">How did it go? Rebuild your plan from your report, or set your next date.</p>
      ) : null}
      <button className="link countdown__change" type="button" onClick={() => setEditing(true)}>
        Change test date
      </button>
    </div>
  )
}
