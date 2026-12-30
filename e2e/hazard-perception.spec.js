import { expect, test } from '@playwright/test'
import { openPage, signIn } from './pages.js'

/*
 * The hazard perception trial clip. The e2e build lets a test start the clip part-way and
 * speed it up (?t0=<seconds>&speed=<n>), so a run takes seconds, not a minute. The clip's scoring
 * window is 33 to 38 seconds (src/components/theory/hazard/clip-side-road.js).
 */
const PATH = '/theory-test/hazard-perception/'
const tagFor = (name, testInfo) => `hazard-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`

/**
 * Stops the page's clock (Playwright's fake clock, installed before load), so responses land at
 * an exact clip time however busy the machine is; fastForward then runs the clip on.
 */
async function freeze(page) {
  await page.clock.pauseAt(new Date(Date.now() + 1000))
}

/** A response: a click in the middle of the clip. */
async function respond(page) {
  const box = await page.locator('.hazard-stage').boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

test.describe('Hazard perception trial clip', () => {
  test('Start clip waits until the clip has loaded', async ({ page }, testInfo) => {
    // Hold back the three.js scene's script, as on a slow connection.
    let release
    const held = new Promise((resolve) => (release = resolve))
    await page.route('**/_next/static/chunks/**', async (route) => {
      const response = await route.fetch()
      const body = await response.text()
      if (body.includes('WebGLRenderer')) await held
      await route.fulfill({ response, body })
    })
    await signIn(page, tagFor('load', testInfo))
    await openPage(page, PATH)
    const start = page.getByRole('button', { name: /Start clip|Loading the clip/ })
    await expect(start).toBeDisabled()
    await expect(start).toHaveText('Loading the clip…')
    release()
    await expect(start).toBeEnabled()
    await expect(start).toHaveText('Start clip')
  })

  test('signed out: a way to sign in that comes back here, and out of search', async ({ page }) => {
    await openPage(page, PATH)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hazard perception')
    await expect(page.locator('#main')).toContainText('free for members')
    await expect(page.locator('#main').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', /theory-test(%2F|\/)hazard-perception/)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  })

  test('is linked from the theory test, and a click on the instructions screen isn’t counted', async ({ page }, testInfo) => {
    await signIn(page, tagFor('instructions', testInfo))
    await openPage(page, '/theory-test/')
    await expect(page.getByRole('link', { name: 'Try the clip' })).toHaveAttribute('href', PATH)
    // Start inside the window: if the instructions click or the Start click counted, it would score.
    await openPage(page, `${PATH}?t0=33.2&speed=20`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hazard perception')
    await page.locator('.hazard-instructions').click()
    await page.getByRole('button', { name: 'Start clip' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You scored 0 out of 5')
  })

  test('a response in the first part of the window scores 5', async ({ page }, testInfo) => {
    await page.clock.install()
    await signIn(page, tagFor('five', testInfo))
    await openPage(page, `${PATH}?t0=33.2&speed=1`)
    await freeze(page)
    await page.getByRole('button', { name: 'Start clip' }).click()
    await respond(page) // at 33.2 s: the first part of the window
    await expect(page.locator('.hazard-flags li')).toHaveCount(1)
    await page.clock.fastForward(30_000)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('You scored 5 out of 5')
    // The replay's timeline shows the window and the response.
    await expect(page.locator('.hazard-timeline__window')).toHaveCount(1)
    await expect(page.locator('.hazard-timeline__click')).toHaveCount(1)
  })

  test('4 fast clicks score 0: clicked too often', async ({ page }, testInfo) => {
    await page.clock.install()
    await signIn(page, tagFor('often', testInfo))
    await openPage(page, `${PATH}?t0=36&speed=1`)
    await freeze(page)
    await page.getByRole('button', { name: 'Start clip' }).click()
    // 4 responses in a second, inside the window: the pattern rule wins over the window.
    for (let i = 0; i < 4; i++) {
      await respond(page)
      await page.clock.fastForward(250)
    }
    await page.clock.fastForward(30_000)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Clicked too often')
  })

  test('leaving the page mid-clip voids the attempt', async ({ page }, testInfo) => {
    await signIn(page, tagFor('hidden', testInfo))
    await openPage(page, `${PATH}?t0=20&speed=1`)
    await page.getByRole('button', { name: 'Start clip' }).click()
    await expect(page.locator('.hazard-stage')).toHaveAttribute('data-playing', 'true')
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This attempt doesn’t count')
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    })
    await page.getByRole('button', { name: 'Start again' }).click()
    await expect(page.getByRole('button', { name: 'Start clip' })).toBeVisible()
  })
})
