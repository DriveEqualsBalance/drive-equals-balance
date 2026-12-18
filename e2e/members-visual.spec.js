import { expect, test } from '@playwright/test'
import { memberPages, openPage, signIn } from './pages.js'

/*
 * Full-page screenshots of the signed-in member pages, served by the mock API
 * (e2e/mock-api.mjs). Same rules as visual.spec.js.
 */
for (const { name, path, open, session } of memberPages) {
  test(`${name}: matches the screenshot baseline`, async ({ page }) => {
    await signIn(page, session)
    await openPage(page, path)
    await expect(page).toHaveURL(new RegExp(`${path.replace(/[/.]/g, '\\$&')}$`))
    if (open) await open(page)
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: !open })
  })
}
