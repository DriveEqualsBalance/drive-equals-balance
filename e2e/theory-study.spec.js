import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockCalls, openPage, signIn } from './pages.js'

/*
 * A theory test topic's page: what it covers, 10-question quizzes with proficiency (10
 * passed in a row) and history, and studying every question with the answer and why after each,
 * against the mock API (the real bank).
 */
const tagFor = (name, testInfo) => `study-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`

/** The member nav, with the Menu opened first on narrow screens. */
async function memberNav(page) {
  const toggle = page.locator('.member-nav__toggle')
  if (await toggle.isVisible()) await toggle.click()
  return page.getByRole('navigation', { name: 'Member' })
}

/** Answers the quiz on screen: `wrong` of its 10 wrongly (the first ones), the rest right. */
async function takeQuiz(page, request, token, wrong) {
  await expect(page.getByRole('heading', { name: 'Question 1 of 10' })).toBeVisible()
  const key = (await mockCalls(request, token)).topicQuiz.at(-1).answers
  for (let n = 1; n <= 10; n++) {
    await expect(page.getByRole('heading', { name: `Question ${n} of 10` })).toBeVisible()
    const id = await page.locator('form[data-question]').getAttribute('data-question')
    await page.getByRole('radio').nth(n <= wrong ? (key[id] + 1) % 4 : key[id]).check()
    await page.getByRole('button', { name: 'Check answer' }).click()
    await expect(page.locator('.quiz__feedback')).toContainText(n <= wrong ? 'Not quite. The answer is:' : 'Right.')
    await page.getByRole('button', { name: n === 10 ? 'See your score' : 'Next question' }).click()
  }
}

test.describe('A theory test topic', () => {
  test('signed out: a way to sign in that comes back here, and out of search', async ({ page }) => {
    await openPage(page, '/theory-test/topics/loading/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motorcycle loading')
    await expect(page.locator('#main')).toContainText('free for members')
    await expect(page.locator('#main').getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', /theory-test(%2F|\/)topics(%2F|\/)loading/)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  })

  test('says so when the questions aren’t loaded', async ({ page }, testInfo) => {
    const unseeded = (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'theory_unavailable' }) })
    await page.route('**/api/theory/topics/*', unseeded)
    await page.route('**/api/theory/quizzes', unseeded)
    await signIn(page, tagFor('unseeded', testInfo))
    await openPage(page, '/theory-test/topics/loading/')
    await page.getByRole('button', { name: 'Start quiz' }).click()
    await expect(page.locator('.theory-error')).toHaveText(/The questions aren’t loaded yet/)
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()

    await openPage(page, '/theory-test/topics/loading/')
    await page.getByRole('button', { name: 'Study every question' }).click()
    await expect(page.locator('.theory-error')).toHaveText(/The questions aren’t loaded yet/)
  })

  test('explains the topic, then a quiz passed and one failed build the run and the history', async ({ page, request }, testInfo) => {
    test.setTimeout(120_000)
    const token = await signIn(page, tagFor('quiz', testInfo))
    await openPage(page, '/theory-test/topics/loading/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motorcycle loading')
    await expect(page.getByRole('heading', { name: 'What this topic covers' })).toBeVisible()
    await expect(page.getByText('Carrying a passenger safely')).toBeVisible()
    await expect(page.locator('.theory-topic__panel .proficiency__run')).toHaveText('0 of 10 in a row')
    await expect(page.getByText('No quizzes yet.')).toBeVisible()
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])

    // 9 of 10 passes.
    await page.getByRole('button', { name: 'Start quiz' }).click()
    await expect(page.getByRole('heading', { name: 'Question 1 of 10' })).toBeFocused()
    await takeQuiz(page, request, token, 1)
    await expect(page.getByRole('heading', { name: 'Passed: 9 of 10 right' })).toBeFocused()
    await expect(page.getByText('That’s 1 in a row. 9 more to be proficient.')).toBeVisible()
    await expect(page.locator('.proficiency__run')).toHaveText('1 of 10 in a row')
    // The sidebar's ring for the topic fills as soon as the quiz ends, with the run in words.
    const nav = await memberNav(page)
    const loading = nav.locator('a[href$="/theory-test/topics/loading/"]')
    await expect(loading.locator('.topic-ring')).toHaveAttribute('data-run', '1')
    await expect(loading).toHaveAccessibleName('Motorcycle loading, 1 of 10 in a row')
    await expect(nav.locator('a[href$="/theory-test/topics/attitude/"]')).toHaveAccessibleName('Attitude, 0 of 10 in a row')
    if (await page.locator('.member-nav__toggle').isVisible()) await page.locator('.member-nav__toggle').click()

    // 8 of 10 doesn't, and starts the run again.
    await page.getByRole('button', { name: 'Take another quiz' }).click()
    await takeQuiz(page, request, token, 2)
    await expect(page.getByRole('heading', { name: 'Not passed: 8 of 10 right' })).toBeVisible()
    await expect(page.getByText('That starts your run again.')).toBeVisible()

    // The sidebar's ring for the topic shows the run (empty again after the fail).
    const ring = (await memberNav(page)).locator('a[href$="/theory-test/topics/loading/"] .topic-ring')
    await expect(ring).toHaveAttribute('data-run', '0')
    if (await page.locator('.member-nav__toggle').isVisible()) await page.locator('.member-nav__toggle').click()

    // Back on the topic: the run and both quizzes, newest first. Still there after a reload.
    await page.getByRole('button', { name: 'Back to the topic' }).click()
    for (const reload of [false, true]) {
      if (reload) await openPage(page, '/theory-test/topics/loading/')
      await expect(page.locator('.theory-topic__panel .proficiency__run')).toHaveText('0 of 10 in a row')
      const items = page.locator('.quiz-history__item')
      await expect(items).toHaveCount(2)
      await expect(items.nth(0)).toContainText('8 of 10')
      await expect(items.nth(0)).toContainText('Not passed')
      await expect(items.nth(1)).toContainText('9 of 10')
      await expect(items.nth(1)).toContainText('Passed')
    }
  })

  test('says Proficient after 10 in a row', async ({ page }, testInfo) => {
    await page.route('**/api/theory/progress', async (route) => {
      const real = await (await route.fetch()).json()
      const at = new Date().toISOString()
      const quizzes = Array.from({ length: 10 }, (_, i) => ({ id: `tq_${i}`, score: 10, total: 10, answered: 10, passed: true, finished: true, startedAt: at, finishedAt: at }))
      real.topics = real.topics.map((t) => (t.topic === 'loading' ? { ...t, streak: 10, proficient: true, taken: 10, passed: 10, quizzes } : t))
      await route.fulfill({ json: real })
    })
    await signIn(page, tagFor('proficient', testInfo))
    await openPage(page, '/theory-test/topics/loading/')
    await expect(page.locator('.theory-topic__panel .proficiency')).toHaveClass(/proficiency--done/)
    await expect(page.locator('.theory-topic__panel .proficiency__run')).toHaveText('Proficient')
    await expect(page.locator('.quiz-history__item')).toHaveCount(10)
    const nav = await memberNav(page)
    const loading = nav.locator('a[href$="/theory-test/topics/loading/"]')
    await expect(loading.locator('.topic-ring')).toHaveClass(/topic-ring--done/)
    await expect(loading).toHaveAccessibleName('Motorcycle loading, proficient')
  })

  test('Theory test opens and closes in the sidebar, showing its 14 topics', async ({ page }, testInfo) => {
    await signIn(page, tagFor('nav', testInfo))
    // Closed away from the theory pages.
    await openPage(page, '/members/')
    let nav = await memberNav(page)
    const toggle = nav.getByRole('button', { name: 'Theory test pages' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(nav.getByRole('list', { name: 'Theory test pages' }).getByRole('link')).toHaveCount(16)

    // Open on the theory pages; following a topic marks it as the current page.
    await openPage(page, '/theory-test/')
    nav = await memberNav(page)
    await expect(nav.getByRole('button', { name: 'Theory test pages' })).toHaveAttribute('aria-expanded', 'true')
    await nav.getByRole('link', { name: 'Motorcycle loading' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motorcycle loading')
    nav = await memberNav(page)
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toHaveAttribute('aria-current', 'page')

    // Closed by the member, it stays closed on the next page. (The page is served whole, so wait
    // for its run, which is only there once React is running, before clicking.)
    await expect(page.locator('.theory-topic__panel .proficiency__run')).toHaveText('0 of 10 in a row')
    await nav.getByRole('button', { name: 'Theory test pages' }).click()
    await expect(nav.getByRole('button', { name: 'Theory test pages' })).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()
    await openPage(page, '/theory-test/')
    nav = await memberNav(page)
    await expect(nav.getByRole('button', { name: 'Theory test pages' })).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()
  })

  test('answer, see why, then go over the ones you got wrong', async ({ page, request }, testInfo) => {
    test.setTimeout(90_000)
    const token = await signIn(page, tagFor('study', testInfo))
    await openPage(page, '/theory-test/topics/loading/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motorcycle loading')
    await page.getByRole('button', { name: 'Study every question' }).click()
    await expect(page.getByRole('heading', { name: /^Question 1 of \d+$/ })).toBeVisible()
    const key = (await mockCalls(request, token)).theoryStudy.at(-1).answers
    const total = Object.keys(key).length

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])

    for (let n = 1; n <= total; n++) {
      await expect(page.getByRole('heading', { name: `Question ${n} of ${total}` })).toBeVisible()
      const id = await page.locator('form[data-question]').getAttribute('data-question')
      // The first one wrong on purpose, the rest right.
      await page.getByRole('radio').nth(n === 1 ? (key[id] + 1) % 4 : key[id]).check()
      await page.getByRole('button', { name: 'Check answer' }).click()
      const feedback = page.locator('.quiz__feedback')
      await expect(feedback).toContainText(n === 1 ? 'Not quite. The answer is:' : 'Right.')
      await expect(feedback.locator('.quiz__source')).toContainText('Source:')
      await page.getByRole('button', { name: n === total ? 'See your score' : 'Next question' }).click()
    }
    await expect(page.getByRole('heading', { name: `You got ${total - 1} of ${total} right` })).toBeVisible()
    await page.getByRole('button', { name: 'Go over the 1 you got wrong' }).click()
    await expect(page.getByRole('heading', { name: 'Question 1 of 1' })).toBeVisible()
    const id = await page.locator('form[data-question]').getAttribute('data-question')
    await page.getByRole('radio').nth(key[id]).check()
    await page.getByRole('button', { name: 'Check answer' }).click()
    await page.getByRole('button', { name: 'See your score' }).click()
    await expect(page.getByRole('heading', { name: 'You got 1 of 1 right' })).toBeVisible()
    await page.getByRole('button', { name: 'Back to the topic' }).click()
    await expect(page.getByRole('button', { name: 'Start quiz' })).toBeVisible()
  })
})
