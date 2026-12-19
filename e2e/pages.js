import fs from 'node:fs'

/** Pages under test, signed out. They render the same with or without the members API. */
export const pages = [
  { name: 'home', path: '/' },
  { name: 'r1-series', path: '/r1-series/' },
  { name: 'pass-plan', path: '/pass-plan/' },
  { name: 'privacy', path: '/privacy/' },
  { name: 'terms', path: '/terms/' },
  { name: 'login', path: '/login/' },
]

/**
 * Signed-in pages: the mock API (e2e/mock-api.mjs) serves a member with a fixed catalogue and no saved Pass Plan.
 * `open` runs after load, for states that need a click (the delete-account dialog).
 * `session` is the mock session tag to sign in with (signIn), e.g. `noname` for a member with no name yet.
 */
export const memberPages = [
  { name: 'members', path: '/members/' },
  { name: 'members-article', path: '/members/mod-2-roundabouts/' },
  { name: 'members-locked', path: '/members/advanced-cornering/' },
  { name: 'account', path: '/account/' },
  { name: 'welcome', path: '/welcome/', session: 'noname' },
  {
    name: 'account-delete-dialog',
    path: '/account/',
    open: (page) => page.getByRole('button', { name: 'Delete my account' }).click(),
  },
]

/** Neon Auth's session cookie (the same name on http://localhost). */
export const SESSION_COOKIE = '__Secure-neon-auth.session_token'

/**
 * Signs the page's browser context in as the mock API's member: the Neon session cookie, which
 * the mock's /neon-auth/token swaps for the Bearer token its /api/* routes accept.
 * `tag` gives the session its own state in the mock (e2e/mock-api.mjs), e.g. `fresh-1a2b`.
 * @returns {Promise<string>} the session token, for reading the mock's calls (mockCalls)
 */
export async function signIn(page, tag = '') {
  const value = tag ? `e2e-member.${tag}` : 'e2e-member'
  await page.context().addCookies([
    { name: SESSION_COOKIE, value, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' },
  ])
  return value
}

/** What the mock API recorded for a session token: `{ deleteData, signOut, revokeSessions, updateUser, progress }`. */
export async function mockCalls(request, token) {
  const response = await request.get(`http://127.0.0.1:3199/e2e/calls?token=${encodeURIComponent(token)}`)
  return response.json()
}

const STAND_IN_THUMBNAIL = fs.readFileSync(new URL('../public/hero-poster.jpg', import.meta.url))

/**
 * Loads a page with every third-party request blocked (YouTube, analytics), so runs are
 * repeatable offline. Reduced motion (set in the config) keeps the hero video on its poster.
 * YouTube thumbnails (i.ytimg.com) get a local stand-in image so screenshots show a realistic
 * video frame; pass { thumbnails: false } to make them fail instead.
 * The analytics question is answered "no" up front so the consent banner stays out of screenshots;
 * pass { consent: 'ask' } to see the banner (e2e/consent.spec.js).
 */
export async function openPage(page, path, { thumbnails = true, consent = 'declined' } = {}) {
  if (consent === 'declined') await declineAnalytics(page)
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.abort()
  )
  if (thumbnails) {
    // Registered last, so it takes precedence over the block-everything route above.
    await page.route(
      (url) => url.hostname === 'i.ytimg.com',
      (route) => route.fulfill({ contentType: 'image/jpeg', body: STAND_IN_THUMBNAIL })
    )
  }
  const response = await page.goto(path, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  return response
}

/** Stores a "no thanks" to analytics before any page script runs (src/lib/consent.js). */
export async function declineAnalytics(page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('deb-consent')) {
      localStorage.setItem('deb-consent', JSON.stringify({ analytics: false, at: new Date().toISOString() }))
    }
  })
}
