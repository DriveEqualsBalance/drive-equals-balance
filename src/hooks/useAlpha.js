'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { hasSignedInHint } from '@/lib/pass-plan-account'
import { loadBrowserToken } from '@/components/members/load-auth-client'

/**
 * Whether this member is in the alpha group (`user.alpha` from GET /api/me: Neon Auth role
 * `alpha`), for static pages that don't know the session on the server. It only decides what's
 * shown: Go never allows or refuses anything by it.
 *
 * Asked once a page (shared by every caller) and remembered for the tab in sessionStorage, so the
 * nav shows Alpha items at once on the next page and doesn't flicker; the page's own answer then
 * replaces it. No signed-in hint: false, without loading the auth client, and the tab forgets.
 */
export const ALPHA_KEY = 'deb.alpha.v1'
const STORE_KEY = ALPHA_KEY

/** @type {Promise<boolean> | null} */
let asked = null

function remembered() {
  try {
    const value = window.sessionStorage.getItem(STORE_KEY)
    return value === '1' ? true : value === '0' ? false : null
  } catch {
    return null
  }
}

function remember(value) {
  // <html data-alpha="1"> shows the nav's Alpha items before React loads on the next page too (SiteNav's script).
  if (value === true) document.documentElement.setAttribute('data-alpha', '1')
  else document.documentElement.removeAttribute('data-alpha')
  try {
    if (value === null) window.sessionStorage.removeItem(STORE_KEY)
    else window.sessionStorage.setItem(STORE_KEY, value ? '1' : '0')
  } catch {
    /* Storage blocked: ask on every page instead. */
  }
}

/** This page's answer: GET /api/me with the member's token. False if signed out; null if it failed. */
function ask() {
  asked ??= (async () => {
    try {
      const token = await loadBrowserToken()
      if (!token) return false
      const data = await api('GET', '/api/me', undefined, { token })
      return data?.user?.alpha === true
    } catch {
      return null
    }
  })()
  return asked
}

/**
 * @param {boolean} [known] the answer when the page already has it (member pages: getMe on the server)
 * @returns {boolean | null} null until known (keep Alpha hidden meanwhile)
 */
export function useAlpha(known) {
  const knows = typeof known === 'boolean'
  const [alpha, setAlpha] = useState(knows ? known : null)

  useEffect(() => {
    if (knows) {
      remember(known)
      setAlpha(known)
      return
    }
    if (!hasSignedInHint()) {
      remember(null)
      setAlpha(false)
      return
    }
    setAlpha(remembered())
    let live = true
    ask().then((answer) => {
      if (!live) return
      if (answer === null) {
        // Couldn't ask (API down): keep the tab's answer if it has one, else stay hidden.
        setAlpha((current) => current ?? false)
        return
      }
      remember(answer)
      setAlpha(answer)
    })
    return () => {
      live = false
    }
  }, [knows, known])

  return alpha
}
