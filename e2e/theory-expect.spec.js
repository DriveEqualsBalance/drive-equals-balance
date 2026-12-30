import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openPage, signIn } from './pages.js'

/* What to expect in the real theory test: a page of facts from GOV.UK, in our words. */
const tagFor = (name, testInfo) => `expect-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`
const PATH = '/theory-test/what-to-expect/'

test.describe('What to expect in the theory test', () => {
  test('signed out: a way to sign in that comes back here, and out of search', async ({ page }) => {
    await openPage(page, PATH)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What to expect in the theory test')
    await expect(page.locator('#main')).toContainText('free for members')
    await expect(page.locator('#main').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', /theory-test(%2F|\/)what-to-expect/)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  })

  test('explains both parts, the pass marks and the result, and is in the sidebar', async ({ page }, testInfo) => {
    await signIn(page, tagFor('page', testInfo))
    await openPage(page, PATH)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What to expect in the theory test')
    for (const name of ['Booking', 'On the day', 'Part 1: multiple-choice questions', 'Part 2: hazard perception', 'Your result', 'Help you can ask for', 'How our practice differs']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
    }
    await expect(page.getByText('To pass: 43 of 50.')).toBeVisible()
    await expect(page.getByText('To pass: 44 of 75.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Our practice test' })).toHaveAttribute('href', /\/theory-test\/practice\/$/)

    const toggle = page.locator('.member-nav__toggle')
    if (await toggle.isVisible()) await toggle.click()
    const nav = page.getByRole('navigation', { name: 'Member' })
    await expect(nav.getByRole('link', { name: 'What to expect' })).toHaveAttribute('aria-current', 'page')

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
  })
})
