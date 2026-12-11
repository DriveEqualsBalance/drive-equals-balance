import { expect, test } from '@playwright/test'
import { openPage } from './pages.js'

/*
 * Performance budget (docs/design-system-plan.md, Phase 3). Runs on the mobile project only:
 * phones are where the budget bites. `npm run test:budget`; CI runs it on every push.
 *
 * - Weight: bytes on the wire from this site, by type, with motion allowed (the worst case: the
 *   hero video plays). Third parties are blocked by openPage and analytics wait for consent, so
 *   they aren't counted; YouTube thumbnails come from YouTube.
 * - Timing: LCP, CLS and INP on a throttled connection and CPU, matching Lighthouse's mobile
 *   preset (150 ms RTT, 1.6 Mbps down, 750 kbps up, CPU 4× slower).
 */
const KB = 1024
const PAGE_BUDGET = {
  total: 1536 * KB, // the plan's 1.5 MB, without the hero video (see VIDEO_BUDGET)
  Script: 200 * KB,
  Stylesheet: 30 * KB,
  Font: 25 * KB,
  Image: 400 * KB,
}
// The home hero video is counted on its own until it's re-encoded small enough to fit the page
// budget (DESIGN.md §5.1: ≤3 MB). It never downloads with reduced motion or data saver on.
const VIDEO_BUDGET = 3 * 1024 * KB
const LCP_MS = 2500
const CLS = 0.05
const INP_MS = 200

const pages = [
  { path: '/', interact: [openMenu] },
  { path: '/r1-series.html', interact: [openMenu] },
  { path: '/test-plan/', interact: [openMenu, useStepper] },
  { path: '/login/', interact: [openMenu] },
]

async function openMenu(page) {
  const menu = page.getByRole('button', { name: 'Menu' })
  await menu.click()
  await menu.click()
}

async function useStepper(page) {
  const more = page.getByRole('button', { name: 'More riding faults for Slalom' })
  for (let i = 0; i < 3; i++) await more.click()
  await page.getByRole('checkbox', { name: 'Serious fault for U-turn' }).check()
  await page.getByRole('button', { name: 'Build my practice plan' }).click()
}

test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'mobile', 'budget runs at phone size'))

for (const { path, interact } of pages) {
  test.describe(path, () => {
    test.use({ reducedMotion: 'no-preference' })

    test('page weight is within budget', async ({ page }) => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      const responses = new Map()
      const bytes = {}
      let video = 0
      cdp.on('Network.responseReceived', ({ requestId, type, response }) => responses.set(requestId, { type, url: response.url }))
      cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
        const response = responses.get(requestId)
        if (!response || new URL(response.url).hostname !== 'localhost') return
        if (response.url.includes('hero-background')) video += encodedDataLength
        else bytes[response.type] = (bytes[response.type] || 0) + encodedDataLength
      })

      await openPage(page, path)
      // Scroll through so lazy images load, then let the hero video finish.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y)
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
        window.scrollTo(0, 0)
      })
      await page.waitForLoadState('networkidle')

      const total = Object.values(bytes).reduce((sum, n) => sum + n, 0)
      const report = Object.fromEntries(Object.entries({ total, ...bytes, video }).map(([k, v]) => [k, `${Math.round(v / KB)} KB`]))
      test.info().annotations.push({ type: 'weight', description: JSON.stringify(report) })

      expect(total, `total ${JSON.stringify(report)}`).toBeLessThanOrEqual(PAGE_BUDGET.total)
      for (const type of ['Script', 'Stylesheet', 'Font', 'Image']) {
        expect(bytes[type] || 0, `${type} ${JSON.stringify(report)}`).toBeLessThanOrEqual(PAGE_BUDGET[type])
      }
      expect(video, 'hero video').toBeLessThanOrEqual(VIDEO_BUDGET)
    })

    test('LCP, CLS and INP are within budget on a throttled phone', async ({ page }) => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 150,
        downloadThroughput: (1638.4 * 1024) / 8,
        uploadThroughput: (750 * 1024) / 8,
      })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await page.addInitScript(() => {
        window.__perf = { lcp: 0, cls: 0, inp: 0 }
        const observe = (type, onEntry, options = {}) =>
          new PerformanceObserver((list) => list.getEntries().forEach(onEntry)).observe({ type, buffered: true, ...options })
        observe('largest-contentful-paint', (e) => (window.__perf.lcp = e.startTime))
        observe('layout-shift', (e) => {
          if (!e.hadRecentInput) window.__perf.cls += e.value
        })
        observe('event', (e) => {
          if (e.interactionId) window.__perf.inp = Math.max(window.__perf.inp, e.duration)
        }, { durationThreshold: 16 })
      })

      await openPage(page, path)
      await page.waitForTimeout(1000)
      const lcp = await page.evaluate(() => window.__perf.lcp)
      for (const step of interact) await step(page)
      await page.waitForTimeout(500)
      const { cls, inp } = await page.evaluate(() => window.__perf)

      const report = { lcp: Math.round(lcp), cls: Number(cls.toFixed(3)), inp: Math.round(inp) }
      test.info().annotations.push({ type: 'timing', description: JSON.stringify(report) })
      expect(lcp, `LCP ${JSON.stringify(report)}`).toBeGreaterThan(0)
      expect(lcp, `LCP ${JSON.stringify(report)}`).toBeLessThanOrEqual(LCP_MS)
      expect(cls, `CLS ${JSON.stringify(report)}`).toBeLessThanOrEqual(CLS)
      expect(inp, `INP ${JSON.stringify(report)}`).toBeLessThanOrEqual(INP_MS)
    })
  })
}
