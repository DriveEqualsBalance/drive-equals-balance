/*
 * Analytics consent (PECR): Google Analytics and Contentsquare load only after someone allows them.
 * The choice is kept in localStorage (strictly necessary, so it needs no consent itself) and asked
 * again after a year. Browser-only: call from effects and event handlers.
 */
export const GA_MEASUREMENT_ID = 'G-BYXXKSFK7M'
const CONTENTSQUARE_SRC = 'https://t.contentsquare.net/uxa/c73a54caab0bd.js'

const STORAGE_KEY = 'deb-consent'
const MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000

/** Dispatched on window by the footer's "Cookie settings" button to reopen the banner. */
export const OPEN_CONSENT_EVENT = 'deb:open-consent'

/** true (allowed), false (declined) or null (not asked yet, expired, or storage unavailable). */
export function readConsent() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (!saved || Date.now() - Date.parse(saved.at) > MAX_AGE_MS) return null
    return saved.analytics === true
  } catch {
    return null
  }
}

export function saveConsent(analytics) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ analytics, at: new Date().toISOString() }))
  } catch {
    // Private mode with storage off: the choice holds for this page view only.
  }
}

function addScript(src) {
  const script = document.createElement('script')
  script.async = true
  script.src = src
  document.head.append(script)
}

/** Adds gtag and Contentsquare to the page, once. */
export function loadAnalytics() {
  if (window.__debAnalyticsLoaded) return
  window.__debAnalyticsLoaded = true
  addScript(CONTENTSQUARE_SRC)
  addScript(`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`)
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    window.dataLayer.push(arguments)
  }
  window.gtag('js', new Date())
  window.gtag('config', GA_MEASUREMENT_ID)
}

/** Removes the cookies GA (_ga, _gid, _gat) and Contentsquare (_cs_) set, on this host and its parents. */
export function clearAnalyticsCookies() {
  const names = document.cookie
    .split(';')
    .map((part) => part.split('=')[0].trim())
    .filter((name) => /^(_ga|_gid|_gat|_cs_)/.test(name))
  const parts = location.hostname.split('.')
  const domains = [''].concat(parts.slice(0, -1).map((_, i) => `; domain=.${parts.slice(i).join('.')}`))
  for (const name of names) {
    for (const domain of domains) document.cookie = `${name}=; max-age=0; path=/${domain}`
  }
}
