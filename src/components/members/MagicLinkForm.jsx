'use client'

import { useEffect, useRef, useState } from 'react'
import { loadAuthClient } from './load-auth-client'
import { RESEND_WAIT_SECONDS, SIGN_IN_LINK_MINUTES } from '@/lib/site-constants'
import FormStatus, { EMPTY_STATUS } from './FormStatus'
import GoogleButton from './GoogleButton'
import TextField from './TextField'
import { useFocusRequest } from './useFocusRequest'

const SEND_FAILED = 'We couldn’t send the email. Try again in a minute.'

/**
 * /login/: "Email me a sign-in link" (Neon Auth magic link), then "Check your email" with
 * "Send another link" (held back for a minute) and "Use a different email"; Google below.
 * The answer is the same whether or not the address has an account.
 * @param {object} props
 * @param {string} props.returnPath where the link signs the member in to (already checked by the page)
 * @param {string} props.errorPath where Neon sends a used or expired link (`?error=` added)
 * @param {{ message: string, kind: 'info' | 'error' } | null} props.notice shown in the status region on load
 */
export default function MagicLinkForm({ returnPath, errorPath, notice }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState(notice || EMPTY_STATUS)
  const [pending, setPending] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const timer = useRef(null)
  const requestFocus = useFocusRequest()

  useEffect(() => () => clearTimeout(timer.current), [])

  /** Asks Neon to email a link. Resolves true once it has accepted the request. */
  async function requestLink(address) {
    const absolute = (path) => new URL(path, window.location.origin).href
    try {
      const authClient = await loadAuthClient()
      const { error: failure } = await authClient.signIn.magicLink({
        email: address,
        callbackURL: absolute(returnPath),
        errorCallbackURL: absolute(errorPath),
      })
      return !failure
    } catch {
      return false
    }
  }

  async function send(address) {
    setPending(true)
    setStatus({ message: 'Sending…', kind: 'info' })
    const ok = await requestLink(address)
    setPending(false)
    if (!ok) {
      setStatus({ message: SEND_FAILED, kind: 'error' })
      return
    }
    setEmail(address)
    setSent(true)
    setStatus(EMPTY_STATUS)
    setWaiting(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setWaiting(false), RESEND_WAIT_SECONDS * 1000)
    requestFocus('check-email-title')
  }

  function submit(event) {
    event.preventDefault()
    if (pending) return
    const field = event.currentTarget.elements.email
    const address = field.value.trim()
    let problem = ''
    if (!address) problem = 'Enter your email address.'
    else if (!field.validity.valid) problem = 'Enter an email address like name@example.com.'
    setError(problem)
    if (problem) {
      setStatus({ message: problem, kind: 'error' })
      requestFocus('login-email')
      return
    }
    send(address)
  }

  function differentEmail() {
    setSent(false)
    setStatus(EMPTY_STATUS)
    requestFocus('login-email', { select: true })
  }

  return (
    <div className="member-form">
      {sent ? (
        <div className="member-form member-confirm">
          <h2 id="check-email-title" tabIndex={-1}>
            Check your email
          </h2>
          <p>
            We’ve sent a sign-in link to <strong>{email}</strong>. It expires in {SIGN_IN_LINK_MINUTES} minutes.
          </p>
          <div className="member-form__actions">
            <button
              type="button"
              className="button button--primary"
              disabled={waiting}
              aria-busy={pending || undefined}
              onClick={() => !pending && send(email)}
            >
              Send another link
            </button>
            <button type="button" className="button button--quiet" onClick={differentEmail}>
              Use a different email
            </button>
          </div>
        </div>
      ) : (
        <form className="member-form" method="post" noValidate onSubmit={submit} aria-describedby="login-status">
          <TextField
            id="login-email"
            name="email"
            label="Email address"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={email}
            error={error}
          />
          <div className="member-form__actions">
            <button type="submit" className="button button--primary" aria-disabled={pending || undefined}>
              Email me a sign-in link
            </button>
          </div>
        </form>
      )}
      <FormStatus id="login-status" status={status} />
      {sent ? null : (
        <>
          <p className="member-form__divider">or</p>
          <div className="member-form__actions">
            <GoogleButton
              returnPath={returnPath}
              errorPath={errorPath}
              onError={(message) => setStatus({ message, kind: 'error' })}
            />
          </div>
        </>
      )}
    </div>
  )
}
