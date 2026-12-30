import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockCalls, openPage, signIn } from './pages.js'

/*
 * The CBT course's interactive controls lesson (Element B, section B1): /courses/cbt/cbt-controls/explore/.
 * The mock (mock-cbt.mjs) marks as Go does; review dates and saving are tested in Go.
 */
const LESSON = '/courses/cbt/cbt-controls/'
const PAGE = `${LESSON}explore/`

const tagFor = (name, testInfo) => `alpha-b1-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`

/** Signs in as an alpha member who has started the CBT course. */
async function member(page, name, testInfo) {
  const token = await signIn(page, tagFor(name, testInfo))
  await openPage(page, '/courses/cbt/')
  await page.getByRole('button', { name: 'Start the course' }).first().click()
  await page.waitForURL('**/courses/cbt/*/')
  return token
}

const spot = (page, id) => page.locator(`.moto__spot[data-control="${id}"]`)
const step = (page, name) => page.getByRole('navigation', { name: 'Lesson steps' }).getByRole('button', { name })
const question = (page, n) => page.getByRole('heading', { name: `Question ${n} of 5` })

/** Answers the question on screen. @param {'right' | 'wrong' | 'unsure'} how */
async function answer(page, request, token, how) {
  const id = await page.locator('[data-question]').getAttribute('data-question')
  const round = (await mockCalls(request, token)).cbt.at(-1)
  const right = round.answers[id]
  if (how === 'unsure') await page.getByRole('button', { name: 'I’m not sure yet' }).click()
  else {
    const options = page.locator('.quiz__option')
    if (await options.count()) await options.nth(how === 'right' ? right : (right + 1) % 4).click()
    else {
      const spots = page.locator('.moto__spot')
      await spots.nth(how === 'right' ? right : (right + 1) % 13).click()
    }
    await page.getByRole('button', { name: 'Check answer' }).click()
  }
  await expect(page.locator('.quiz__verdict')).toContainText(how === 'right' ? 'Right.' : 'The answer is:')
}
const next = (page) => page.getByRole('button', { name: /^(Next question|See how you did)$/ }).click()

test('only the alpha group can open it, and the lesson itself is as it was', async ({ page }, testInfo) => {
  await openPage(page, PAGE)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This part of the lesson isn’t open yet')
  await expect(page.locator('.moto')).toHaveCount(0)
  await signIn(page, `b1-outsider-${testInfo.project.name}`)
  await openPage(page, PAGE)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This part of the lesson isn’t open yet')
  expect((await page.request.get('/courses/cbt/what-cbt-is/explore/')).status()).toBe(404)

  // Any member can have the course, but not this: no way in from the lesson either.
  await openPage(page, '/courses/cbt/')
  await page.getByRole('button', { name: 'Start the course' }).first().click()
  await page.waitForURL('**/courses/cbt/*/')
  await openPage(page, LESSON)
  await expect(page.locator('.plan-video')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Try it' })).toHaveCount(0)

  await signIn(page, tagFor('way-in', testInfo)) // this browser has the course started already
  await openPage(page, LESSON)
  await expect(page.locator('.plan-video')).toBeVisible()
  await page.locator('#main').getByRole('link', { name: 'Try it' }).click()
  await expect(page).toHaveURL(new RegExp(`${PAGE}$`))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Explore the controls')
})

test('every control can be tapped, says all it should, and stays explored', async ({ page, request }, testInfo) => {
  const token = await member(page, 'explore', testInfo)
  await openPage(page, PAGE)
  await expect(page.locator('.moto__spot')).toHaveCount(13)
  const panel = page.locator('.cbt-explore__panel')
  for (const id of await page.locator('.moto__spot').evaluateAll((els) => els.map((el) => el.dataset.control))) {
    await spot(page, id).click()
    await expect(spot(page, id)).toHaveAttribute('aria-pressed', 'true')
    const name = (await spot(page, id).getAttribute('aria-label')).replace(' (explored)', '')
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText(name)
    await expect(panel.locator('dt')).toHaveText(['Where is it?', 'What does it do?', 'How do you use it?', 'When?', 'What happens?', 'Common mistake'])
    await panel.getByRole('button', { name: 'Show me it working' }).click()
    await expect(page.locator(`.moto-part--${id}`)).toHaveClass(/is-active/)
  }
  await expect.poll(async () => new Set((await mockCalls(request, token)).cbtExplored).size).toBe(11)
  await page.reload()
  await expect(page.locator('.cbt-count')).toHaveText('11 of 11 from the syllabus explored')

  // The drawn lever works as well as its ring, and so does the keyboard.
  await page.locator('.moto-part--throttle .moto-grip').click({ position: { x: 4, y: 6 } })
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Throttle')
  await spot(page, 'horn').focus()
  await page.keyboard.press('Enter')
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Horn')
})

test('looking closer gives every control a big target', async ({ page }, testInfo) => {
  await member(page, 'closer', testInfo)
  await openPage(page, PAGE)
  const seen = new Set()
  for (const view of ['Left hand', 'Right hand', 'Instruments', 'Feet']) {
    await page.getByRole('button', { name: view, exact: true }).click()
    for (const el of await page.locator('.moto__spot').all()) {
      const box = await el.boundingBox()
      expect(box.width, view).toBeGreaterThanOrEqual(43.9)
      seen.add(await el.getAttribute('data-control'))
    }
  }
  expect(seen.size).toBeGreaterThanOrEqual(12) // the mirrors are big on the whole bike
})

test('the clutch: move it, play it, pause it, slow it down, and stall it', async ({ page }, testInfo) => {
  await member(page, 'clutch', testInfo)
  await page.clock.install()
  await openPage(page, `${PAGE}#clutch`)
  const lever = page.getByRole('slider', { name: 'Clutch lever' })
  const label = page.locator('.clutch__label')
  await expect(label).toHaveText('No drive')
  await lever.focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(lever).toHaveAttribute('aria-valuetext', '5 of 10: The biting point')
  await page.keyboard.press('End')
  await expect(label).toHaveText('Full drive')
  await page.getByRole('button', { name: 'Pause' }).click()

  await page.getByRole('button', { name: 'Play it again' }).click()
  await expect(lever).toHaveValue('1')
  await page.clock.runFor(1000)
  await expect(lever).toHaveValue('2')
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.clock.runFor(5000)
  await expect(lever).toHaveValue('2')
  await page.getByRole('button', { name: 'Slow motion: off' }).click()
  await page.getByRole('button', { name: 'Carry on' }).click()
  await page.clock.runFor(1000)
  await expect(lever).toHaveValue('2') // slower: not yet
  await page.clock.runFor(1500)
  await expect(lever).toHaveValue('3')

  await page.getByRole('button', { name: 'Let go too fast' }).click()
  await expect(label).toHaveText('The engine stalled')
  await expect(page.locator('.clutch__note')).toContainText('not a measurement or a DVSA rule')
})

test('a missed control comes back as another question, with more help each time', async ({ page, request }, testInfo) => {
  const token = await member(page, 'missed', testInfo)
  await openPage(page, `${PAGE}#check`)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(question(page, 1)).toBeVisible()
  await answer(page, request, token, 'wrong')
  await expect(page.locator('.look-again')).toHaveCount(0)
  await next(page)
  for (let n = 2; n <= 5; n++) {
    await expect(question(page, n)).toBeVisible()
    await answer(page, request, token, 'right')
    await next(page)
  }
  await expect(page.getByRole('heading', { name: '4 of 5 right' })).toBeVisible()

  const seen = [Object.keys((await mockCalls(request, token)).cbt[0].answers)[0]]
  const missed = (await mockCalls(request, token)).cbt[0].objectives[0]
  for (const [how, title] of [['wrong', 'Let’s take another look'], ['unsure', 'Let’s get you some help with this one']]) {
    if (how === 'unsure') await openPage(page, `${PAGE}#check`)
    if (how === 'unsure') await page.reload()
    await page.getByRole('button', { name: how === 'wrong' ? 'Another round' : 'Start', exact: true }).click()
    await expect(question(page, 1)).toBeVisible()
    const round = (await mockCalls(request, token)).cbt.at(-1)
    expect(round.objectives[0]).toBe(missed)
    const id = await page.locator('[data-question]').getAttribute('data-question')
    expect(seen).not.toContain(id)
    seen.push(id)
    await answer(page, request, token, how)
    await expect(page.locator('.look-again h3').first()).toHaveText(title)
    await expect(page.locator('.look-again')).toContainText('Read the CBT syllabus, section B1')
  }

  // Kept in the account: it's on the plan after a refresh, traced to the syllabus, and nothing says they can ride.
  await openPage(page, `${PAGE}#progress`)
  await page.reload()
  await expect(page.locator('.cbt-plan li')).toContainText('Ask your instructor')
  const item = page.locator(`[data-objective="${missed}"]`)
  await expect(item).toContainText('Needs revision')
  await expect(item).toContainText('0 right, 2 wrong, 1 not sure')
  await item.locator('summary').click()
  await expect(item.getByRole('link')).toHaveAttribute('href', /gov\.uk/)
  await expect(page.locator('.cbt-objective', { hasText: 'On the bike: not checked yet' })).toHaveCount(11)
  // It never touches the Pass Plan, which the course's own lessons share.
  for (const saved of (await mockCalls(request, token)).passPlan ?? []) expect(JSON.stringify(saved)).not.toContain('CBT-B1')
})

test('the starting check is optional, asked once, and doesn’t count as learned', async ({ page, request }, testInfo) => {
  const token = await member(page, 'baseline', testInfo)
  await openPage(page, PAGE)
  await page.getByRole('button', { name: 'Try five questions' }).click()
  for (let n = 1; n <= 5; n++) {
    await expect(question(page, n)).toBeVisible()
    await answer(page, request, token, 'right')
    await next(page)
  }
  await page.getByRole('button', { name: 'Explore the controls' }).click()
  await expect(page.locator('.moto')).toBeVisible()
  await expect(page.locator('.cbt-offer')).toHaveCount(0)
  await step(page, 'Your progress').click()
  await expect(page.locator('.cbt-status', { hasText: 'Not started' })).toHaveCount(11)
})

test('tap questions don’t name the controls, and a dropped answer can be sent again', async ({ page, request }, testInfo) => {
  const token = await member(page, 'tap', testInfo)
  await openPage(page, `${PAGE}#check`)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(question(page, 1)).toBeVisible()
  await expect(spot(page, 'horn')).toHaveAttribute('aria-label', 'The round button at the bottom of the left switch block')
  await page.route('**/api/cbt/rounds/*/answers', (route) => route.abort())
  await spot(page, 'horn').click()
  await page.getByRole('button', { name: 'Check answer' }).click()
  await expect(page.locator('.cbt-quiz [role="alert"]')).toContainText('We couldn’t reach the server')
  await page.unroute('**/api/cbt/rounds/*/answers')
  await answer(page, request, token, 'right')
})

test('no serious accessibility problems on any step', async ({ page, request }, testInfo) => {
  const token = await member(page, 'axe', testInfo)
  await openPage(page, PAGE)
  const check = async (where) => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => [v.id, v.nodes.map((n) => n.target.join(' '))]), where).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${where}: sideways scroll`).toBeLessThanOrEqual(0)
  }
  await spot(page, 'clutch').click()
  await check('explore')
  await page.getByRole('button', { name: 'Feet' }).click()
  await check('feet')
  await step(page, 'The clutch').click()
  await check('clutch')
  await step(page, 'Check yourself').click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(question(page, 1)).toBeVisible()
  await check('question')
  await answer(page, request, token, 'wrong')
  await check('answer')
  await step(page, 'Your progress').click()
  await expect(page.locator('.cbt-objective')).toHaveCount(11)
  await check('progress')
})

// iPad sizes with touch and motion on. Emulated in Chromium: it isn't a real iPad.
for (const [name, viewport] of [['portrait', { width: 820, height: 1180 }], ['landscape', { width: 1180, height: 820 }]]) {
  test.describe(`iPad size, ${name}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true, reducedMotion: 'no-preference' })
    test('tap a control, play the clutch, see the wheel turn', async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== 'tablet', 'sets its own size')
      await member(page, `ipad-${name}`, testInfo)
      await openPage(page, PAGE)
      for (const el of await page.locator('.moto__spot').all()) expect((await el.boundingBox()).width).toBeGreaterThanOrEqual(43.9)
      await spot(page, 'clutch').tap()
      await expect(page.locator('.cbt-explore__panel h2')).toHaveText('Clutch lever')
      await step(page, 'The clutch').tap()
      const angle = () => page.locator('.clutch__picture g[data-angle]').last().getAttribute('data-angle')
      await page.getByRole('button', { name: 'Play it for me' }).tap()
      await expect(page.locator('.clutch__label')).toHaveText('Full drive', { timeout: 15_000 })
      const before = await angle()
      await expect.poll(angle).not.toBe(before)
      await page.getByRole('button', { name: 'Pause' }).tap()
      const stopped = await angle()
      await page.waitForTimeout(300)
      expect(await angle()).toBe(stopped)
    })
  })
}
