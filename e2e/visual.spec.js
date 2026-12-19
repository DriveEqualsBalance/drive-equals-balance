import { expect, test } from '@playwright/test'
import { openPage, pages } from './pages.js'

/*
 * Full-page screenshots at 375, 768 and 1440px (one Playwright project per width).
 * YouTube players only load on click, so none are on the page; video thumbnails get a local
 * stand-in (see openPage). Any iframe that does appear is masked. The hero video isn't: under
 * reduced motion it never plays, so it shows its local poster, and a mask would also paint
 * over the hero copy and nav that sit on top of it.
 * Update baselines on purpose with `npm run test:e2e:update`, then review the diff.
 */
for (const { name, path } of pages) {
  test(`${name}: matches the screenshot baseline`, async ({ page }) => {
    await openPage(page, path)
    // Lazy images (video thumbnails) only load near the viewport: load them all first.
    await page.locator('img[loading="lazy"]').evaluateAll((imgs) => imgs.forEach((img) => (img.loading = 'eager')))
    await page.waitForFunction(() => [...document.images].every((img) => img.complete))
    await expect(page).toHaveScreenshot(`${name}.png`, {
      fullPage: true,
      mask: [page.locator('iframe')],
    })
  })
}
