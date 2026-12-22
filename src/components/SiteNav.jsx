'use client'

import { useEffect, useRef } from 'react'
import Image from 'next/image'
import logo from '@/assets/logo.png'
import { ALPHA_KEY } from '@/hooks/useAlpha'
import { HINT_RE, useSignedInHint } from '@/hooks/useSignedInHint'
import { useSiteNav } from '@/hooks/useSiteNav'
import { loginUrl, membersUrl, r1SeriesPageUrl, passPlanUrl } from '@/lib/site-urls'
import { BOOK_LESSON_URL } from '@/lib/site-links'
import MemberNav, { TOPICS_KEY } from './MemberNav'
import NavGroup from './NavGroup'
import PublicHomeLink from './PublicHomeLink'

/*
 * Sign-in state for statically prerendered pages: Go sets a display-only, non-HttpOnly
 * `deb_signed_in=1` cookie next to the session cookie (members-api.md §1). It grants nothing;
 * a stale hint only leads to /login/. The inline script below applies it before first paint,
 * so the right nav shows (this bar or the member nav, MemberNav.jsx) without a flash; CSS picks the label from
 * `<header data-auth>`. After hydration React reads the same cookie, so the two agree.
 * The script and an effect also copy the state to `<html data-auth>`, so page content can switch
 * too: `data-show-when="in"` / `"out"` (src/styles/utilities/auth.css).
 * Signed in, it also applies before first paint what this tab already knows, so the member nav
 * doesn't jump when React loads: `<html data-alpha="1">` if the tab has learned the member is in
 * the alpha group (useAlpha), and `<html data-nav-topics>` for the theory topics the member opened
 * or closed (MemberNav). CSS reads both (member-nav.css).
 */
const HINT_SCRIPT = `(function(){var s=document.currentScript,h=document.documentElement;try{if(${HINT_RE}.test(document.cookie)){s.parentNode.setAttribute('data-auth','in');h.setAttribute('data-auth','in');if(sessionStorage.getItem('${ALPHA_KEY}')==='1')h.setAttribute('data-alpha','1');var t=localStorage.getItem('${TOPICS_KEY}');if(t==='open'||t==='closed')h.setAttribute('data-nav-topics',t)}}catch(e){}})()`

/**
 * Shared fixed site navigation (same links on every page). Project R1 sits under a "Projects"
 * group (NavGroup.jsx). Signed out, the last link is "Sign in";
 * signed in, the member nav replaces the whole bar.
 * @param {object} props
 * @param {'home' | 'project-r1' | 'pass-plan' | 'theory-test' | 'courses' | 'members' | 'account' | 'login' | 'privacy' | 'terms'} props.currentPage sets aria-current on the matching link
 * @param {'dark'} [props.theme] solid dark bar for pages without a hero; pair it with `<body data-nav-theme="dark">`
 * @param {boolean | null} [props.signedIn] set by member pages, which know the session on the server.
 *   Leave it out on static pages: the nav then reads the `deb_signed_in` hint cookie, with an inline
 *   script so it's right before first paint. `null` reads the hint after hydration only (no inline
 *   script), for client-rendered pages under the nonce CSP such as (members)/error.jsx.
 * @param {{ name?: string | null, email?: string } | null} [props.user] the signed-in member, shown in the member nav
 * @param {string} [props.currentCourse] on a course page, its key (for the member sidebar's Courses section)
 * @param {string} [props.currentTopic] on a theory test topic page, its id (for the member sidebar)
 *
 * Signed in, members get MemberNav (a sidebar on wide screens) in place of this bar. Pages that know
 * the session render only that; static pages render both and CSS shows one, from the sign-in hint.
 */
export default function SiteNav({ currentPage, theme, signedIn, user, currentCourse, currentTopic }) {
  const navRef = useRef(null)
  const solidDark = theme === 'dark'
  const { menuOpen, onLight, toggleMenu, closeMenu } = useSiteNav(navRef, solidDark)
  const hint = useSignedInHint()
  const knowsSession = typeof signedIn === 'boolean'
  const auth = (knowsSession ? signedIn : hint) ? 'in' : 'out'

  // <html> isn't rendered by this component, so keep its copy in step after hydration.
  useEffect(() => {
    document.documentElement.setAttribute('data-auth', auth)
  }, [auth])

  const className = [
    'site-nav',
    solidDark && 'site-nav--solid-dark',
    !solidDark && onLight && 'site-nav--on-light',
    menuOpen && 'site-nav--menu-open',
  ]
    .filter(Boolean)
    .join(' ')

  // Shown at 44–48px: next/image serves ~96px AVIF for 2× screens, not the 400px master.
  const logoImage = <Image src={logo} alt="" sizes="48px" />

  const current = (page) => (currentPage === page ? 'page' : undefined)

  if (knowsSession && signedIn) {
    return (
      <>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <MemberNav currentPage={currentPage} currentCourse={currentCourse} currentTopic={currentTopic} user={user} on />
      </>
    )
  }

  return (
    <>
    {/* First focusable element on every page; each page puts id="main" on its <main>. */}
    <a className="skip-link" href="#main">
      Skip to content
    </a>
    <header className={className} ref={navRef} data-auth={auth} suppressHydrationWarning>
      <div className="site-nav__bar">
        {auth === 'in' ? (
          <a href={membersUrl} className="site-nav__brand" aria-label="Drive Equals Balance — My ride">
            {logoImage}
          </a>
        ) : (
          <PublicHomeLink hash="#center" className="site-nav__brand" aria-label="Drive Equals Balance — top of page">
            {logoImage}
          </PublicHomeLink>
        )}
        <button
          type="button"
          className="site-nav__toggle"
          aria-expanded={menuOpen}
          aria-controls="site-nav-menu"
          aria-label="Menu"
          onClick={toggleMenu}
        >
          <span className="site-nav__toggle-bars" aria-hidden="true">
            <span className="site-nav__toggle-bar"></span>
            <span className="site-nav__toggle-bar"></span>
            <span className="site-nav__toggle-bar"></span>
          </span>
        </button>
        <nav className="site-nav__menu" id="site-nav-menu" aria-label="Site">
          <ul className="site-nav__list" onClick={(event) => event.target.closest('a') && closeMenu()}>
            <li>
              <PublicHomeLink hash="#mission">Mission</PublicHomeLink>
            </li>
            <li>
              <PublicHomeLink hash="#lessons">Lessons</PublicHomeLink>
            </li>
            <NavGroup
              label="Projects"
              menuOpen={menuOpen}
              links={[{ href: r1SeriesPageUrl, label: 'Project R1', current: currentPage === 'project-r1' }]}
            />
            <li>
              <a href={passPlanUrl} aria-current={current('pass-plan')}>
                Pass Plan
              </a>
            </li>
            <li className="site-nav__auth site-nav__auth--out">
              <a href={loginUrl} aria-current={current('login')}>
                Sign in
              </a>
            </li>
            <li>
              <a href={BOOK_LESSON_URL} target="_blank" rel="noopener noreferrer" className="site-nav__link--cta">
                Book a lesson<span className="visually-hidden"> (opens in new tab)</span>
              </a>
            </li>
          </ul>
        </nav>
      </div>
      {knowsSession || signedIn === null ? null : (
        // Runs while the HTML is parsed (static pages have no CSP). On the client it is inert
        // text/plain, so React doesn't re-run or warn about it. Member pages pass `signedIn` instead.
        <script
          type={typeof window === 'undefined' ? undefined : 'text/plain'}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: HINT_SCRIPT }}
        />
      )}
    </header>
    {knowsSession ? null : <MemberNav currentPage={currentPage} currentCourse={currentCourse} currentTopic={currentTopic} />}
    </>
  )
}
