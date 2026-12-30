'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import logo from '@/assets/logo.png'
import { THEORY_STAGE, coursesFor, stageOpen } from '@/lib/course-list'
import { useAlpha } from '@/hooks/useAlpha'
import { hasSignedInHint } from '@/lib/pass-plan-account'
import { BOOK_LESSON_URL } from '@/lib/site-links'
import {
  accountUrl,
  courseUrl,
  homeUrl,
  membersUrl,
  passPlanUrl,
  theoryExpectUrl,
  theoryPracticeUrl,
  theoryTestUrl,
  theoryTopicUrl,
} from '@/lib/site-urls'
import { RUNS_EVENT, rememberedRuns, theoryProgress } from '@/lib/theory-test'
import { TOPIC_IDS, TOPIC_TITLES } from '@/lib/theory-topics'
import { signOutHere } from './members/load-auth-client'
import StageBadge from './StageBadge'

export const TOPICS_KEY = 'deb.nav.theoryTopics'

/** Whether the member left the theory topics open (true), closed (false), or hasn't chosen (null). */
function readTopicsOpen() {
  try {
    const saved = localStorage.getItem(TOPICS_KEY)
    return saved === null ? null : saved === 'open'
  } catch {
    return null // storage blocked: fall back to the page's default
  }
}

function saveTopicsOpen(open) {
  // <html data-nav-topics> is what shows or hides the list (member-nav.css), here and, through
  // SiteNav's script, before React loads on the next page.
  document.documentElement.setAttribute('data-nav-topics', open ? 'open' : 'closed')
  try {
    localStorage.setItem(TOPICS_KEY, open ? 'open' : 'closed')
  } catch {
    // storage blocked: the choice lasts for this page only
  }
}

/**
 * The signed-in member's navigation, in place of the top bar (SiteNav): a sidebar down the left
 * from 1024px wide, and on narrower screens a bar with a Menu button that opens the same links.
 * Sections: My Ride, the Pass Plan, the theory test, Courses, Book a lesson, then the account. The public site's
 * links (Mission, Lessons, Project R1) aren't here: they're for visitors, not members.
 * Alpha courses are listed only for the alpha group (useAlpha); until that's known they're left out.
 * Static pages render it for everyone and CSS shows it only when signed in (`<html data-auth="in">`);
 * member pages that know the session render it alone (`on`).
 *
 * @param {object} props
 * @param {string} [props.currentPage] as SiteNav's; marks the matching link with aria-current
 * @param {string} [props.currentCourse] the course page this is (its key), for aria-current
 * @param {string} [props.currentTopic] the theory test topic page this is (its id, or `what-to-expect` or `practice`), for aria-current
 * @param {{ name?: string | null, email?: string, alpha?: boolean } | null} [props.user] shown above the account
 *   links when known; its `alpha` (member pages) saves asking /api/me
 * @param {boolean} [props.on] the page knows the member is signed in, so it's always shown
 */
/**
 * A small doughnut beside a topic: filled a tenth for each quiz passed in a row, whole (in the
 * success colour) once proficient. The run is also in words, for screen readers.
 */
const runWords = (run) => (run.proficient ? 'proficient' : `${Math.min(run.streak, run.target)} of ${run.target} in a row`)

function TopicRing({ run }) {
  const filled = run.proficient ? 1 : Math.min(run.streak, run.target) / run.target
  return (
    <svg
      className={`topic-ring${run.proficient ? ' topic-ring--done' : ''}`}
      data-run={run.proficient ? run.target : Math.min(run.streak, run.target)}
      viewBox="0 0 20 20"
      width="16"
      height="16"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="topic-ring__track" cx="10" cy="10" r="7.5" pathLength="100" />
      {filled > 0 ? (
        <circle className="topic-ring__fill" cx="10" cy="10" r="7.5" pathLength="100" strokeDasharray={`${filled * 100} 100`} />
      ) : null}
    </svg>
  )
}

export default function MemberNav({ currentPage, currentCourse, currentTopic, user, on = false }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const toggleRef = useRef(null)
  const alpha = useAlpha(user?.alpha)
  // The theory test's topics: open on the theory pages, closed elsewhere, until the member opens
  // or closes them; that choice is kept for the next page (a preference they asked for). CSS shows
  // the list (data-default-open, or <html data-nav-topics>), so it's right before React loads; this
  // state keeps aria-expanded in step.
  const topicsByDefault = currentPage === 'theory-test'
  const [topicsOpen, setTopicsOpen] = useState(topicsByDefault)
  useEffect(() => {
    const saved = readTopicsOpen()
    if (saved === null) return
    setTopicsOpen(saved)
    // Member pages (server-rendered) have no inline script to apply it before paint.
    document.documentElement.setAttribute('data-nav-topics', saved ? 'open' : 'closed')
  }, [])
  // Each topic's run of quizzes passed in a row, for the rings beside the topics: what this tab
  // last saw at once, then this page's answer (and any newer one, as a quiz ends on the page).
  const [runs, setRuns] = useState(null)
  useEffect(() => {
    if (!stageOpen(THEORY_STAGE, alpha) || !hasSignedInHint()) return
    setRuns(rememberedRuns())
    const onRuns = (event) => setRuns(event.detail)
    window.addEventListener(RUNS_EVENT, onRuns)
    theoryProgress().catch(() => {}) // the rings just stay as they are
    return () => window.removeEventListener(RUNS_EVENT, onRuns)
  }, [alpha])

  function toggleTopics() {
    setTopicsOpen(!topicsOpen)
    saveTopicsOpen(!topicsOpen)
  }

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
          {/* While it's Alpha, shown for the alpha group only. Until this page knows (null), rendered but shown
              only if the tab already knew (<html data-alpha="1">), so they don't pop in and push the
              sidebar down. */}
          {THEORY_STAGE !== 'alpha' || alpha !== false ? (
            <li data-alpha-pending={THEORY_STAGE === 'alpha' && alpha === null ? '' : undefined}>
              <div className="member-nav__row" data-default-open={topicsByDefault ? '' : undefined}>
                <a href={theoryTestUrl} aria-current={currentPage === 'theory-test' && !currentTopic ? 'page' : undefined}>
                  <span>Theory test</span>
                  <StageBadge stage={THEORY_STAGE} />
                </a>
                <button
                  type="button"
                  className="member-nav__expand"
                  aria-expanded={topicsOpen}
                  aria-controls="member-nav-theory-topics"
                  aria-label="Theory test pages"
                  onClick={toggleTopics}
                >
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                    <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
              {/* What to expect in the real test, the practice test, then the 14 topics to study. */}
              <ul className="member-nav__sublist" id="member-nav-theory-topics" aria-label="Theory test pages">
                <li>
                  <a href={theoryExpectUrl} aria-current={currentTopic === 'what-to-expect' ? 'page' : undefined}>
                    What to expect
                  </a>
                </li>
                <li>
                  <a href={theoryPracticeUrl} aria-current={currentTopic === 'practice' ? 'page' : undefined}>
                    Practice theory test
                  </a>
                </li>
                {TOPIC_IDS.map((topic) => (
                  <li key={topic}>
                    <a
                      href={theoryTopicUrl(topic)}
                      aria-current={currentTopic === topic ? 'page' : undefined}
                      aria-label={runs?.[topic] ? `${TOPIC_TITLES[topic]}, ${runWords(runs[topic])}` : undefined}
                    >
                      <span>{TOPIC_TITLES[topic]}</span>
                      {runs?.[topic] ? <TopicRing run={runs[topic]} /> : null}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ) : null}
        </ul>

        <h2 className="member-nav__heading" id="member-nav-courses">
          Courses
        </h2>
        <ul className="member-nav__list" aria-labelledby="member-nav-courses">
          {coursesFor(alpha === null ? true : alpha).map((course) => (
            <li key={course.key} data-alpha-pending={alpha === null && course.stage === 'alpha' ? '' : undefined}>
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
