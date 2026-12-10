'use client'

import { useEffect } from 'react'
import { apiUrl } from '@/lib/site-urls'

/**
 * One browser-side GET /api/me per page load. Member pages fetch the API on the server, where a
 * refreshed session cookie (30-day sliding, members-api.md) can't reach the browser; this request can.
 */
export default function SessionKeepAlive() {
  useEffect(() => {
    fetch(apiUrl('/api/me'), { credentials: 'same-origin', headers: { Accept: 'application/json' } }).catch(() => {})
  }, [])
  return null
}
