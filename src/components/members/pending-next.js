'use client'

import { safeNext } from '@/lib/api'

/** Where to go after /verify-email/, kept in sessionStorage alongside the pending email (never in the URL). */
const KEY = 'deb.pendingNext'

export function rememberPendingNext(next) {
  try {
    const safe = safeNext(next)
    if (safe) sessionStorage.setItem(KEY, safe)
    else sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

export function takePendingNext() {
  try {
    const value = safeNext(sessionStorage.getItem(KEY))
    sessionStorage.removeItem(KEY)
    return value
  } catch {
    return null
  }
}
