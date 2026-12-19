'use client'

import { useEffect, useRef, useState } from 'react'
import TextLink from './TextLink'
import { OPEN_CONSENT_EVENT, clearAnalyticsCookies, loadAnalytics, readConsent, saveConsent } from '@/lib/consent'
import { privacyUrl } from '@/lib/site-urls'

/**
 * Asks before any analytics load (src/lib/consent.js). Shown on first visit, and again from the
 * footer's "Cookie settings". Not a modal: the page stays usable while it's open, and it's fixed
 * to the bottom so appearing doesn't shift the layout. Allow and decline look the same, as PECR
 * guidance asks. Rendered only on (site) pages, the only ones with analytics.
 */
export default function ConsentBanner() {
  const [open, setOpen] = useState(false)
  const [reopened, setReopened] = useState(false)
  const titleRef = useRef(null)

  useEffect(() => {
    const consent = readConsent()
    if (consent === null) setOpen(true)
    else if (consent) loadAnalytics()

    const reopen = () => {
      setReopened(true)
      setOpen(true)
    }
    window.addEventListener(OPEN_CONSENT_EVENT, reopen)
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen)
  }, [])

  // Opened from the footer: move focus to it so keyboard and screen reader users land on the choice.
  useEffect(() => {
    if (open && reopened) titleRef.current?.focus()
  }, [open, reopened])

  function choose(allow) {
    const before = readConsent()
    saveConsent(allow)
    setOpen(false)
    if (allow) {
      loadAnalytics()
    } else if (before === true || window.__debAnalyticsLoaded) {
      // Scripts can't be unloaded: clear their cookies and reload without them.
      clearAnalyticsCookies()
      location.reload()
    }
  }

  if (!open) return null
  return (
    <section className="consent" aria-labelledby="consent-title">
      <h2 id="consent-title" className="consent__title" tabIndex={-1} ref={titleRef}>
        Analytics cookies
      </h2>
      <p className="consent__text">
        May we count visits (Google Analytics) and see how pages are used (Contentsquare)? Neither loads unless
        you allow it. Change your mind any time under Cookie settings in the footer.{' '}
        <TextLink href={privacyUrl}>Privacy</TextLink>
      </p>
      <div className="consent__actions">
        <button type="button" className="button button--secondary" onClick={() => choose(true)}>
          Allow
        </button>
        <button type="button" className="button button--secondary" onClick={() => choose(false)}>
          No thanks
        </button>
      </div>
    </section>
  )
}
