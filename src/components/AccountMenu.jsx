'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { accountUrl, homeUrl, membersUrl } from '@/lib/site-urls'
import { signOutHere } from './members/load-auth-client'

/**
 * Account badge at the right-hand end of the site nav, for signed-in members. A disclosure button
 * (not an ARIA menu: it holds ordinary links) that opens a short list: Members area, Account
 * settings, Sign out. Closes on Escape (focus back to the badge), a click outside, or tabbing away.
 *
 * @param {object} props
 * @param {{ name?: string | null, email?: string } | null} [props.user] shown at the top of the list
 *   when the page knows it (member pages); static pages only have the sign-in hint, so they leave it out
 * @param {string} [props.currentPage] marks Members area or Account settings with aria-current
 * @param {() => void} [props.onOpen] lets the nav close its mobile menu when this one opens
 */
export default function AccountMenu({ user, currentPage, onOpen }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    function onDocumentClick(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    function onKeydown(event) {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('click', onDocumentClick)
    document.addEventListener('keydown', onKeydown)
    return () => {
      document.removeEventListener('click', onDocumentClick)
      document.removeEventListener('keydown', onKeydown)
    }
  }, [open])

  function toggle() {
    if (!open) onOpen?.()
    setOpen(!open)
  }

  function onBlur(event) {
    if (open && !rootRef.current?.contains(event.relatedTarget)) setOpen(false)
  }

  async function logOut() {
    if (pending) return
    setPending(true)
    setError('')
    // Neon Auth's sign-out through Next's /auth/ handler, which clears the session cookies.
    if (await signOutHere()) {
      window.location.replace(homeUrl)
      return
    }
    setPending(false)
    setError('We couldn’t log you out. Please try again.')
  }

  const current = (page) => (currentPage === page ? 'page' : undefined)
  const inSection = currentPage === 'members' || currentPage === 'account'
  const label = user?.name || user?.email

  return (
    <div className="site-nav__auth site-nav__auth--in account-menu" ref={rootRef} onBlur={onBlur}>
      <button
        type="button"
        ref={buttonRef}
        className={`account-menu__badge${inSection ? ' account-menu__badge--current' : ''}`}
        aria-expanded={open}
        aria-controls={listId}
        onClick={toggle}
      >
        <svg className="account-menu__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="8.5" r="3.75" />
          <path d="M4.75 19.5c.9-3.4 3.8-5.5 7.25-5.5s6.35 2.1 7.25 5.5" />
        </svg>
        <span className="visually-hidden">{label ? `Account: ${label}` : 'Account'}</span>
      </button>
      <div className="account-menu__panel" id={listId} hidden={!open}>
        {user ? (
          <p className="account-menu__who">
            {user.name ? <span className="account-menu__name">{user.name}</span> : null}
            {user.email ? <span className="account-menu__email">{user.email}</span> : null}
          </p>
        ) : null}
        <ul className="account-menu__list">
          <li>
            <a href={membersUrl} aria-current={current('members')}>
              Members area
            </a>
          </li>
          <li>
            <a href={accountUrl} aria-current={current('account')}>
              Account settings
            </a>
          </li>
          <li className="account-menu__divider">
            <button type="button" onClick={logOut} aria-disabled={pending || undefined}>
              {pending ? 'Signing out…' : 'Sign out'}
            </button>
          </li>
        </ul>
        <p className="account-menu__error" role="status" aria-live="polite">
          {error}
        </p>
      </div>
    </div>
  )
}
