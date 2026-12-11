import fs from 'node:fs'

/**
 * Pages under test. Each one renders without a signed-in session and without the Go API.
 * Member pages that need a session or a token (/members/, /account/, /verify-email/,
 * /reset-password/) are left out until the suite can seed one.
 */
export const pages = [
  { name: 'home', path: '/' },
  { name: 'r1-series', path: '/r1-series/' },
  { name: 'test-plan', path: '/test-plan/' },
  { name: 'privacy', path: '/privacy/' },
  { name: 'terms', path: '/terms/' },
  { name: 'login', path: '/login/' },
  { name: 'signup', path: '/signup/' },
  { name: 'forgot-password', path: '/forgot-password/' },
]

const STAND_IN_THUMBNAIL = fs.readFileSync(new URL('../public/hero-poster.jpg', import.meta.url))

/**
 * Loads a page with every third-party request blocked (YouTube, analytics), so runs are
 * repeatable offline. Reduced motion (set in the config) keeps the hero video on its poster.
 * YouTube thumbnails (i.ytimg.com) get a local stand-in image so screenshots show a realistic
 * video frame; pass { thumbnails: false } to make them fail instead.
 */
export async function openPage(page, path, { thumbnails = true } = {}) {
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
