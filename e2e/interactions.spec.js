import { expect, test } from '@playwright/test'
import { openPage } from './pages.js'

test.describe('hero video toggle', () => {
  test('stays paused under reduced motion until the visitor presses play', async ({ page }) => {
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Pause background video' })
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(await page.locator('.hero-background').evaluate((v) => v.paused)).toBe(true)

    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })

  test('plays by default when motion is allowed, and the visitor can pause it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Pause background video' })
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => page.locator('.hero-background').evaluate((v) => v.paused)).toBe(true)
  })
})

test.describe('mobile menu', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'the menu toggle only shows below 769px')
  })

  test('Escape closes the menu and returns focus to the toggle', async ({ page }) => {
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Menu' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await page.getByRole('navigation', { name: 'Site' }).getByRole('link').first().focus()
    await page.keyboard.press('Escape')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).toBeFocused()
  })

  test('widening past the mobile breakpoint closes the menu', async ({ page }) => {
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Menu' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')

    // Hidden at this width, so it drops out of role queries; find it by class.
    const hiddenToggle = page.locator('.site-nav__toggle')
    await page.setViewportSize({ width: 1024, height: 812 })
    await expect(hiddenToggle).toBeHidden()
    await expect(hiddenToggle).toHaveAttribute('aria-expanded', 'false')

    await page.setViewportSize({ width: 375, height: 812 })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})
