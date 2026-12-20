'use client'

import { useSyncExternalStore } from 'react'

/**
 * The display-only `deb_signed_in=1` cookie src/proxy.js keeps in step with the session cookie.
 * It grants nothing. Read after hydration only, so prerendered pages always render signed out first.
 */
export const HINT_RE = /(?:^|;\s*)deb_signed_in=1(?:;|$)/
const noSubscribe = () => () => {}
const readHint = () => HINT_RE.test(document.cookie)
const serverHint = () => false

export function useSignedInHint() {
  return useSyncExternalStore(noSubscribe, readHint, serverHint)
}
