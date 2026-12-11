import { expect, test } from '@playwright/test'
import { openPage, pages } from './pages.js'

for (const { name, path } of pages) {
  test(`${name}: renders with a skip link, one h1 and a main landmark`, async ({ page }) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))

    const response = await openPage(page, path)
    expect(response.status()).toBe(200)
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('main#main')).toHaveCount(1)

    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to content' })
    await expect(skip).toBeFocused()
    await skip.press('Enter')
    await expect(page.locator('main#main')).toBeFocused()

    expect(errors).toEqual([])
  })
}
