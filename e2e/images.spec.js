import { expect, test } from '@playwright/test'
import { openPage } from './pages.js'

/*
 * The R1 cover (src/assets/r1-cover.jpg, 1522×702) goes through next/image: AVIF at the size the
 * layout needs, never the original JPEG. On /r1-series/ it is the LCP image, so it is preloaded.
 */
async function coverRequests(page, path) {
  const seen = []
  page.on('response', async (response) => {
    const url = response.url()
    if (url.includes('r1-cover')) {
      const body = await response.body().catch(() => Buffer.alloc(0))
      seen.push({ url, type: response.headers()['content-type'], bytes: body.length })
    }
  })
  await openPage(page, path)
  await page.locator('img[src*="r1-cover"], img[srcset*="r1-cover"]').evaluateAll((imgs) => imgs.forEach((img) => (img.loading = 'eager')))
  await page.waitForFunction(() => [...document.images].every((img) => img.complete))
  await page.waitForTimeout(200)
  return seen
}

for (const path of ['/r1-series/', '/']) {
  test(`${path}: the R1 cover arrives as AVIF, ≤120 KB, never the original JPEG`, async ({ page }) => {
    const seen = await coverRequests(page, path)
    expect(seen.length, 'cover requested').toBeGreaterThan(0)
    for (const { url, type, bytes } of seen) {
      expect(url, 'through the image optimiser').toContain('/_next/image')
      expect(type).toBe('image/avif')
      expect(bytes, `${url} size`).toBeLessThanOrEqual(120 * 1024)
    }
  })
}

test('/r1-series/: the hero image is preloaded at high priority', async ({ page }) => {
  await openPage(page, '/r1-series/')
  const preload = page.locator('link[rel="preload"][as="image"][imagesrcset*="r1-cover"]')
  await expect(preload).toHaveCount(1)
  await expect(preload).toHaveAttribute('fetchpriority', 'high')
})
