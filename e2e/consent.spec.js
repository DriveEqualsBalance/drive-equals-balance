import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openPage } from './pages.js'

/*
 * Analytics wait for consent (src/lib/consent.js, src/components/ConsentBanner.jsx). openPage blocks
 * every third-party request, but the browser still issues it, so `analyticsRequests` sees what the
 * page tried to load.
 */
const ANALYTICS = /googletagmanager\.com|google-analytics\.com|contentsquare\.net/

function watchAnalytics(page) {
  const seen = []
  page.on('request', (request) => {
    if (ANALYTICS.test(request.url())) seen.push(new URL(request.url()).hostname)
  })
  return seen
}

const banner = (page) => page.getByRole('region', { name: 'Analytics cookies' })

for (const path of ['/', '/r1-series.html']) {
  test(`${path}: nothing tracks before a choice; the banner asks`, async ({ page }) => {
    const seen = watchAnalytics(page)
    await openPage(page, path, { consent: 'ask' })
    await expect(banner(page)).toBeVisible()
    await page.waitForTimeout(500)
    expect(seen).toEqual([])
    expect(await page.evaluate(() => typeof window.gtag)).toBe('undefined')

    const results = await new AxeBuilder({ page }).include('.consent').analyze()
    expect(results.violations.map((v) => v.id)).toEqual([])
  })
}

test('"No thanks" keeps analytics off, and the choice sticks', async ({ page }) => {
  const seen = watchAnalytics(page)
  await openPage(page, '/', { consent: 'ask' })
  await banner(page).getByRole('button', { name: 'No thanks' }).click()
  await expect(banner(page)).toBeHidden()
  await page.reload()
  await page.waitForTimeout(500)
  await expect(banner(page)).toBeHidden()
  expect(seen).toEqual([])
})

test('"Allow" loads GA and Contentsquare, then and on later visits', async ({ page }) => {
  const seen = watchAnalytics(page)
  await openPage(page, '/', { consent: 'ask' })
  await banner(page).getByRole('button', { name: 'Allow' }).click()
  await expect(banner(page)).toBeHidden()
  await expect.poll(() => [...new Set(seen)].sort()).toEqual(['t.contentsquare.net', 'www.googletagmanager.com'])

  seen.length = 0
  await page.goto('/r1-series.html')
  await expect.poll(() => [...new Set(seen)].sort()).toEqual(['t.contentsquare.net', 'www.googletagmanager.com'])
  await expect(banner(page)).toBeHidden()
})

test('Cookie settings reopens the banner; withdrawing reloads without analytics', async ({ page }) => {
  const seen = watchAnalytics(page)
  await openPage(page, '/', { consent: 'ask' })
  await banner(page).getByRole('button', { name: 'Allow' }).click()
  await expect.poll(() => seen.length).toBeGreaterThan(0)
  await page.evaluate(() => (document.cookie = '_ga=GA1.1.123; path=/'))

  await page.getByRole('button', { name: 'Cookie settings' }).click()
  await expect(banner(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Analytics cookies' })).toBeFocused()

  seen.length = 0
  await Promise.all([page.waitForEvent('load'), banner(page).getByRole('button', { name: 'No thanks' }).click()])
  await page.waitForTimeout(500)
  expect(seen).toEqual([])
  expect(await page.evaluate(() => document.cookie)).not.toContain('_ga=')
  await expect(banner(page)).toBeHidden()
})

test('a choice over a year old is asked again', async ({ page }) => {
  await page.addInitScript(() => {
    const old = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString()
    localStorage.setItem('deb-consent', JSON.stringify({ analytics: true, at: old }))
  })
  const seen = watchAnalytics(page)
  await openPage(page, '/', { consent: 'ask' })
  await expect(banner(page)).toBeVisible()
  await page.waitForTimeout(500)
  expect(seen).toEqual([])
})

for (const path of ['/pass-plan/', '/login/', '/privacy/']) {
  test(`${path}: no analytics, so no banner and no Cookie settings`, async ({ page }) => {
    const seen = watchAnalytics(page)
    await openPage(page, path, { consent: 'ask' })
    await page.waitForTimeout(500)
    await expect(banner(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Cookie settings' })).toHaveCount(0)
    expect(seen).toEqual([])
  })
}
