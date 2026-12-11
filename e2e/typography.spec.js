import { expect, test } from '@playwright/test'
import { openPage } from './pages.js'

/*
 * Text must follow the reader's browser font-size setting (WCAG 1.4.4), so no font size may be
 * fixed in px. Raises Chromium's default from 16px to 20px and checks the root, body copy and
 * headings all grow by the same 1.25×.
 */
const sizes = (page) =>
  page.evaluate(() => {
    const px = (sel) => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize)
    return { root: px('html'), body: px('.mission__body p'), h1: px('h1'), h2: px('#mission h2') }
  })

test('text scales with the browser default font size', async ({ page }) => {
  await openPage(page, '/')
  const base = await sizes(page)

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: 20, fixed: 16 } })
  await page.reload()
  const larger = await sizes(page)

  for (const key of Object.keys(base)) {
    expect(larger[key], `${key} grows with the default size`).toBeCloseTo(base[key] * 1.25, 0)
  }
})
