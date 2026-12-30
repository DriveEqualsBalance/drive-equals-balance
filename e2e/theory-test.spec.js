import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockCalls, openPage, signIn } from './pages.js'

/*
 * The practice theory test, against the mock API (e2e/mock-api.mjs), which draws from the
 * real bank with Go's sizes, clock and pass mark, and records each start's answer key.
 */
const PATH = '/theory-test/practice/'
const DASHBOARD = '/theory-test/'
const tagFor = (name, testInfo) => `theory-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`

/** Moves the mock's clock for this session `ms` on (the browser's clock stays put). */
const moveClock = (request, token, ms) =>
  request.post(`http://127.0.0.1:3199/e2e/theory-clock?token=${encodeURIComponent(token)}&ms=${ms}`)

/** The latest test's answer key from the mock: question id -> right option as shown. */
async function answerKey(request, token) {
  const calls = await mockCalls(request, token)
  return calls.theory.at(-1).answers
}

/** From the start screen, through the practice question, to question 1. */
async function startTest(page) {
  await page.getByRole('button', { name: 'Start practice question' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Practice question')
  await page.getByRole('radio').first().check()
  await page.getByRole('button', { name: 'Start the test' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Question 1 of 50')
}

/** The member nav's Theory test link (opening the Menu on narrow screens first). */
async function navTheoryLink(page) {
  const toggle = page.locator('.member-nav__toggle')
  if (await toggle.isVisible()) await toggle.click()
  return page.getByRole('navigation', { name: 'Member' }).getByRole('link', { name: /Theory test/ })
}

/** The id of the question on screen (data-question on the form). */
const questionId = (page) => page.locator('form[data-question]').getAttribute('data-question')

/** Answers the question on screen with option `i` and waits for it to be saved. */
async function choose(page, i) {
  await page.getByRole('radio').nth(i).check()
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
}

test.describe('Practice theory test', () => {
  test('signed out: a way to sign in that comes back here, and out of search', async ({ page }) => {
    await openPage(page, PATH)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Practice theory test')
    await expect(page.locator('#main')).toContainText('free for members')
    await expect(page.locator('#main').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', /theory-test(%2F|\/)practice/)
    await openPage(page, DASHBOARD)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Theory test')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  })

  test('the dashboard: progress, the three ways to practise, topics and tests', async ({ page }, testInfo) => {
    await signIn(page, tagFor('dashboard', testInfo))
    await openPage(page, DASHBOARD)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Theory test/)
    await expect(page.getByRole('img', { name: '0% of the way to proficient in every topic' })).toBeVisible()
    await expect(page.locator('.theory-dash__stats')).toContainText('Topics proficient0 of 14')
    await expect(page.locator('.theory-dash__stats')).toContainText('Best test scoreNone yet')
    await expect(page.getByRole('link', { name: 'Start a practice test' })).toHaveAttribute('href', /\/theory-test\/practice\/$/)
    await expect(page.getByRole('link', { name: 'Try the clip' })).toHaveAttribute('href', /\/theory-test\/hazard-perception\/$/)
    await expect(page.getByRole('link', { name: 'Read what to expect' })).toHaveAttribute('href', /\/theory-test\/what-to-expect\/$/)
    // Topics and tests are two tabs: topics first, tests behind the second.
    const topicsTab = page.getByRole('tab', { name: 'Your topics' })
    const testsTab = page.getByRole('tab', { name: /^Your tests/ })
    await expect(topicsTab).toHaveAttribute('aria-selected', 'true')
    await expect(testsTab).toHaveAttribute('aria-selected', 'false')
    await expect(page.getByRole('tabpanel', { name: 'Your topics' }).locator('.proficiency')).toHaveCount(14)
    await expect(page.getByText('No tests yet.')).toBeHidden()
    await testsTab.click()
    await expect(testsTab).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tabpanel', { name: /^Your tests/ })).toContainText('No tests yet.')
    await expect(page.locator('.proficiency-list')).toBeHidden()
    await expect(page).toHaveURL(/#tests$/)
    // The arrow keys move between tabs, as tabs do.
    await testsTab.press('ArrowLeft')
    await expect(topicsTab).toBeFocused()
    await expect(topicsTab).toHaveAttribute('aria-selected', 'true')
    await topicsTab.press('End')
    await expect(testsTab).toBeFocused()
    await expect(await navTheoryLink(page)).toHaveAttribute('aria-current', 'page')
    if (await page.locator('.member-nav__toggle').isVisible()) await page.locator('.member-nav__toggle').click()

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])

    // A test in progress: the practice card offers to carry on with it.
    await openPage(page, PATH)
    await startTest(page)
    await openPage(page, DASHBOARD)
    await expect(page.locator('.theory-dash__card--main')).toContainText('You have a test in progress.')
    await page.getByRole('link', { name: 'Carry on with your test' }).click()
    await expect(page.getByRole('button', { name: 'Carry on' })).toBeVisible()
  })

  test('practice question, then 50 questions with a 57:00 clock', async ({ page }, testInfo) => {
    await signIn(page, tagFor('start', testInfo))
    await openPage(page, PATH)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Practice theory test')
    await expect(page.getByRole('link', { name: 'What to expect in the real test' })).toHaveAttribute('href', /\/theory-test\/what-to-expect\/$/)
    // In the sidebar, under Theory test (the dashboard), the practice test is the current page.
    const link = await navTheoryLink(page)
    await expect(link).toHaveText(/Theory test.*Beta/)
    await expect(link).not.toHaveAttribute('aria-current', 'page')
    const nav = page.getByRole('navigation', { name: 'Member' })
    await expect(nav.getByRole('link', { name: 'Practice theory test' })).toHaveAttribute('aria-current', 'page')
    await openPage(page, PATH)
    await startTest(page)
    await expect(page.getByRole('timer')).toHaveText(/(56:5\d|57:00)/)
    await expect(page.getByRole('radio')).toHaveCount(4)

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
  })

  test('says so when the questions aren’t loaded', async ({ page }, testInfo) => {
    await page.route('**/api/theory/attempts', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'theory_unavailable' }) })
        : route.fallback(),
    )
    await signIn(page, tagFor('unseeded', testInfo))
    await openPage(page, PATH)
    await page.getByRole('button', { name: 'Start practice question' }).click()
    await page.getByRole('radio').first().check()
    await page.getByRole('button', { name: 'Start the test' }).click()
    await expect(page.getByText(/The questions aren’t loaded yet/)).toBeVisible()
  })

  test('flag, review and finish', async ({ page, request }, testInfo) => {
    test.setTimeout(120_000)
    const token = await signIn(page, tagFor('finish', testInfo))
    await openPage(page, PATH)
    await startTest(page)
    const key = await answerKey(request, token)
    await expect(page.getByRole('button', { name: 'Finish test' })).toHaveCount(0)
    for (let n = 1; n <= 50; n++) {
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Question ${n} of 50`)
      const id = await questionId(page)
      await choose(page, n <= 43 ? key[id] : (key[id] + 1) % 4)
      if (n === 5 || n === 20) await page.getByRole('button', { name: 'Flag', exact: true }).click()
      await page.getByRole('button', { name: n === 50 ? 'Review' : 'Next', exact: true }).click()
    }
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Review your answers')
    await expect(page.locator('.theory-grid__item--flagged')).toHaveCount(2)
    await page.getByRole('button', { name: 'Review flagged' }).click()
    await expect(page.getByText('Flagged question 1 of 2')).toBeVisible()
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    await page.getByRole('button', { name: 'Finish test' }).click()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Passed')
    await expect(page.locator('.theory-score')).toContainText('43 out of 50')
    await expect(page.locator('.theory-topics li')).toHaveCount(14)
    // Each topic in the result links to studying it.
    await expect(page.locator('.theory-topics a[href*="/theory-test/topics/"]')).toHaveCount(14)
    await expect(page.locator('.theory-answer')).toHaveCount(50)
    // Each sign image carries its Crown copyright credit (every test has road sign questions).
    const signs = await page.locator('img.theory-sign').count()
    expect(signs).toBeGreaterThan(0)
    await expect(page.locator('.theory-sign-figure figcaption').filter({ hasText: 'Crown copyright' })).toHaveCount(signs)

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])

    // Back on the dashboard, on the tests tab: the test is counted and kept, and opens again;
    // every topic has its proficiency bar on the topics tab.
    await page.getByRole('link', { name: 'Back to the theory test' }).click()
    await expect(page.getByRole('tab', { name: 'Your tests (1)' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Theory test/)
    const stats = page.locator('.theory-dash__stats')
    await expect(stats).toContainText('Practice tests passed1 of 1')
    await expect(stats).toContainText('Best test score43 of 50')
    await expect(page.locator('.theory-dash__card--main')).toContainText('Your last test: 43 of 50, passed')
    await expect(page.locator('.theory-dash__card--main').getByRole('link')).toHaveText('Take another test')
    const tests = page.getByRole('tabpanel', { name: /^Your tests/ }).locator('.quiz-history__item')
    await expect(tests).toHaveCount(1)
    await expect(tests.first()).toContainText('43 of 50')
    await expect(tests.first()).toContainText('Passed')
    await page.getByRole('tab', { name: 'Your topics' }).click()
    const bars = page.locator('.proficiency-list .proficiency')
    await expect(bars).toHaveCount(14)
    await expect(bars.first()).toContainText('0 of 10 in a row')
    await expect(bars.locator('a[href*="/theory-test/topics/"]')).toHaveCount(14)
    await page.getByRole('tab', { name: /^Your tests/ }).click()
    await tests.first().getByRole('link', { name: /^View/ }).click()
    await expect(page).toHaveURL(/\/theory-test\/practice\/\?test=/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Passed')
    await expect(page.locator('.theory-answer')).toHaveCount(50)

    // The start screen offers the latest result.
    await openPage(page, PATH)
    await page.getByRole('button', { name: 'See your last result' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Passed')
  })

  test('resumes after reload', async ({ page, request }, testInfo) => {
    const token = await signIn(page, tagFor('resume', testInfo))
    await openPage(page, PATH)
    await startTest(page)
    const chosen = []
    for (let n = 0; n < 3; n++) {
      chosen.push(n)
      await choose(page, n)
      if (n === 1) await page.getByRole('button', { name: 'Flag', exact: true }).click()
      await page.getByRole('button', { name: 'Next' }).click()
    }
    await moveClock(request, token, 5 * 60_000)
    await openPage(page, PATH)
    await page.getByRole('button', { name: 'Carry on' }).click()
    await expect(page.getByRole('timer')).toHaveText(/(51:5\d|52:00)/)
    for (let n = 0; n < 3; n++) {
      await page.getByRole('button', { name: 'Review', exact: true }).click()
      await page.getByRole('button', { name: `Question ${n + 1},`, exact: false }).click()
      await expect(page.getByRole('radio').nth(chosen[n])).toBeChecked()
      await expect(page.getByRole('button', { name: n === 1 ? 'Unflag' : 'Flag', exact: true })).toBeVisible()
    }
  })

  test('Carry on after a wait shows the server’s time left, not the time when the page opened', async ({ page, request }, testInfo) => {
    await page.clock.install()
    const token = await signIn(page, tagFor('wait', testInfo))
    await openPage(page, PATH)
    await startTest(page)
    await openPage(page, PATH)
    await expect(page.getByRole('button', { name: 'Carry on' })).toBeVisible()
    // 10 minutes on the start screen, for the device and the server alike.
    await page.clock.fastForward(10 * 60_000)
    await moveClock(request, token, 10 * 60_000)
    await page.getByRole('button', { name: 'Carry on' }).click()
    await expect(page.getByRole('timer')).toHaveText(/(46:[45]\d|47:00)/)
  })

  test('a save that failed is sent again before marking', async ({ page, request }, testInfo) => {
    test.setTimeout(120_000)
    const token = await signIn(page, tagFor('resend', testInfo))
    let dropped = false
    // The first save of all is lost, as on a network blip.
    await page.route('**/api/theory/attempts/*/answers/*', (route) => {
      if (dropped) return route.fallback()
      dropped = true
      return route.abort('internetdisconnected')
    })
    await openPage(page, PATH)
    await startTest(page)
    const key = await answerKey(request, token)
    for (let n = 1; n <= 50; n++) {
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Question ${n} of 50`)
      const id = await questionId(page)
      if (n === 1) {
        await page.getByRole('radio').nth(key[id]).check()
        await expect(page.getByRole('status').filter({ hasText: /^Not saved$/ })).toBeVisible()
      } else {
        await choose(page, key[id])
      }
      await page.getByRole('button', { name: n === 50 ? 'Review' : 'Next', exact: true }).click()
    }
    await expect(page.getByRole('button', { name: 'Question 1, answered, not saved' })).toBeVisible()
    await expect(page.getByText('1 not saved')).toBeVisible()
    await page.getByRole('button', { name: 'Finish test' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Passed')
    await expect(page.locator('.theory-score')).toContainText('50 out of 50')
  })

  test('last choice wins', async ({ page }, testInfo) => {
    await signIn(page, tagFor('last', testInfo))
    await openPage(page, PATH)
    await startTest(page)
    const radios = page.getByRole('radio')
    await radios.nth(0).check()
    await radios.nth(1).check()
    await radios.nth(2).check()
    await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
    await openPage(page, PATH)
    await page.getByRole('button', { name: 'Carry on' }).click()
    // Carry on opens at the first unanswered question: this one is just before it.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Question 2 of 50')
    await page.getByRole('button', { name: 'Previous' }).click()
    await expect(page.getByRole('radio').nth(2)).toBeChecked()
  })

  test('finishes when time is up', async ({ page, request }, testInfo) => {
    const token = await signIn(page, tagFor('timeup', testInfo))
    await openPage(page, PATH)
    await startTest(page)
    await choose(page, 0)
    await moveClock(request, token, 57 * 60_000)
    await openPage(page, PATH)
    await expect(page.getByText('Time’s up')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Not passed this time')
    await expect(page.locator('.theory-answer').filter({ hasText: 'Not answered' })).toHaveCount(49)
  })

  test('a newer test in another tab', async ({ page, context }, testInfo) => {
    await signIn(page, tagFor('tabs', testInfo))
    await openPage(page, PATH)
    await startTest(page)
    const other = await context.newPage()
    await openPage(other, PATH)
    await other.getByRole('button', { name: 'Start a new test' }).click()
    await other.getByRole('radio').first().check()
    await other.getByRole('button', { name: 'Start the test' }).click()
    await expect(other.getByRole('heading', { level: 1 })).toHaveText('Question 1 of 50')

    await page.getByRole('radio').first().check()
    await expect(page.getByText('This test was replaced by a newer one')).toBeVisible()
    await page.getByRole('button', { name: 'Carry on with the newer test' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Question 1 of 50')
  })
})
