import { expect, test } from '@playwright/test'
import { fakeYouTube } from './fake-youtube.js'
import { mockCalls, openPage, signIn } from './pages.js'
import { courseAreas, courseLessons, courses } from '../src/lib/courses.js'
import { lessonTasks } from '../src/lib/course-progress.js'

const STORAGE_KEY = 'deb.testFeedback.v1'
const course = courses.mod1
const LESSONS = courseLessons(course).length

/** The members page card for one course, by its title. */
const cardFor = (page, title) => page.locator('.course-card', { has: page.getByRole('heading', { name: new RegExp(`^${title}`) }) })

/** A tag for this test's own mock session. */
const tagFor = (name, testInfo) => `course-${name}-${testInfo.project.name}-${testInfo.retry}-${testInfo.repeatEachIndex}`

/** Answers every question of the quiz on screen correctly, from the mock's answer key. */
async function answerAll(page, request, token, count) {
  // The first question on screen means the mock has recorded this quiz's start.
  await expect(page.getByRole('heading', { name: `Question 1 of ${count}` })).toBeVisible()
  const quiz = (await mockCalls(request, token)).quiz.at(-1)
  for (let i = 0; i < count; i++) {
    await expect(page.getByRole('heading', { name: `Question ${i + 1} of ${count}` })).toBeVisible()
    const id = (await page.locator('.quiz__fieldset input').first().getAttribute('name')).slice(2)
    await page.locator('.quiz__option').nth(quiz.answers[id]).click()
    await page.getByRole('button', { name: 'Check answer' }).click()
    await page.getByRole('button', { name: i === count - 1 ? 'See your result' : 'Next question' }).click()
  }
  return quiz
}

/** Waits for the account save (PUT /api/pass-plan) whose body has `key`, after running the save timer. */
async function savedWith(page, key) {
  const response = page.waitForResponse(
    (r) => r.url().includes('/api/pass-plan') && r.request().method() === 'PUT' && (r.request().postData() ?? '').includes(`"${key}"`)
  )
  await page.clock.runFor(2000)
  await response
}

test.describe('Module 1 course', () => {
  test('signed out: the outline and a way in, but no lessons', async ({ page }) => {
    await openPage(page, '/courses/mod1/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Module 1 course')
    await expect(page.getByRole('heading', { name: 'Free for members' })).toBeVisible()
    const next = `/login/?next=${encodeURIComponent('/courses/mod1/')}`
    await expect(page.getByRole('link', { name: 'Sign up free' })).toHaveAttribute('href', next)
    await expect(page.locator('.course-list .plan-row')).toHaveCount(LESSONS)
    await expect(page.locator('.course-list a')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /Unit 4 Riding at speed/ })).toBeVisible()

    await openPage(page, '/courses/mod1/m1-u-turn/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('U-turn')
    await expect(page.locator('#main').getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `/login/?next=${encodeURIComponent('/courses/mod1/m1-u-turn/')}`
    )
    await expect(page.locator('.plan-video')).toHaveCount(0)

    for (const path of ['/courses/mod1/not-a-lesson/', '/courses/mod1/nerves/quiz/', '/courses/mod3/', '/courses/cbt/m1-slalom/']) {
      expect((await page.request.get(path)).status(), path).toBe(404)
    }
  })

  test('a text lesson counts once opened, and an area lesson is shared with the Pass Plan', async ({ page, request }, testInfo) => {
    const token = await signIn(page, tagFor('share', testInfo))
    await page.clock.install()
    await openPage(page, '/courses/mod1/')
    await expect(page.locator('.plan-progress')).toContainText('0% done')
    await expect(page.locator('.plan-progress')).toContainText(`0 of ${LESSONS} lessons`)
    await expect(page.locator('.plan-progress')).toContainText('You haven’t started this course yet.')
    // Not started: no "Carry on" until the member chooses to start.
    await expect(page.getByRole('link', { name: /Carry on/ })).toHaveCount(0)

    // Starting saves the choice, then opens the first lesson not done. Opening a text lesson reads it.
    const started = page.waitForRequest(
      (r) => r.url().includes('/api/pass-plan') && r.method() === 'PUT' && (r.postData() ?? '').includes('"course-mod1":{"startedAt"')
    )
    await page.locator('.carry-on').getByRole('button', { name: 'Start the course' }).click()
    await started
    await expect(page).toHaveURL(/\/courses\/mod1\/how-mod1-works\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('How Module 1 works')
    await expect(page.locator('.plan-step__meta')).toContainText('Done')
    await savedWith(page, 'c:how-mod1-works')

    // An area lesson: the Pass Plan's video, guidance and quiz.
    await fakeYouTube(page)
    await page.goto('/courses/mod1/m1-u-turn/')
    await expect(page.locator('.plan-step__count')).toHaveText('Module 1 course · Lesson 3.4 · Slow riding')
    const quizBand = page.getByRole('region', { name: 'Quiz' })
    await expect(quizBand).toContainText('Locked · 4 to go')
    await page.getByRole('button', { name: /Master the U-turn in 5 minutes/ }).click()
    await expect(page.locator('iframe[data-fake-youtube]')).toBeAttached()
    await page.clock.runFor(12000)
    await expect(quizBand).toContainText('Locked · 3 to go')
    for (const link of await page.locator('.plan-source__link').all()) {
      await link.click()
      await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    }
    await expect(quizBand).toContainText('You pass with 8 or more right.')

    await quizBand.getByRole('link', { name: 'Take the quiz' }).click()
    await expect(page).toHaveURL(/\/courses\/mod1\/m1-u-turn\/quiz\/$/)
    await page.getByRole('button', { name: 'Start the quiz' }).click()
    await answerAll(page, request, token, 10)
    await expect(page.locator('.quiz__score')).toHaveText('10 of 10 right · pass mark 8')
    await expect(page.getByRole('link', { name: 'Next lesson: The circuit and counter-steering' })).toBeVisible()
    await savedWith(page, 'q:m1-u-turn')

    // Saved under the Pass Plan's own keys, so it counts there too.
    const state = (await mockCalls(request, token)).passPlan.at(-1).state
    expect(state.done).toEqual(expect.arrayContaining(['c:how-mod1-works', 'q:m1-u-turn', 'v:f2rfOIckHlA:0']))
    expect(state.quiz['m1-u-turn']).toMatchObject({ score: 10, total: 10 })

    await page.goto('/courses/mod1/')
    await expect(page.locator('#lesson-m1-u-turn')).toContainText('Done')
    await expect(page.locator('.plan-progress')).toContainText(`2 of ${LESSONS} lessons`)
    await expect(page.locator('.carry-on').getByRole('link', { name: /Carry on/ })).toHaveAttribute(
      'href',
      '/courses/mod1/licences-and-bikes/'
    )

    // The members page: the course card, with the next lesson.
    await page.goto('/members/')
    const card = cardFor(page, 'Module 1 course')
    await expect(card).toContainText(`2 of ${LESSONS} lessons · Next: Licences and test bikes`)
    await expect(card.getByRole('link', { name: 'Carry on' })).toHaveAttribute('href', '/courses/mod1/licences-and-bikes/')
  })

  test('the final quiz unlocks once every lesson is done, and passing it puts a badge on the members page', async ({ page, request }, testInfo) => {
    const token = await signIn(page, tagFor('final', testInfo))
    // Every lesson done, the final quiz not yet.
    const done = [...new Set(courseLessons(course).flatMap((lesson) => lessonTasks(course, lesson).map((task) => task.key)))]
    await page.addInitScript(
      ([key, value]) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value)
      },
      [STORAGE_KEY, JSON.stringify({ done, courses: { 'course-mod1': { startedAt: Date.now() } }, savedAt: Date.now() })]
    )
    await page.clock.install()
    await openPage(page, '/courses/mod1/')
    await expect(page.locator('.plan-progress')).toContainText(`${LESSONS} of ${LESSONS} lessons`)
    await page.locator('.carry-on').getByRole('link', { name: 'Take the final quiz' }).click()

    await expect(page).toHaveURL(/\/courses\/mod1\/final-quiz\/$/)
    await page.getByRole('button', { name: 'Start the quiz' }).click()
    const quiz = await answerAll(page, request, token, 40)
    expect(quiz.scope).toBe('final')
    await expect(page.locator('.quiz__score')).toHaveText('40 of 40 right · pass mark 32')
    await savedWith(page, 'q:course-mod1')

    const state = (await mockCalls(request, token)).passPlan.at(-1).state
    expect(state.done).toContain('q:course-mod1')
    expect(state.done).not.toContain('q:final')

    await page.goto('/courses/mod1/')
    await expect(page.getByRole('heading', { name: 'Course complete' })).toBeVisible()
    await page.goto('/members/')
    const badge = page.locator('.course-card--done')
    await expect(badge.getByRole('heading', { name: 'Module 1 course complete' })).toBeVisible()
    await expect(badge).toContainText('final quiz 40 of 40')
  })

  test('progress from the Pass Plan shows before starting, and the members card starts the course', async ({ page }, testInfo) => {
    await signIn(page, tagFor('prestart', testInfo))
    // The U-turn video, watched in the Pass Plan.
    await page.addInitScript(
      ([key, value]) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value)
      },
      [STORAGE_KEY, JSON.stringify({ done: ['v:f2rfOIckHlA:0', 'c:how-mod1-works'], savedAt: Date.now() })]
    )
    await page.clock.install()
    await openPage(page, '/courses/mod1/')
    await expect(page.locator('.plan-progress')).toContainText(`1 of ${LESSONS} lessons`)
    await expect(page.locator('.plan-progress')).toContainText('This is what you’ve already done in your Pass Plan')
    await expect(page.locator('#lesson-how-mod1-works')).toContainText('Done')
    await expect(page.locator('.carry-on')).toContainText('1 lesson already done from your Pass Plan.')
    await expect(page.getByRole('link', { name: /Carry on/ })).toHaveCount(0)
    await page.clock.runFor(2000)

    await page.goto('/members/')
    const card = cardFor(page, 'Module 1 course')
    await expect(card.locator('.badge--beta')).toHaveText('Beta')
    await expect(card).toContainText('You’ve already done 1 of them in your Pass Plan.')
    await expect(card.getByRole('link', { name: 'Carry on' })).toHaveCount(0)
    await card.getByRole('link', { name: 'Start the course' }).click()
    // The click was the choice: the course starts and opens the first lesson not done.
    await expect(page).toHaveURL(/\/courses\/mod1\/licences-and-bikes\/$/)
    await page.goto('/members/')
    await expect(cardFor(page, 'Module 1 course').getByRole('link', { name: 'Carry on' })).toHaveAttribute(
      'href',
      '/courses/mod1/licences-and-bikes/'
    )
  })
})

/** The member nav's course links (opening the menu on narrow screens). */
async function navCourseLinks(page) {
  const toggle = page.locator('.member-nav__toggle')
  if (await toggle.isVisible()) await toggle.click()
  return page.getByRole('navigation', { name: 'Member' }).getByRole('list', { name: 'Courses' }).getByRole('link')
}

test.describe('Module 2 and CBT courses (Alpha)', () => {
  test('are out of sight for everyone outside the alpha group', async ({ page }) => {
    // Signed out: a link to one just says it isn't open yet.
    for (const path of ['/courses/cbt/', '/courses/mod2/', '/courses/cbt/what-cbt-is/', '/courses/mod2/final-quiz/']) {
      await openPage(page, path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('This course isn’t open yet')
      await expect(page.locator('.course-list, .plan-video, .quiz')).toHaveCount(0)
    }
    await expect(page.getByRole('link', { name: 'See the Module 1 course' })).toHaveAttribute('href', '/courses/mod1/')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)

    // A member outside the group: the same, and only Module 1 in the nav and on the members page.
    await signIn(page)
    await openPage(page, '/courses/mod2/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This course isn’t open yet')
    await expect(page.getByRole('link', { name: 'Go to My Ride' })).toHaveAttribute('href', '/members/')
    await expect(await navCourseLinks(page)).toHaveText([/Module 1 course/])
    await openPage(page, '/members/')
    await expect(page.getByRole('region', { name: 'Courses' }).locator('.course-card')).toHaveCount(1)
    await expect(cardFor(page, 'Module 1 course')).toBeVisible()
    await expect(await navCourseLinks(page)).toHaveText([/Module 1 course/])
    await openPage(page, '/courses/mod1/')
    await expect(page.locator('.feedback-hero .badge--beta')).toHaveText('Beta')
  })

  test('the alpha group sees each outline, tagged Alpha, and the nav and members page list all three', async ({ page }) => {
    await signIn(page, 'alpha-outlines')
    for (const [key, title] of [['mod2', 'Module 2 course'], ['cbt', 'CBT course']]) {
      await openPage(page, `/courses/${key}/`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title)
      await expect(page.locator('.feedback-hero .badge--alpha')).toHaveText('Alpha')
      await expect(page.locator('.course-list .plan-row')).toHaveCount(courseLessons(courses[key]).length)
    }
    await expect(page.locator('#main')).toContainText('It prepares you for CBT; it doesn’t replace it.')
    // The CBT course is arranged by the syllabus's elements, not numbered units.
    await expect(page.locator('.course-unit__title')).toHaveText([
      'Element A Introduction',
      'Element B On-site training',
      'Element C On-site riding',
      'Element D On-road training',
      'Element E On-road riding',
      'Final quiz',
    ])

    await openPage(page, '/members/')
    const block = page.getByRole('region', { name: 'Courses' })
    await expect(block.locator('.course-card')).toHaveCount(3)
    for (const title of ['CBT course', 'Module 1 course', 'Module 2 course']) {
      await expect(cardFor(page, title).getByRole('link', { name: 'Start the course' })).toBeVisible()
    }
    await expect(cardFor(page, 'CBT course').locator('.badge--alpha')).toHaveText('Alpha')
    const courseLinks = await navCourseLinks(page)
    await expect(courseLinks).toHaveText([/CBT course.*Alpha/, /Module 1 course.*Beta/, /Module 2 course.*Alpha/])
  })

  test('the CBT course mixes Mod 1 and Mod 2 areas, shared with the other courses', async ({ page, request }, testInfo) => {
    const token = await signIn(page, tagFor('alpha-cbt', testInfo))
    const cbt = courses.cbt
    // Every CBT lesson done: some of it (the throttle area) counts in the Module 1 course too.
    const done = [...new Set(courseLessons(cbt).flatMap((lesson) => lessonTasks(cbt, lesson).map((task) => task.key)))]
    await page.addInitScript(
      ([key, value]) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value)
      },
      [STORAGE_KEY, JSON.stringify({ done, courses: { 'course-cbt': { startedAt: Date.now() }, 'course-mod1': { startedAt: Date.now() } }, savedAt: Date.now() })]
    )
    await page.clock.install()

    // A Mod 2 area and a Mod 1 area, each with its own module's guidance.
    await openPage(page, '/courses/cbt/m2-eyesight/')
    await expect(page.locator('.plan-step__count')).toHaveText('CBT course · Lesson A.7 · Element A: Introduction')
    // Only CBT's own advice and sources: nothing from the examiners' guidance or the test reports.
    await expect(page.getByRole('region', { name: 'On your CBT' })).toContainText('If you wear glasses or contact lenses')
    await expect(page.getByRole('heading', { name: 'What you’ll learn to do' })).toBeVisible()
    await expect(page.locator('#main')).not.toContainText(/examiner|DT1|DL25|test report|full test/i)
    // The syllabus is written for instructors, so its window says what it means for the learner.
    await page.locator('.plan-source__link').first().click()
    await expect(page.getByRole('dialog')).toContainText('Here’s what it means for you')
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(page.locator('.plan-step__meta')).toContainText('Done')
    await openPage(page, '/courses/cbt/m1-control-throttle/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Throttle')
    await expect(page.locator('.plan-step__meta')).toContainText('Done')

    // The same area in the Module 1 course has no CBT note.
    await openPage(page, '/courses/mod1/m1-control-throttle/')
    await expect(page.getByRole('heading', { name: 'What the examiner is looking for' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'On your CBT' })).toHaveCount(0)

    await openPage(page, '/courses/mod1/')
    // The video, quiz and Highway Code links count there too; its examiner guidance is still to open.
    await expect(page.locator('#lesson-m1-control-throttle')).toContainText(/[1-9] of \d done/)

    // The final quiz draws from both modules' areas.
    await openPage(page, '/courses/cbt/')
    await page.locator('.carry-on').getByRole('link', { name: 'Take the final quiz' }).click()
    const start = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/api/quiz/attempts'))
    await page.getByRole('button', { name: 'Start the quiz' }).click()
    const body = (await start).postDataJSON()
    expect(body.scope).toBe('final')
    expect(body.set).toBe('cbt')
    expect(body.areas).toEqual(expect.arrayContaining(['m1-control-throttle', 'm2-eyesight']))
    expect(body.areas).toHaveLength(new Set(courseAreas(cbt)).size)
    await expect(page.getByRole('heading', { name: 'Question 1 of 40' })).toBeVisible()
    const quiz = (await mockCalls(request, token)).quiz.at(-1)
    expect(quiz.scope).toBe('final')
    const allowed = ['The Highway Code', 'National riding standard', 'CBT syllabus', 'ATB manual']
    expect(quiz.sources.filter((source) => !allowed.includes(source))).toEqual([])
  })

  test('lessons stay locked until the course is started, but progress from elsewhere still counts', async ({ page }, testInfo) => {
    await signIn(page, tagFor('alpha-locked', testInfo))
    // The throttle area, done in the Module 1 course with CBT's own links opened too; the CBT course
    // isn't started.
    const mod1 = courses.mod1
    const throttle = courseLessons(mod1).find((lesson) => lesson.slug === 'm1-control-throttle')
    const cbtThrottle = courseLessons(courses.cbt).find((lesson) => lesson.slug === 'm1-control-throttle')
    const done = [...new Set([...lessonTasks(mod1, throttle), ...lessonTasks(courses.cbt, cbtThrottle)].map((task) => task.key))]
    await page.addInitScript(
      ([key, value]) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value)
      },
      [STORAGE_KEY, JSON.stringify({ done, courses: { 'course-mod1': { startedAt: Date.now() } }, savedAt: Date.now() })]
    )
    await page.clock.install()

    // The overview counts it, but no lesson opens yet.
    await openPage(page, '/courses/cbt/')
    await expect(page.locator('#lesson-m1-control-throttle')).toContainText('Done')
    await expect(page.locator('.course-list a')).toHaveCount(0)
    await expect(page.locator('.course-unit').last()).toContainText('Start the course to take it')

    // A lesson page offers to start the course instead; opening it doesn't count as reading it.
    for (const path of ['/courses/cbt/what-cbt-is/', '/courses/cbt/m1-u-turn/quiz/', '/courses/cbt/final-quiz/']) {
      await openPage(page, path)
      await expect(page.locator('.course-gate')).toContainText('Start the course to open its lessons.')
      await expect(page.locator('.plan-video, .quiz')).toHaveCount(0)
    }
    await openPage(page, '/courses/cbt/what-cbt-is/')
    await expect(page.locator('.course-gate')).toContainText('You’ve already done 1 of its')
    await page.clock.runFor(2000)
    const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY)
    expect(before.done).not.toContain('c:what-cbt-is')

    // Starting here opens this lesson, and now it counts.
    await page.getByRole('button', { name: 'Start the course' }).click()
    await expect(page.locator('.plan-step__meta')).toContainText('Done')
    await expect(page.getByRole('heading', { name: 'The five elements' })).toBeVisible()
    await savedWith(page, 'c:what-cbt-is')
    await openPage(page, '/courses/cbt/')
    await expect(page.locator('#lesson-what-cbt-is')).toHaveAttribute('href', '/courses/cbt/what-cbt-is/')
  })
})
