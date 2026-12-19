'use client'

import { OPEN_CONSENT_EVENT } from '@/lib/consent'

/** Reopens <ConsentBanner> so the visitor can change their analytics choice. Looks like a link. */
export default function CookieSettingsButton({ className }) {
  return (
    <button
      type="button"
      className={`cookie-settings ${className ?? ''}`}
      onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}
    >
      Cookie settings
    </button>
  )
}
