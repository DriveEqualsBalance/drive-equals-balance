import { expect, test } from '@playwright/test'
import { openPage, signIn } from './pages.js'

/*
 * The member nav as first painted, before React loads: each sidebar link is a full page load, so
 * anything React adds afterwards makes the sidebar jump. Here the page's script bundles are
 * blocked, so only the inline sign-in script runs (SiteNav.jsx), as in the moment before hydration.
 */
const tagFor = (name, testInfo) => `alpha-paint-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`

/** Opens a page without its React bundles (its CSS, served from the same folder, still loads). */
async function openUnhydrated(page, path) {
  const scripts = (url) => url.pathname.startsWith('/_next/static/') && url.pathname.endsWith('.js')
  await page.route(scripts, (route) => route.abort())
  await openPage(page, path)
  await page.unroute(scripts)
}

const sidebar = (page) => page.locator('.member-nav__panel')

test.describe('Member nav before hydration', () => {
  test.skip(({ viewport }) => viewport.width < 1024, 'the sidebar is shown from 1024px wide; narrower, it’s behind Menu')

  test('an Alpha member’s items are there in the first paint, once the tab knows', async ({ page }, testInfo) => {
    await signIn(page, tagFor('alpha', testInfo))
    await openPage(page, '/pass-plan/') // learns Alpha, as any earlier page in the tab would
    await expect(sidebar(page).getByRole('link', { name: /Theory test/ })).toBeVisible()

    await openUnhydrated(page, '/pass-plan/')
    await expect(sidebar(page).getByRole('link', { name: /Theory test/ })).toBeVisible()
    await expect(sidebar(page).getByRole('link', { name: /CBT course/ })).toBeVisible()
    // Off the theory pages the topics start closed…
    await expect(sidebar(page).getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()

    // …and on them, open.
    await openUnhydrated(page, '/theory-test/topics/loading/')
    await expect(sidebar(page).getByRole('link', { name: 'Motorcycle loading' })).toBeVisible()
  })

  test('the topics stay as the member left them, from the first paint', async ({ page }, testInfo) => {
    await signIn(page, tagFor('topics', testInfo))
    await openPage(page, '/theory-test/')
    await sidebar(page).getByRole('button', { name: 'Theory test topics' }).click()
    await expect(sidebar(page).getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()

    await openUnhydrated(page, '/theory-test/topics/loading/')
    await expect(sidebar(page).getByRole('link', { name: /Theory test/ })).toBeVisible()
    await expect(sidebar(page).getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()
  })

  test('a member outside the alpha group never sees Alpha items', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/pass-plan/')
    await expect(sidebar(page).getByRole('link', { name: /Module 1 course/ })).toBeVisible()
    await expect(sidebar(page).getByRole('link', { name: /Theory test/ })).toHaveCount(0)

    await openUnhydrated(page, '/pass-plan/')
    await expect(sidebar(page).getByRole('link', { name: /Module 1 course/ })).toBeVisible()
    await expect(sidebar(page).getByRole('link', { name: /Theory test/ })).toBeHidden()
    await expect(sidebar(page).getByRole('link', { name: /CBT course/ })).toBeHidden()
  })
})
