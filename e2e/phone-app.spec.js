/**
 * What the phone app (drive-equals-balance-app) needs from this site: the way back in after
 * signing in (/app/sign-in/) and the content file (/app-content/v1.json). Not about layout, so
 * they run in one project.
 */
import { expect, test } from '@playwright/test'
import { mockCalls, openPage, signIn } from './pages.js'

test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== 'mobile', 'layout makes no difference'))

const SIGN_IN = '/app/sign-in/'
const link = async (request, query) => (await (await request.get(`${SIGN_IN}${query}`)).text()).match(/id="open" href="([^"]+)"/)?.[1]

test('an app sign-in is handed to the app, not used up by the site', async ({ request }) => {
  // `ml-good` is a link the site itself would swap for a session on any other page.
  const response = await request.get(`${SIGN_IN}?neon_auth_session_verifier=ml-good`, { maxRedirects: 0 })
  expect(response.status()).toBe(200)
  expect(response.headers()['set-cookie'] ?? '').not.toContain('session_token')
  expect(response.headers()['cache-control']).toContain('no-store')
  expect(await response.text()).toContain('href="driveequalsbalance://sign-in?verifier=ml-good"')
})

test('Google coming back keeps the verifier too, even with a challenge cookie in the browser', async ({ request }) => {
  const response = await request.get(`${SIGN_IN}?neon_auth_session_verifier=good`, {
    maxRedirects: 0,
    headers: { cookie: '__Secure-neon-auth.session_challenge=c' },
  })
  expect(response.status()).toBe(200)
  expect(await response.text()).toContain('driveequalsbalance://sign-in?verifier=good')
})

test('a failed sign-in passes its error on, and anything odd becomes a plain failure', async ({ request }) => {
  expect(await link(request, '?error=INVALID_TOKEN')).toBe('driveequalsbalance://sign-in?error=INVALID_TOKEN')
  expect(await link(request, '')).toBe('driveequalsbalance://sign-in?error=link_failed')
  const odd = await link(request, `?neon_auth_session_verifier=${encodeURIComponent('"><script>alert(1)</script>')}`)
  expect(odd).toBe('driveequalsbalance://sign-in?error=link_failed')
})

test('Google sign-in from the app starts here and goes only to Neon Auth', async ({ request }) => {
  const start = (query) => request.get(`/app/google/${query}`, { maxRedirects: 0 })
  const token = '0b8f1c52-7a30-4d1e-9c55-3f2a6f0f1e77'
  const response = await start(`?token=${token}`)
  expect(response.status()).toBe(307)
  expect(response.headers()['location']).toBe(`http://127.0.0.1:3199/neon-auth/sign-in/social/init?token=${token}`)
  expect(response.headers()['cache-control']).toContain('no-store')
  // Anything else goes back to the app as a failure, never on to another address.
  for (const odd of ['', '?token=', `?token=${encodeURIComponent('x&next=https://evil.example')}`, '?token=../../x']) {
    const refused = await start(odd)
    expect(refused.status(), odd).toBe(307)
    expect(new URL(refused.headers()['location'], 'http://x').pathname, odd).toBe('/app/sign-in/')
  }
})

test('the content file has every area, course and topic, with the keys the site ticks', async ({ request }) => {
  const response = await request.get('/app-content/v1.json')
  expect(response.headers()['content-type']).toContain('application/json')
  const content = await response.json()
  expect(content.version).toBe(1)
  expect(content.courses.map((c) => [c.id, c.stage])).toEqual([['course-mod1', 'beta'], ['course-mod2', 'alpha'], ['course-cbt', 'alpha']])
  expect(content.theory.topics).toHaveLength(14)
  expect(content.theory.expect.sections.length).toBeGreaterThan(5)

  const areas = new Map(content.areas.map((area) => [area.id, area]))
  expect(areas.size).toBe(content.areas.length)
  const uTurn = areas.get('m1-u-turn')
  expect(uTurn.tasks[0]).toMatchObject({ kind: 'video', key: 'v:f2rfOIckHlA:0', video: { id: 'f2rfOIckHlA', start: 0 } })
  expect(uTurn.tasks.at(-1)).toEqual({ kind: 'quiz', key: 'q:m1-u-turn', title: 'Quiz', scope: 'm1-u-turn' })

  // Every task's key is one the saved plan accepts (KEY_RE in src/lib/pass-plan-progress.js).
  const lessons = content.courses.flatMap((c) => c.units.flatMap((u) => u.lessons))
  const keys = [...content.areas, ...lessons].flatMap((x) => x.tasks ?? []).map((t) => t.key)
  for (const key of keys) expect(key).toMatch(/^(?:[vg]:[A-Za-z0-9_-]{1,32}(?::\d{1,6})?|[qc]:[a-z0-9-]{1,40})$/)
  for (const lesson of lessons) if (lesson.kind === 'area') expect(areas.has(lesson.area), lesson.slug).toBe(true)

  // Every area lesson in the CBT course has its own advice, tasks and quiz questions, from CBT's own
  // sources and never the tests'; the other courses use their areas'.
  for (const course of content.courses) {
    const isCbt = course.id === 'course-cbt'
    expect(course.quizSet, course.id).toBe(isCbt ? 'cbt' : undefined)
    for (const lesson of course.units.flatMap((u) => u.lessons)) {
      if (lesson.kind !== 'area') continue
      expect(Boolean(lesson.cbt?.onTheDay.length), `${course.id} ${lesson.slug}`).toBe(isCbt)
      if (!isCbt) continue
      const guides = lesson.tasks.filter((task) => task.kind === 'guide')
      expect(guides.length, lesson.slug).toBeGreaterThan(0)
      expect(JSON.stringify([lesson.cbt, guides]), lesson.slug).not.toMatch(/examiner|DT1|DL25|test report/i)
    }
  }
})

/* ——— Progress made in the app while a page here is open ——— */

const CLEARED = 5_000_000_000_000 // later than any clock here
const api = (page, token, method, state) =>
  page.request.fetch('/api/pass-plan', {
    method,
    headers: { Authorization: `Bearer ${token}`, Origin: new URL(page.url()).origin },
    ...(state ? { data: { state } } : {}),
  })

for (const { name, app, has, testDate, cleared } of [
  {
    name: 'progress and a test date from the app are kept, and show here',
    app: (state) => ({ ...state, done: [...state.done, 'c:nerves'], testDate: '2099-03-01' }),
    has: ['c:how-mod1-works', 'c:nerves'],
    testDate: '2099-03-01',
  },
  {
    name: 'a plan cleared elsewhere is not brought back by this page',
    app: () => ({ done: [], courses: {}, clearedAt: CLEARED, savedAt: CLEARED }),
    cleared: true,
  },
]) {
  test(`an open course page: ${name}`, async ({ page, request }, testInfo) => {
    const token = await signIn(page, `app-sync-${testInfo.repeatEachIndex}-${testInfo.retry}-${name.length}`)
    await openPage(page, '/courses/mod1/')
    await page.getByRole('button', { name: 'Start the course' }).click()
    const saved = async () => (await mockCalls(request, token)).passPlan?.at(-1)?.state
    await expect.poll(saved).toMatchObject({ done: ['c:how-mod1-works'] })
    const jwt = await page.evaluate(async () => (await (await fetch('/auth/token/')).json()).token)
    expect((await api(page, jwt, 'PUT', app(await saved()))).status()).toBe(200)

    if (cleared) {
      await page.locator('a[href*="licences-and-bikes"]').first().click()
      await openPage(page, '/courses/mod1/')
      await expect(page.getByRole('button', { name: 'Start the course' })).toBeVisible()
      expect((await saved()).done).toEqual([])
      return
    }
    const saves = async () => (await mockCalls(request, token)).passPlan.length
    const before = await saves()
    await page.locator('a[href*="licences-and-bikes"]').first().click()
    await expect.poll(saves).toBeGreaterThan(before)
    await expect.poll(async () => (await saved()).done).toContain('c:licences-and-bikes')
    const state = await saved()
    for (const key of has) expect(state.done).toContain(key)
    expect(state.testDate).toBe(testDate)
  })
}
