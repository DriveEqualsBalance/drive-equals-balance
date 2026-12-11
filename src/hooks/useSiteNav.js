'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * Behaviour for the fixed site nav (formerly init-site-nav.js):
 * - scroll fade of the bar background on mobile (CSS vars on the header),
 * - light theme once the hero (#center) has scrolled away, except over the footer,
 * - mobile menu open/close (toggle, link click, click outside, Escape). Escape hands focus back
 *   to the toggle; widening past the mobile breakpoint closes the menu.
 *
 * @param {import('react').RefObject<HTMLElement>} navRef the `<header class="site-nav">`
 * @param {boolean} solidDark pages without a hero (e.g. /test-plan/) keep a solid dark bar and skip the scroll logic
 */
export function useSiteNav(navRef, solidDark) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [onLight, setOnLight] = useState(false)

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), [])

  useEffect(() => {
    const siteNav = navRef.current
    if (!siteNav || solidDark) return

    function syncScrollFade() {
      if (window.matchMedia('(min-width: 769px)').matches) {
        siteNav.style.removeProperty('--site-nav-bg-alpha')
        siteNav.style.removeProperty('--site-nav-blur')
        return
      }
      const y = window.scrollY || document.documentElement.scrollTop
      const t = Math.min(1, y / 420)
      const alpha = 0.72 * (1 - t) + 0.22 * t
      const blurPx = 14 * (1 - t) + 6 * t
      siteNav.style.setProperty('--site-nav-bg-alpha', String(alpha))
      siteNav.style.setProperty('--site-nav-blur', `${blurPx}px`)
    }

    function syncPageTheme() {
      const hero = document.querySelector('#center')
      const footer = document.querySelector('.site-footer')
      if (!hero) return
      const navH = siteNav.getBoundingClientRect().height
      const pastHero = hero.getBoundingClientRect().bottom <= navH + 1
      let overFooter = false
      if (footer) {
        const ft = footer.getBoundingClientRect()
        overFooter = ft.top < navH && ft.bottom > 0
      }
      setOnLight(pastHero && !overFooter)
    }

    function sync() {
      syncScrollFade()
      syncPageTheme()
    }

    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync, { passive: true })
    sync()
    return () => {
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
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
