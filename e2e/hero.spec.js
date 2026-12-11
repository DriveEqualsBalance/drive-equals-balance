import { expect, test } from '@playwright/test'
import { openPage } from './pages.js'

/*
 * The hero headline must stay readable over whatever is behind it (plan Phase 3: ≥4.5:1 in every
 * sampled frame). For each sample, the copy is hidden, the area behind the h1 is captured with the
 * scrim in place, and the contrast of --chalk text against the 99th-percentile brightest pixel
 * there is computed (the top 1% allows for a few specks of anti-aliased edge).
 *
 * Home: ten frames of the background video, one per second. Project R1: its photo.
 */
const CHALK = [0xf2, 0xf3, 0xf4]
const MIN_RATIO = 4.5

/** Worst-case contrast of chalk text over the h1's box, read from a screenshot of that box. */
async function headlineContrast(page) {
  const box = await page.locator('.hero__title').boundingBox()
  await page.addStyleTag({ content: '.hero__content, .hero__actions { visibility: hidden !important }' })
  const png = await page.screenshot({ clip: box })
  await page.evaluate(() => document.querySelectorAll('style').forEach((s) => s.textContent.includes('visibility: hidden !important') && s.remove()))
  return page.evaluate(
    async ({ data, chalk }) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const canvas = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const px = ctx.getImageData(0, 0, img.width, img.height).data
      const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
      const values = []
      for (let i = 0; i < px.length; i += 4) values.push(lum(px[i], px[i + 1], px[i + 2]))
      values.sort((a, b) => a - b)
      const bright = values[Math.floor(values.length * 0.99)]
      return (lum(...chalk) + 0.05) / (bright + 0.05)
    },
    { data: png.toString('base64'), chalk: CHALK },
  )
}

test('home: the headline is readable over every sampled video frame', async ({ page }) => {
  await openPage(page, '/')
  await page.evaluate(async () => {
    const video = document.querySelector('video.hero__media')
    video.preload = 'auto'
    video.load()
    await new Promise((resolve) => video.addEventListener('loadeddata', resolve, { once: true }))
    video.pause()
  })
  const results = []
  for (let t = 0; t < 10; t++) {
    await page.evaluate(async (time) => {
      const video = document.querySelector('video.hero__media')
      video.currentTime = time
      await new Promise((resolve) => video.addEventListener('seeked', resolve, { once: true }))
    }, t + 0.5)
    results.push({ t: t + 0.5, ratio: Number((await headlineContrast(page)).toFixed(2)) })
  }
  const failing = results.filter((r) => r.ratio < MIN_RATIO)
  expect(failing, `frames under ${MIN_RATIO}:1 (all: ${JSON.stringify(results)})`).toEqual([])
})

test('Project R1: the headline is readable over the photo', async ({ page }) => {
  await openPage(page, '/r1-series/')
  await page.waitForFunction(() => document.querySelector('img.hero__media').complete)
  expect(await headlineContrast(page)).toBeGreaterThanOrEqual(MIN_RATIO)
})

test('the dashed centre line is the only dashed rule on the site', async ({ page }) => {
  for (const path of ['/', '/r1-series/', '/test-plan/', '/login/']) {
    await openPage(page, path)
    const dashed = await page.evaluate(() =>
      [...document.querySelectorAll('*')].flatMap((el) =>
        [null, '::before', '::after']
          .filter((pseudo) => {
            const style = getComputedStyle(el, pseudo)
            // A rule: exactly one dashed side. Dashed boxes (upload drop zone, placeholders) are a different motif.
            return ['Top', 'Right', 'Bottom', 'Left'].filter((side) => style[`border${side}Style`] === 'dashed').length === 1
          })
          .map((pseudo) => `${el.className || el.tagName}${pseudo || ''}`),
      ),
    )
    const allowed = dashed.filter((name) => !name.startsWith('hero__title'))
    expect(allowed, `dashed rules on ${path}`).toEqual([])
  }
})
