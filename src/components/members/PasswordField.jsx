'use client'

import { useEffect, useRef, useState } from 'react'

/** Length as the server counts it: Unicode code points after NFC (members-api.md, NIST SP 800-63B-4). */
export const passwordLength = (value) => [...String(value || '').normalize('NFC')].length

/**
 * Password input with a Show/Hide toggle and an optional live length counter.
 * Paste is allowed, there's no composition advice, and the value stays in the DOM (not React state):
 * only its length is tracked. The field turns back into `type="password"` when the form is submitted.
 * @param {object} props
 * @param {string} props.id
 * @param {string} props.label
 * @param {'new-password' | 'current-password'} props.autoComplete
 * @param {number} [props.minLength] shows the counter when set
 * @param {number} [props.maxLength]
 * @param {string} [props.hint]
 * @param {string} [props.error]
 */
export default function PasswordField({ id, label, autoComplete, minLength, maxLength = 128, hint, error, name, ...rest }) {
  const [shown, setShown] = useState(false)
  const [length, setLength] = useState(0)
  const inputRef = useRef(null)
  const fillRef = useRef(null)
  const showCounter = Boolean(minLength)

  // Hide the password again on submit, so it isn't left on screen or kept as plain form history.
  useEffect(() => {
    const form = inputRef.current?.form
    if (!form) return
    const hide = () => setShown(false)
    const cleared = () => setLength(0)
    form.addEventListener('submit', hide)
    form.addEventListener('reset', cleared)
    return () => {
      form.removeEventListener('submit', hide)
      form.removeEventListener('reset', cleared)
    }
  }, [])

  // Through the CSSOM, not a style attribute, so the strict CSP (style-src 'self') allows it.
  useEffect(() => {
    if (fillRef.current) fillRef.current.style.width = `${Math.min(100, (length / (minLength || 1)) * 100)}%`
  }, [length, minLength])

  const counterId = `${id}-count`
  const describedBy =
    [hint && `${id}-hint`, showCounter && counterId, error && `${id}-error`].filter(Boolean).join(' ') || undefined

  const enough = length >= minLength
  const tooLong = length > maxLength
  let counterText = ''
  if (showCounter) {
    if (length === 0) counterText = `At least ${minLength} characters.`
    else if (tooLong) counterText = `${length} characters: that’s over the ${maxLength}-character limit.`
    else if (enough) counterText = `${length} characters: long enough.`
    else counterText = `${length} of ${minLength} characters.`
  }

  return (
    <div className="member-field member-field--password">
      <label className="member-field__label" htmlFor={id}>
        {label}
      </label>
      {hint ? (
        <p className="member-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      <div className="password-input">
        <input
          ref={inputRef}
          id={id}
          name={name || id}
          className="member-field__input password-input__input"
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          onInput={(event) => setLength(passwordLength(event.currentTarget.value))}
          {...rest}
        />
        <button
          type="button"
          className="password-input__toggle"
          aria-controls={id}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? 'Hide' : 'Show'}
          <span className="visually-hidden"> password</span>
        </button>
      </div>
      {showCounter ? (
        <p
          id={counterId}
          className={`password-count${enough && !tooLong ? ' password-count--ok' : ''}${tooLong ? ' password-count--over' : ''}`}
        >
          <span className="password-count__bar" aria-hidden="true">
            <span ref={fillRef} className="password-count__fill" />
          </span>
          <span>{counterText}</span>
        </p>
      ) : null}
      {showCounter ? (
        // Announce only the moment the minimum is reached, not every keystroke.
        <span className="visually-hidden" aria-live="polite">
          {enough && !tooLong ? 'Password is long enough.' : ''}
        </span>
      ) : null}
      {error ? (
        <p className="member-field__error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
