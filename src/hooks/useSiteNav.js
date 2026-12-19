'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * Behaviour for the fixed site nav:
 * - light theme once the hero (#center) has scrolled away, except over the footer. An
 *   IntersectionObserver watches a 1px line along the bar's bottom edge, so nothing runs while
 *   the page scrolls; the line is re-measured when the bar or the window changes size.
 * - mobile menu open/close (toggle, link click, click outside, Escape). Escape hands focus back
 *   to the toggle; widening past the mobile breakpoint closes the menu.
 *
 * @param {import('react').RefObject<HTMLElement>} navRef the `<header class="site-nav">`
 * @param {boolean} solidDark pages without a hero (e.g. /test-plan/) keep a solid dark bar and skip the theme logic
 */
export function useSiteNav(navRef, solidDark) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [onLight, setOnLight] = useState(false)

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), [])

  useEffect(() => {
    const siteNav = navRef.current
    const hero = document.querySelector('#center')
    if (!siteNav || solidDark || !hero) return
    const footer = document.querySelector('.site-footer')
    const under = new Map()
    let observer
    let navHeight = -1
    let viewportHeight = -1

    function observe() {
      const height = Math.round(siteNav.getBoundingClientRect().height)
      if (height === navHeight && window.innerHeight === viewportHeight) return
      navHeight = height
      viewportHeight = window.innerHeight
      observer?.disconnect()
      // The root is the 1px line just below the bar: [navHeight, navHeight + 1).
      const rootMargin = `${-navHeight}px 0px ${navHeight + 1 - viewportHeight}px 0px`
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) under.set(entry.target, entry.isIntersecting)
          setOnLight(!under.get(hero) && !under.get(footer))
        },
        { rootMargin },
      )
      observer.observe(hero)
      if (footer) observer.observe(footer)
    }

    const resizeObserver = new ResizeObserver(observe)
    resizeObserver.observe(siteNav)
    window.addEventListener('resize', observe, { passive: true })
    return () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', observe)
      observer?.disconnect()
    }
  }, [navRef, solidDark])

  useEffect(() => {
    if (!menuOpen) return
    const mobile = window.matchMedia('(max-width: 768px)')
    function onDocumentClick(event) {
      if (navRef.current?.contains(event.target)) return
      setMenuOpen(false)
    }
    function onKeydown(event) {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      navRef.current?.querySelector('.site-nav__toggle')?.focus()
    }
    function onBreakpoint(event) {
      if (!event.matches) setMenuOpen(false)
    }
    document.addEventListener('click', onDocumentClick)
    document.addEventListener('keydown', onKeydown)
    mobile.addEventListener('change', onBreakpoint)
    return () => {
      document.removeEventListener('click', onDocumentClick)
      document.removeEventListener('keydown', onKeydown)
      mobile.removeEventListener('change', onBreakpoint)
    }
  }, [navRef, menuOpen])

  return { menuOpen, onLight, toggleMenu, closeMenu }
}
