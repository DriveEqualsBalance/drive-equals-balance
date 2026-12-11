import { expect, test } from '@playwright/test'

/*
 * The <head> set from src/lib/page-metadata.js. Public pages need a title, description, canonical
 * URL and a share card whose image exists at 1200×630. Every page gets the theme colour and manifest.
 * Absolute URLs point at the live origin, so files are fetched here by path.
 */
// Head tags don't depend on the viewport: run once, at desktop.
test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'desktop'))

const ORIGIN = 'https://www.driveequalsbalance.com'
const publicPages = [
  { path: '/', canonical: `${ORIGIN}/`, image: '/og/home.jpg', jsonLd: ['Organization', 'Person', 'WebSite'] },
  { path: '/r1-series.html', canonical: `${ORIGIN}/r1-series.html`, image: '/og/r1-series.jpg', jsonLd: ['CreativeWorkSeries'] },
  { path: '/test-plan/', canonical: `${ORIGIN}/test-plan/`, image: '/og/home.jpg', jsonLd: [] },
]
const otherPages = ['/login/', '/signup/', '/privacy/', '/terms/']

const meta = (page, key) =>
  page.locator(`meta[property="${key}"], meta[name="${key}"]`).first().getAttribute('content')

function jpegSize(buf) {
  for (let i = 2; i < buf.length; ) {
    const marker = buf[i + 1]
    if (marker >= 0xc0 && marker <= 0xc2) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) }
    i += 2 + buf.readUInt16BE(i + 2)
  }
}

for (const { path, canonical, image, jsonLd } of publicPages) {
  test(`${path}: title, description, canonical and share card`, async ({ page, request }) => {
    await page.goto(path)
    const title = await page.title()
    const description = await meta(page, 'description')
    expect(title).toMatch(/Drive Equals Balance$/)
    expect(description.length, 'description length').toBeGreaterThan(50)
    expect(description.length, 'description length').toBeLessThanOrEqual(160)

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical)
    expect(await meta(page, 'og:url')).toBe(canonical)
    expect(await meta(page, 'og:title')).toBe(title)
    expect(await meta(page, 'og:description')).toBe(description)
    expect(await meta(page, 'twitter:card')).toBe('summary_large_image')
    expect(await meta(page, 'og:image')).toBe(`${ORIGIN}${image}`)
    expect(await meta(page, 'twitter:image')).toBe(`${ORIGIN}${image}`)
    expect(await meta(page, 'og:image:alt')).toBeTruthy()

    const file = await request.get(image)
    expect(file.headers()['content-type']).toBe('image/jpeg')
    const body = await file.body()
    expect(jpegSize(body)).toEqual({ width: 1200, height: 630 })
    expect(body.length, 'share image under 300 KB').toBeLessThan(300 * 1024)

    const types = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) =>
        scripts.flatMap((s) => {
          const data = JSON.parse(s.textContent)
          return (data['@graph'] || [data]).map((d) => `${data['@context']} ${d['@type']}`)
        }),
      )
    expect(types).toEqual(jsonLd.map((type) => `https://schema.org ${type}`))
  })
}

for (const path of [...publicPages.map((p) => p.path), ...otherPages]) {
  test(`${path}: theme colour and manifest`, async ({ page }) => {
    await page.goto(path)
    expect(await meta(page, 'theme-color')).toBe('#16181b')
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1)
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(publicPages.some((p) => p.path === path) ? 1 : 0)
  })
}

test('the manifest is valid and its icons exist', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ name: 'Drive Equals Balance', start_url: '/', theme_color: '#16181b' })
  const sizes = []
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src)
    expect(response.headers()['content-type'], icon.src).toBe('image/png')
    sizes.push(icon.sizes)
  }
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true)
})
