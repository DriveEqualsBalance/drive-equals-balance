'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import logo from '@/assets/logo.png'
import { coursesFor } from '@/lib/course-list'
import { useAlpha } from '@/hooks/useAlpha'
import { BOOK_LESSON_URL } from '@/lib/site-links'
import { accountUrl, courseUrl, homeUrl, membersUrl, passPlanUrl } from '@/lib/site-urls'
import { signOutHere } from './members/load-auth-client'
import StageBadge from './StageBadge'

/**
 * The signed-in member's navigation, in place of the top bar (SiteNav): a sidebar down the left
 * from 1024px wide, and on narrower screens a bar with a Menu button that opens the same links.
 * Sections: My Ride and the Pass Plan, Courses, Book a lesson, then the account. The public site's
 * links (Mission, Lessons, Project R1) aren't here: they're for visitors, not members.
 * Alpha courses are listed only for the alpha group (useAlpha); until that's known they're left out.
 * Static pages render it for everyone and CSS shows it only when signed in (`<html data-auth="in">`);
 * member pages that know the session render it alone (`on`).
 *
 * @param {object} props
 * @param {string} [props.currentPage] as SiteNav's; marks the matching link with aria-current
 * @param {string} [props.currentCourse] the course page this is (its key), for aria-current
 * @param {{ name?: string | null, email?: string, alpha?: boolean } | null} [props.user] shown above the account
 *   links when known; its `alpha` (member pages) saves asking /api/me
 * @param {boolean} [props.on] the page knows the member is signed in, so it's always shown
 */
export default function MemberNav({ currentPage, currentCourse, user, on = false }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const toggleRef = useRef(null)
  const alpha = useAlpha(user?.alpha)

  useEffect(() => {
    if (!open) return
    function onKeydown(event) {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggleRef.current?.focus()
    }
    const wide = window.matchMedia('(min-width: 64rem)')
    const onWide = () => wide.matches && setOpen(false)
    document.addEventListener('keydown', onKeydown)
    wide.addEventListener('change', onWide)
    return () => {
      document.removeEventListener('keydown', onKeydown)
      wide.removeEventListener('change', onWide)
    }
  }, [open])

  async function logOut() {
    if (pending) return
    setPending(true)
    setError('')
    if (await signOutHere()) {
      window.location.replace(homeUrl)
      return
    }
    setPending(false)
    setError('We couldn’t log you out. Please try again.')
  }

  const current = (page) => (currentPage === page ? 'page' : undefined)
  const label = user?.name || user?.email
  const className = ['member-nav', on && 'member-nav--on', open && 'member-nav--open'].filter(Boolean).join(' ')

  return (
    <div className={className} data-show-when={on ? undefined : 'in'}>
      <div className="member-nav__bar">
        <a href={membersUrl} className="member-nav__brand" aria-label="Drive Equals Balance — My Ride">
          {/* Eager: hidden from signed-out visitors, where a lazy image would never load. Same file as the top bar's. */}
          <Image src={logo} alt="" sizes="48px" loading="eager" />
        </a>
        <button
          type="button"
          ref={toggleRef}
          className="member-nav__toggle"
          aria-expanded={open}
          aria-controls="member-nav-panel"
          onClick={() => setOpen(!open)}
        >
          <span className="member-nav__toggle-bars" aria-hidden="true">
            <span></span>
            <span></span>
            <span></span>
          </span>
          Menu
        </button>
      </div>
      <nav
        className="member-nav__panel"
        id="member-nav-panel"
        aria-label="Member"
        onClick={(event) => event.target.closest('a') && setOpen(false)}
      >
        <ul className="member-nav__list">
          <li>
            <a href={membersUrl} aria-current={current('members')}>
              My Ride
            </a>
          </li>
          <li>
            <a href={passPlanUrl} aria-current={current('pass-plan')}>
              <span>Pass Plan</span>
              <span className="badge badge--small badge--beta">Beta</span>
            </a>
          </li>
        </ul>

        <h2 className="member-nav__heading" id="member-nav-courses">
          Courses
        </h2>
        <ul className="member-nav__list" aria-labelledby="member-nav-courses">
          {coursesFor(alpha).map((course) => (
            <li key={course.key}>
              <a
                href={courseUrl(course.key)}
                aria-current={currentPage === 'courses' && currentCourse === course.key ? 'page' : undefined}
              >
                <span>{course.title}</span>
                <StageBadge stage={course.stage} />
              </a>
            </li>
          ))}
        </ul>

        <a className="button button--primary member-nav__cta" href={BOOK_LESSON_URL} target="_blank" rel="noopener noreferrer">
          Book a lesson<span className="visually-hidden"> (opens in new tab)</span>
        </a>

        <div className="member-nav__account">
          {label ? (
            <p className="member-nav__who">
              {user.name ? <span className="member-nav__name">{user.name}</span> : null}
              {user.email ? <span className="member-nav__email">{user.email}</span> : null}
            </p>
          ) : null}
          <ul className="member-nav__list">
            <li>
              <a href={accountUrl} aria-current={current('account')}>
                Account settings
              </a>
            </li>
            <li>
              <button type="button" className="member-nav__signout" onClick={logOut} aria-disabled={pending || undefined}>
                {pending ? 'Signing out…' : 'Sign out'}
              </button>
            </li>
          </ul>
          <p className="member-nav__error" role="status" aria-live="polite">
            {error}
          </p>
        </div>
      </nav>
    </div>
  )
}
