import { expect, test } from '@playwright/test'
import { openPage } from './pages.js'

/*
 * Text must follow the reader's browser font-size setting (WCAG 1.4.4), so no font size may be
 * fixed in px. Raises Chromium's default from 16px to 20px. The root grows by exactly 1.25×.
 * Body copy and headings use the fluid scale (clamp(rem, rem + vw, rem)): the rem parts follow
 * the setting and the vw part follows the window, so they grow by less than 1.25× between the
 * caps, but they must still grow clearly (at least 10%), never stay put.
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

  expect(larger.root, 'root follows the default size').toBeCloseTo(base.root * 1.25, 0)
  for (const key of ['body', 'h1', 'h2']) {
    expect(larger[key] / base[key], `${key} grows with the default size`).toBeGreaterThanOrEqual(1.1)
  }
})
