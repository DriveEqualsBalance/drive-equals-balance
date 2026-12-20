import { expect, test } from '@playwright/test'
import { fakeYouTube } from './fake-youtube.js'
import { mockCalls, openPage, signIn } from './pages.js'

/** Retest path, Module 1: a serious fault on the U-turn, then build the plan. */
async function buildPlan(page) {
  await page.getByRole('button', { name: /I’ve done a test before/ }).click()
  await page.getByRole('checkbox', { name: 'Serious fault for U-turn' }).check()
  await page.getByRole('button', { name: 'Build my pass plan' }).click()
}

test.describe('Pass Plan and accounts', () => {
  test('signed out: the built plan waits behind Sign up and Sign in', async ({ page }) => {
    await openPage(page, '/pass-plan/')
    await buildPlan(page)

    const results = page.locator('#skill-results')
    await expect(results.getByRole('heading', { name: 'Your Module 1 pass plan is ready' })).toBeFocused()
    await expect(results.getByText('1 area to work on.')).toBeVisible()
    const next = `/login/?next=${encodeURIComponent('/pass-plan/#skill-results')}`
    await expect(results.getByRole('link', { name: 'Sign up free' })).toHaveAttribute('href', next)
    await expect(results.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', next)
    await expect(results.getByText('What the examiner is looking for')).toHaveCount(0)
    await expect(results.getByRole('checkbox', { name: /Watched/ })).toHaveCount(0)
  })

  test('signed in: a video counts once it is watched to the end here, and comes back on another device', async ({ page, browser, request }, testInfo) => {
    const tag = `pp-ticks-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`
    const token = await signIn(page, tag)
    await page.clock.install()
    await openPage(page, '/pass-plan/')
    await fakeYouTube(page)
    await buildPlan(page)

    const results = page.locator('#skill-results')
    await expect(results.getByRole('heading', { name: 'Your Module 1 pass plan' })).toBeFocused()
    const progress = results.locator('.plan-progress')
    await expect(progress).toContainText('Videos: 0 of 1 watched')
    await expect(results.getByRole('checkbox')).toHaveCount(0)

    // Play it on the site, a few seconds in, then close: progress saved, not counted yet.
    const card = results.getByRole('button', { name: /Master the U-turn in 5 minutes/ })
    await card.click()
    const player = page.getByRole('dialog', { name: 'Master the U-turn in 5 minutes' })
    await expect(player.locator('iframe[data-fake-youtube="f2rfOIckHlA"]')).toBeAttached()
    await page.clock.runFor(4000)
    await expect(player.getByRole('status')).toContainText('of 0:10. Watch to the end to tick it off.')
    await player.getByRole('button', { name: 'Close' }).click()
    await expect(results).toContainText(/Watched 0:0\d of 0:10/)
    await expect(progress).toContainText('Videos: 0 of 1 watched')

    // Skipping to the end doesn't count.
    await card.click()
    await expect(player.locator('iframe[data-fake-youtube]')).toBeAttached()
    await page.evaluate(() => window.__yt.seek(9))
    await page.clock.runFor(3000)
    await expect(player.getByRole('status')).not.toContainText('Watched. It’s ticked off')
    await player.getByRole('button', { name: 'Close' }).click()
    await expect(progress).toContainText('Videos: 0 of 1 watched')

    // Reopened, it carries on from where they'd got to (just before), and playing to the end counts.
    await card.click()
    await expect(player.locator('iframe[data-fake-youtube]')).toBeAttached()
    const start = await page.evaluate(() => window.__yt.options.playerVars.start)
    expect(start).toBeGreaterThan(0)
    await page.clock.runFor(12000)
    await expect(player.getByRole('status')).toHaveText('Watched. It’s ticked off in your plan.')
    await player.getByRole('button', { name: 'Close' }).click()
    await expect(progress).toContainText('Videos: 1 of 1 watched')
    await expect(results.getByText('Watched', { exact: true })).toBeVisible()
    await page.clock.runFor(2000)
    await expect(progress.getByRole('status')).toHaveText('Saved to your account.')

    const puts = (await mockCalls(request, token)).passPlan ?? []
    const last = puts.at(-1)?.state
    expect(last?.built).toMatchObject({ path: 'retest', module: 'mod1' })
    expect(last?.done).toContain('v:f2rfOIckHlA:0')
    expect(last?.watch['v:f2rfOIckHlA:0']).toEqual({ at: 10, len: 10 })

    // A fresh browser (no localStorage) with the same account opens the same plan and progress.
    const other = await browser.newContext()
    const second = await other.newPage()
    await signIn(second, tag)
    await openPage(second, '/pass-plan/')
    const again = second.locator('#skill-results')
    await expect(again.getByRole('heading', { name: 'Your Module 1 pass plan' })).toBeVisible()
    await expect(again.locator('.plan-progress')).toContainText('Videos: 1 of 1 watched')
    await other.close()
  })

  test('the form is collapsed on returning to a built plan, and opens to edit it', async ({ page }, testInfo) => {
    await signIn(page, `pp-collapse-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await openPage(page, '/pass-plan/')
    await buildPlan(page)
    const form = page.locator('#report-form')
    await expect(form).toBeVisible() // still open on the visit that built it
    await expect(page.locator('.plan-progress').getByRole('status')).toHaveText('Saved to your account.')

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Your Module 1 pass plan' })).toBeVisible()
    await expect(form).toHaveCount(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(0) // not stranded at the old position
    await expect(page.getByText('Module 1: retest')).toBeVisible()

    await page.locator('#open-form').click()
    await expect(form).toBeVisible()
    await expect(page.locator('#open-form')).toHaveCount(0)
    await expect(page.locator('#report-checklist :focus')).toHaveCount(1)
    await expect(page.getByRole('checkbox', { name: 'Serious fault for U-turn' })).toBeChecked()
  })

  test('each area has its own page, with the video in place and links to the next area', async ({ page }, testInfo) => {
    await signIn(page, `pp-step-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await page.clock.install()
    await openPage(page, '/pass-plan/')
    await fakeYouTube(page)
    await page.getByRole('button', { name: /I’ve done a test before/ }).click()
    await page.getByRole('checkbox', { name: 'Serious fault for U-turn' }).check()
    await page.getByRole('checkbox', { name: 'Serious fault for Slow ride' }).check()
    await page.getByRole('button', { name: 'Build my pass plan' }).click()

    const open = page.getByRole('link', { name: /^Open full page/ })
    await expect(open).toHaveCount(2)
    await open.first().click()
    await expect(page.getByText('Module 1 · Area 1 of 2')).toBeVisible()
    const title = await page.getByRole('heading', { level: 1 }).textContent()

    const next = page.getByRole('link', { name: /^Next: / })
    await next.click()
    await expect(page.getByText('Module 1 · Area 2 of 2')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(title)
    await expect(page.getByRole('link', { name: 'Back to my pass plan' })).toBeVisible()

    // The video plays in the page (no overlay) and counts once it's watched to the end.
    await page.goto('/pass-plan/m1-u-turn/')
    await page.getByRole('button', { name: /Master the U-turn in 5 minutes/ }).click()
    await expect(page.locator('main iframe[data-fake-youtube="f2rfOIckHlA"]')).toBeAttached()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.clock.runFor(12000)
    await expect(page.locator('.video-dialog__progress')).toHaveText('Watched. It’s ticked off in your plan.')
    await expect(page.locator('.plan-step__meta')).toContainText(/^Serious1 of \d done$/)
  })

  test('an area page without a plan, or signed out, says what to do', async ({ page, browser }, testInfo) => {
    await openPage(page, '/pass-plan/m1-u-turn/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('We couldn’t find your pass plan')
    await expect(page.locator('main').getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `/login/?next=${encodeURIComponent('/pass-plan/m1-u-turn/')}`
    )
    expect((await page.request.get('/pass-plan/not-an-area/')).status()).toBe(404)

    const other = await browser.newContext()
    const member = await other.newPage()
    await signIn(member, `pp-nostep-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await openPage(member, '/pass-plan/')
    await buildPlan(member)
    await member.goto('/pass-plan/m1-slow-ride/')
    await expect(member.getByRole('heading', { level: 1 })).toHaveText('This area isn’t in your pass plan')
    await other.close()
  })

  test('signed in: guidance counts as read once its excerpt is opened', async ({ page }, testInfo) => {
    await signIn(page, `pp-read-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await openPage(page, '/pass-plan/')
    await buildPlan(page)
    const results = page.locator('#skill-results')
    const progress = results.locator('.plan-progress')
    await expect(progress).toContainText('Guidance: 0 of 3 read')
    await results.locator('.plan-source__link').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(progress).toContainText('Guidance: 1 of 3 read')
    await expect(results.locator('.plan-source').first()).toContainText('Read')
  })

  test('the members area shows the plan as a doughnut, with what to do next', async ({ page }, testInfo) => {
    await signIn(page, `pp-members-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await openPage(page, '/pass-plan/')
    await buildPlan(page)
    const results = page.locator('#skill-results')
    await results.locator('.plan-source__link').first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(results.locator('.plan-progress').getByRole('status')).toHaveText('Saved to your account.')

    await openPage(page, '/members/')
    const summary = page.getByRole('region', { name: 'Your Module 1 pass plan' })
    // The U-turn item has one video and three guidance links: 1 of 4 done.
    await expect(summary.getByRole('img', { name: '25% of your pass plan done' })).toBeVisible()
    await expect(summary).toContainText('1 area to work on · built today from your test report')
    await expect(summary.getByRole('listitem').filter({ hasText: 'Videos' })).toContainText('0/1 watched')
    await expect(summary.getByRole('listitem').filter({ hasText: 'Guidance' })).toContainText('1/3 read')
    await expect(summary.getByRole('heading', { level: 3 })).toHaveText('Watch “Master the U-turn in 5 minutes”')
    await expect(summary.getByRole('link', { name: 'Watch now' })).toHaveAttribute('href', '/pass-plan/#watch-m1-u-turn')
    await expect(summary.getByRole('link', { name: 'Continue my pass plan' })).toHaveAttribute(
      'href',
      '/pass-plan/#skill-results'
    )

    // Each area, with its own count, links to that area of the plan.
    const areas = page.getByRole('region', { name: 'Your areas' })
    await expect(areas.getByRole('link', { name: /U-turn/ })).toHaveAttribute('href', '/pass-plan/m1-u-turn/')
    await expect(areas.getByRole('link', { name: /U-turn/ })).toContainText('1 of 4')

    // The lesson prompt, what a pass needs, and the member lessons below.
    await expect(page.getByRole('heading', { name: 'Finding u-turn hard?' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'What a Module 1 pass needs' })).toContainText('Up to 5 riding faults')
    await expect(page.getByRole('region', { name: 'More Module 1 videos' }).getByRole('listitem').first()).toBeVisible()
    await expect(page.getByRole('region', { name: 'From Drive Equals Balance' }).locator('.content-card').first()).toBeVisible()

    // "Watch now" plays it on the Pass Plan page, in the on-site player: nothing opens on YouTube.
    await fakeYouTube(page)
    await summary.getByRole('link', { name: 'Watch now' }).click()
    await expect(page).toHaveURL(/\/pass-plan\/#watch-m1-u-turn$/)
    await expect(page.getByRole('dialog', { name: 'Master the U-turn in 5 minutes' })).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

    // The area link lands on that area.
    await openPage(page, '/members/')
    await page.getByRole('region', { name: 'Your areas' }).getByRole('link', { name: /U-turn/ }).click()
    await expect(page).toHaveURL(/\/pass-plan\/m1-u-turn\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('U-turn')
    // And back to its place in the list.
    await page.getByRole('link', { name: 'All areas' }).click()
    await expect(page.locator('#plan-m1-u-turn')).toBeFocused()
  })

  test('the members area’s "Read now" opens the guidance on the Pass Plan page and counts it', async ({ page }, testInfo) => {
    await signIn(page, `pp-readnow-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await page.clock.install()
    await openPage(page, '/pass-plan/')
    await fakeYouTube(page)
    await buildPlan(page)
    // Watch the video to the end, so the guidance is next.
    const results = page.locator('#skill-results')
    await results.getByRole('button', { name: /Master the U-turn in 5 minutes/ }).click()
    const player = page.getByRole('dialog', { name: 'Master the U-turn in 5 minutes' })
    await expect(player.locator('iframe[data-fake-youtube]')).toBeAttached()
    await page.clock.runFor(12000)
    await expect(player.getByRole('status')).toHaveText('Watched. It’s ticked off in your plan.')
    await player.getByRole('button', { name: 'Close' }).click()
    await page.clock.runFor(2000)
    await expect(results.locator('.plan-progress').getByRole('status')).toHaveText('Saved to your account.')

    await openPage(page, '/members/')
    const summary = page.getByRole('region', { name: 'Your Module 1 pass plan' })
    await expect(summary.getByRole('heading', { level: 3 })).toHaveText('Read DT1 examiner guidance: Mod 1: U-turn')
    await summary.getByRole('link', { name: 'Read now' }).click()
    await expect(page).toHaveURL(/\/pass-plan\/#read-m1-u-turn-\d+$/)
    const dialog = page.getByRole('dialog', { name: 'Mod 1: U-turn' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(results.locator('.plan-progress')).toContainText('Guidance: 1 of 3 read')
  })

  test('the members area counts down to the test date', async ({ page }, testInfo) => {
    await signIn(page, `pp-date-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await openPage(page, '/pass-plan/')
    await buildPlan(page)
    await expect(page.locator('#skill-results .plan-progress').getByRole('status')).toHaveText('Saved to your account.')

    await openPage(page, '/members/')
    const card = page.getByRole('region', { name: 'Your test date' })
    await expect(card.getByRole('heading', { name: 'When’s your test?' })).toBeVisible()
    const inTwoWeeks = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    const date = `${inTwoWeeks.getFullYear()}-${String(inTwoWeeks.getMonth() + 1).padStart(2, '0')}-${String(inTwoWeeks.getDate()).padStart(2, '0')}`
    await card.getByLabel('Test date').fill(date)
    await card.getByRole('button', { name: 'Save' }).click()
    await expect(card).toContainText('14 days to go')
    // 4 things left over 2 weeks.
    await expect(card).toContainText('About 2 things a week finishes your plan in time.')

    await page.reload()
    await expect(page.getByRole('region', { name: 'Your test date' })).toContainText('14 days to go')
  })
})
