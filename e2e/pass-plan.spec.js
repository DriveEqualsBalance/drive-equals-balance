import { expect, test } from '@playwright/test'
import { fakeYouTube } from './fake-youtube.js'
import { mockCalls, openPage, signIn } from './pages.js'

/** Retest path, Module 1: a serious fault on the U-turn, then build the plan. */
async function buildPlan(page) {
  await page.getByRole('button', { name: /I’ve done a test before/ }).click()
  await page.getByRole('checkbox', { name: 'Serious fault for U-turn' }).check()
  await page.getByRole('button', { name: 'Build my pass plan' }).click()
}

/**
 * Loads /pass-plan/ with a hash the planner acts on (#watch-…, #read-…), as the members area's links
 * do. A fresh load: from /pass-plan/ itself, only the hash would change and nothing would open.
 */
async function openWithHash(page, hash) {
  await page.goto('about:blank')
  await page.goto(`/pass-plan/${hash}`)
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

    // Play it on the site (as the members area's "Watch now" does), a few seconds in, then close:
    // progress saved, not counted yet.
    await openWithHash(page, '#watch-m1-u-turn')
    const player = page.getByRole('dialog', { name: 'Master the U-turn in 5 minutes' })
    await expect(player.locator('iframe[data-fake-youtube="f2rfOIckHlA"]')).toBeAttached()
    await page.clock.runFor(4000)
    await expect(player.getByRole('status')).toContainText('of 0:10. Watch to the end to tick it off.')
    await player.getByRole('button', { name: 'Close' }).click()
    await expect(progress).toContainText('Videos: 0 of 1 watched')

    // Skipping to the end doesn't count.
    await page.reload()
    await expect(player.locator('iframe[data-fake-youtube]')).toBeAttached()
    await page.evaluate(() => window.__yt.seek(9))
    await page.clock.runFor(3000)
    await expect(player.getByRole('status')).not.toContainText('Watched. It’s ticked off')
    await player.getByRole('button', { name: 'Close' }).click()
    await expect(progress).toContainText('Videos: 0 of 1 watched')

    // Reopened, it carries on from where they'd got to (just before), and playing to the end counts.
    await page.reload()
    await expect(player.locator('iframe[data-fake-youtube]')).toBeAttached()
    const start = await page.evaluate(() => window.__yt.options.playerVars.start)
    expect(start).toBeGreaterThan(0)
    await page.clock.runFor(12000)
    await expect(player.getByRole('status')).toHaveText('Watched. It’s ticked off in your plan.')
    await player.getByRole('button', { name: 'Close' }).click()
    await expect(progress).toContainText('Videos: 1 of 1 watched')
    await expect(results.locator('#plan-m1-u-turn')).toContainText('1 of 5 done')
    await page.clock.runFor(2000)
    await expect(progress.getByRole('status')).toHaveText('Saved to your account.')

    const puts = (await mockCalls(request, token)).passPlan ?? []
    const last = puts.at(-1)?.state
    expect(last?.built).toMatchObject({ path: 'retest', module: 'mod1' })
    expect(last?.done).toContain('v:f2rfOIckHlA:0')
    // Watched to the end: the last report can land a second short of it, which still counts (finishSlack).
    expect(last?.watch['v:f2rfOIckHlA:0']).toMatchObject({ len: 10 })
    expect(last?.watch['v:f2rfOIckHlA:0'].at).toBeGreaterThanOrEqual(7)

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
    // Their plan is the page now: the tool's pitch steps aside, and "Edit my faults" appears once.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pass Plan Beta')
    await expect(page.getByText('Copy the faults from your Module 1 or Module 2 report')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Edit my faults' })).toHaveCount(1)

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

    // The list is a numbered index: one link per area, with its badges and how much is done.
    const results = page.locator('#skill-results')
    const rows = results.locator('.plan-row__link')
    await expect(rows).toHaveCount(2)
    await expect(results.locator('#plan-m1-u-turn')).toHaveAttribute('href', '/pass-plan/m1-u-turn/')
    await expect(results.locator('#plan-m1-u-turn')).toContainText(/U-turn\s*Serious\s*0 of 5 done/)
    await expect(results.getByText('What the examiner is looking for')).toHaveCount(0)
    await expect(results).toContainText('Between you and a pass: 2 serious faults.')
    // "Start" goes to the first area's page.
    const start = results.getByRole('link', { name: /^Start with / })
    await expect(start).toHaveAttribute('href', await rows.first().getAttribute('href'))
    await start.click()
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
    await expect(progress).toContainText('0% done')

    await page.goto('/pass-plan/m1-u-turn/')
    const link = page.locator('.plan-source__link').first()
    await link.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    // Reading it here is the point: "Done" leads, gov.uk is a link.
    await expect(dialog.getByRole('link', { name: /Read it on gov.uk/ })).toBeVisible()
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toBeHidden()
    await expect(link).toBeFocused()
    await expect(page.locator('.plan-source').first()).toContainText('Read')
    await expect(page.locator('.plan-step__meta')).toContainText('1 of 5 done')

    // Back on the list: counted, and the next thing to do is a "Carry on".
    await page.getByRole('link', { name: 'All areas' }).click()
    await expect(page.locator('#plan-m1-u-turn')).toBeFocused()
    await expect(progress).toContainText('Guidance: 1 of 3 read')
    await expect(progress).toContainText('17% done')
    await expect(results.locator('#plan-m1-u-turn')).toContainText('1 of 5 done')
    await expect(results.getByRole('link', { name: 'Carry on with U-turn' })).toBeVisible()
  })

  test('the members area shows the plan as a doughnut, with what to do next', async ({ page }, testInfo) => {
    await signIn(page, `pp-members-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await openPage(page, '/pass-plan/')
    await buildPlan(page)
    await expect(page.locator('#skill-results .plan-progress').getByRole('status')).toHaveText('Saved to your account.')
    await page.goto('/pass-plan/m1-u-turn/')
    // The save with the guidance ticked (the page's own load can save first).
    const saved = page.waitForResponse(
      (r) => r.url().includes('/api/pass-plan') && r.request().method() === 'PUT' && /"g:/.test(r.request().postData() ?? '')
    )
    await page.locator('.plan-source__link').first().click()
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await saved

    await openPage(page, '/members/')
    const summary = page.getByRole('region', { name: 'Your Module 1 pass plan' })
    // The U-turn item has one video, three guidance links and a quiz, and the plan a final quiz: 1 of 6 done.
    await expect(summary.getByRole('img', { name: '17% of your pass plan done' })).toBeVisible()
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
    await expect(areas.getByRole('link', { name: /U-turn/ })).toContainText('1 of 5')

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
    await openWithHash(page, '#watch-m1-u-turn')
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

  test('quizzes: an area’s quiz unlocks once its video and guidance are done, and the final quiz once every quiz is passed', async ({ page, request }, testInfo) => {
    const token = await signIn(page, `pp-quiz-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`)
    await page.clock.install()
    await openPage(page, '/pass-plan/')
    await fakeYouTube(page)
    await buildPlan(page)
    const results = page.locator('#skill-results')
    await expect(results.locator('.plan-progress')).toContainText('Quizzes: 0 of 2 passed')

    // Locked to begin with: the quiz page says what's left, and so does the area page.
    await page.goto('/pass-plan/m1-u-turn/quiz/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quiz: U-turn')
    await expect(page.locator('.quiz--locked')).toContainText('Finish this area first')
    await expect(page.locator('.quiz__todo li')).toHaveCount(4)
    await expect(page.getByRole('button', { name: /Start the quiz/ })).toHaveCount(0)
    await page.goto('/pass-plan/final-quiz/')
    await expect(page.locator('.quiz--locked')).toContainText('U-turn (0 of 5 done)')

    // Watch the video and open each guidance page.
    await openWithHash(page, '#watch-m1-u-turn')
    const player = page.getByRole('dialog', { name: 'Master the U-turn in 5 minutes' })
    await expect(player.locator('iframe[data-fake-youtube]')).toBeAttached()
    await page.clock.runFor(12000)
    await expect(player.getByRole('status')).toHaveText('Watched. It’s ticked off in your plan.')
    await player.getByRole('button', { name: 'Close' }).click()
    await page.goto('/pass-plan/m1-u-turn/')
    const quizBand = page.getByRole('region', { name: 'Quiz' })
    await expect(quizBand).toContainText('Locked · 3 to go')
    for (const link of await page.locator('.plan-source__link').all()) {
      await link.click()
      await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    }
    await expect(quizBand).toContainText('You pass with 8 or more right.')

    // Take it: one wrong answer, nine right, a pass.
    await quizBand.getByRole('link', { name: 'Take the quiz' }).click()
    await expect(page).toHaveURL(/\/pass-plan\/m1-u-turn\/quiz\/$/)
    await page.getByRole('button', { name: 'Start the quiz' }).click()
    await expect(page.getByRole('heading', { name: 'Question 1 of 10' })).toBeFocused()
    const quiz = (await mockCalls(request, token)).quiz.at(-1)
    for (let i = 0; i < 10; i++) {
      const prompt = page.locator('.quiz__prompt')
      await expect(page.getByRole('heading', { name: `Question ${i + 1} of 10` })).toBeVisible()
      const options = page.locator('.quiz__fieldset input[type="radio"]')
      await expect(options).toHaveCount(4)
      const id = (await page.locator('.quiz__fieldset input').first().getAttribute('name')).slice(2)
      const right = quiz.answers[id]
      await page.locator('.quiz__option').nth(i === 0 ? (right + 1) % 4 : right).click()
      await page.getByRole('button', { name: 'Check answer' }).click()
      const feedback = page.locator('.quiz__feedback')
      await expect(feedback).toContainText(i === 0 ? 'Not quite.' : 'Right.')
      await expect(feedback).toContainText('Source:')
      expect(await prompt.textContent()).toBeTruthy()
      await page.getByRole('button', { name: i === 9 ? 'See your result' : 'Next question' }).click()
    }
    await expect(page.getByRole('heading', { name: 'You passed' })).toBeFocused()
    await expect(page.locator('.quiz__score')).toHaveText('9 of 10 right · pass mark 8')
    // The quiz is kept in the member's history, shown under it here and when they come back.
    const history = page.getByRole('region', { name: 'Your quizzes' }).locator('.quiz-history__item')
    await expect(history).toHaveCount(1)
    await expect(history.first()).toContainText('9 of 10')
    await expect(history.first()).toContainText('Passed')
    await page.reload()
    await expect(page.getByRole('region', { name: 'Your quizzes' }).locator('.quiz-history__item')).toHaveCount(1)

    // Counted: the area is done, and the final quiz is next.
    await page.goto('/pass-plan/m1-u-turn/')
    await expect(page.getByRole('region', { name: 'Quiz' })).toContainText('Your best: 9 of 10.')
    await page.goto('/pass-plan/')
    await expect(results.locator('#plan-m1-u-turn')).toContainText('Done')
    await expect(results.locator('.plan-progress')).toContainText('Quizzes: 1 of 2 passed')
    await results.getByRole('link', { name: 'Take the final quiz' }).click()

    // The final quiz: 10 questions for a one-area plan, all right this time.
    await expect(page).toHaveURL(/\/pass-plan\/final-quiz\/$/)
    await page.getByRole('button', { name: 'Start the quiz' }).click()
    // Once question 1 shows, the start has reached the mock (reading it sooner can find the last quiz).
    await expect(page.getByRole('heading', { name: 'Question 1 of 10' })).toBeVisible()
    const final = (await mockCalls(request, token)).quiz.at(-1)
    expect(final.scope).toBe('final')
    expect(Object.keys(final.answers)).toHaveLength(10)
    for (let i = 0; i < 10; i++) {
      await expect(page.getByRole('heading', { name: `Question ${i + 1} of 10` })).toBeVisible()
      const id = (await page.locator('.quiz__fieldset input').first().getAttribute('name')).slice(2)
      await page.locator('.quiz__option').nth(final.answers[id]).click()
      await page.getByRole('button', { name: 'Check answer' }).click()
      await page.getByRole('button', { name: i === 9 ? 'See your result' : 'Next question' }).click()
    }
    await expect(page.locator('.quiz__score')).toHaveText('10 of 10 right · pass mark 8')
    await page.clock.runFor(2000)

    await page.goto('/pass-plan/')
    await expect(results.locator('.plan-progress')).toContainText('Quizzes: 2 of 2 passed')
    await expect(results.locator('.plan-progress')).toContainText('100% done')
    await expect(results).toContainText('You’ve worked through every area')
    const saved = (await mockCalls(request, token)).passPlan.at(-1).state
    expect(saved.done).toEqual(expect.arrayContaining(['q:m1-u-turn', 'q:final']))
    expect(saved.quiz['m1-u-turn']).toMatchObject({ score: 9, total: 10 })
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
    // 6 things left (video, guidance, the area's quiz and the final quiz) over 2 weeks.
    await expect(card).toContainText('About 3 things a week finishes your plan in time.')

    await page.reload()
    await expect(page.getByRole('region', { name: 'Your test date' })).toContainText('14 days to go')
  })
})
