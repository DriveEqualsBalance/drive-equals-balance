import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockCalls, openPage, signIn } from './pages.js'

/*
 * Studying one theory test topic (Alpha): every question in it, with the answer and why straight
 * after each, against the mock API's GET /api/theory/topics/<topic> (the real bank).
 */
const tagFor = (name, testInfo) => `alpha-study-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`

/** The member nav, with the Menu opened first on narrow screens. */
async function memberNav(page) {
  const toggle = page.locator('.member-nav__toggle')
  if (await toggle.isVisible()) await toggle.click()
  return page.getByRole('navigation', { name: 'Member' })
}

test.describe('Study a theory test topic (Alpha)', () => {
  test('isn’t open to members outside the alpha group', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/theory-test/topics/loading/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/isn’t open yet/)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  })

  test('says so when the questions aren’t loaded', async ({ page }, testInfo) => {
    await page.route('**/api/theory/topics/*', (route) =>
      route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'theory_unavailable' }) }),
    )
    await signIn(page, tagFor('unseeded', testInfo))
    await openPage(page, '/theory-test/topics/loading/')
    await expect(page.locator('.theory-error')).toHaveText(/The questions aren’t loaded yet/)
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  })

  test('Theory test opens and closes in the sidebar, showing its 14 topics', async ({ page }, testInfo) => {
    await signIn(page, tagFor('nav', testInfo))
    // Closed away from the theory pages.
    await openPage(page, '/members/')
    let nav = await memberNav(page)
    const toggle = nav.getByRole('button', { name: 'Theory test topics' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(nav.getByRole('list', { name: 'Study by topic' }).getByRole('link')).toHaveCount(14)

    // Open on the theory pages; following a topic marks it as the current page.
    await openPage(page, '/theory-test/')
    nav = await memberNav(page)
    await expect(nav.getByRole('button', { name: 'Theory test topics' })).toHaveAttribute('aria-expanded', 'true')
    await nav.getByRole('link', { name: 'Motorcycle loading' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motorcycle loading')
    nav = await memberNav(page)
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toHaveAttribute('aria-current', 'page')

    // Closed by the member, it stays closed on the next page.
    await nav.getByRole('button', { name: 'Theory test topics' }).click()
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()
    await openPage(page, '/theory-test/')
    nav = await memberNav(page)
    await expect(nav.getByRole('button', { name: 'Theory test topics' })).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Motorcycle loading' })).toBeHidden()
  })

  test('answer, see why, then go over the ones you got wrong', async ({ page, request }, testInfo) => {
    test.setTimeout(90_000)
    const token = await signIn(page, tagFor('study', testInfo))
    await openPage(page, '/theory-test/topics/loading/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Motorcycle loading')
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
    await expect(page.getByRole('link', { name: 'Take a practice test' })).toBeVisible()
  })
})
