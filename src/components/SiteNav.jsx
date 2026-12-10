'use client'

import { useRef } from 'react'
import logo from '@/assets/logo.png'
import { useSiteNav } from '@/hooks/useSiteNav'
import { homeUrl, r1SeriesPageUrl, testPlanUrl } from '@/lib/site-urls'

/**
 * Shared fixed site navigation (same links on every page).
 * @param {object} props
 * @param {'home' | 'project-r1' | 'test-plan'} props.currentPage sets aria-current on the Project R1 or Test plan link
 * @param {'dark'} [props.theme] solid dark bar for pages without a hero; pair it with `<body data-nav-theme="dark">`
 */
export default function SiteNav({ currentPage, theme }) {
  const navRef = useRef(null)
  const solidDark = theme === 'dark'
  const { menuOpen, onLight, toggleMenu, closeMenu } = useSiteNav(navRef, solidDark)

  const className = [
    'site-nav',
    solidDark && 'site-nav--solid-dark',
    !solidDark && onLight && 'site-nav--on-light',
    menuOpen && 'site-nav--menu-open',
  ]
    .filter(Boolean)
    .join(' ')

  const current = (page) => (currentPage === page ? 'page' : undefined)

  return (
    <header className={className} ref={navRef}>
      <div className="site-nav__bar">
        <a href={`${homeUrl}#center`} className="site-nav__brand" aria-label="Drive Equals Balance — top of page">
          <img src={logo.src} width="100" height="100" alt="" decoding="async" />
        </a>
        <button
          type="button"
          className="site-nav__toggle"
          aria-expanded={menuOpen}
          aria-controls="site-nav-menu"
          aria-label={menuOpen ? 'Close page sections menu' : 'Open page sections menu'}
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
              <a href={`${homeUrl}#mission`}>Mission</a>
            </li>
            <li>
              <a href={`${homeUrl}#lessons`}>Lessons</a>
            </li>
            <li>
              <a href={r1SeriesPageUrl} aria-current={current('project-r1')}>
                Project R1
              </a>
            </li>
            <li>
              <a href={testPlanUrl} aria-current={current('test-plan')}>
                Test plan
              </a>
            </li>
            <li>
              <a href={`${homeUrl}#partner`} className="site-nav__link--cta">
                Partner
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
