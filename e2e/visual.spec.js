import { expect, test } from '@playwright/test'
import { openPage, pages } from './pages.js'

/*
 * Full-page screenshots at 375, 768 and 1440px (one Playwright project per width).
 * YouTube embeds are masked (they're blocked offline anyway). The hero video isn't: under
 * reduced motion it never plays, so it shows its local poster, and a mask would also paint
 * over the hero copy and nav that sit on top of it.
 * Update baselines on purpose with `npm run test:e2e:update`, then review the diff.
 */
for (const { name, path } of pages) {
  test(`${name}: matches the screenshot baseline`, async ({ page }) => {
    await openPage(page, path)
    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage: true,
      mask: [page.locator('iframe')],
    })
  })
}
