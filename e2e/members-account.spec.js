import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { mockCalls, openPage, SESSION_COOKIE, signIn } from './pages.js'

/*
 * The account page on Neon Auth: name, sign out, sign out everywhere, delete.
 * The browser's /auth/* calls go through Next's real Neon Auth handler to the mock API's Neon
 * stand-in (e2e/mock-api.mjs), except where a test answers them itself with page.route.
 * Deleting goes POST /account/delete/ (Next) → DELETE /api/account/data (Go, the mock here).
 */
const BASE = 'http://localhost:3100'

/** A session tag of its own, so parallel tests don't share the mock's per-session state. */
const tag = (kind) => `${kind}-${randomUUID().slice(0, 8)}`

const sessionCookie = async (page) => (await page.context().cookies()).find((cookie) => cookie.name === SESSION_COOKIE)
const neonCookies = async (page) =>
  (await page.context().cookies()).filter((cookie) => cookie.name.startsWith('__Secure-neon-auth.')).map((cookie) => cookie.name)

/** Neon's cached session copies, as its handler leaves them in a signed-in browser. */
async function addSessionData(page) {
  await page.context().addCookies(
    ['__Secure-neon-auth.session_data', '__Secure-neon-auth.local.session_data'].map((name) => ({
      name,
      value: 'e2e',
      domain: 'localhost',
      path: '/',
      secure: true,
      httpOnly: true,
      sameSite: 'Lax',
    }))
  )
}

async function startDelete(page) {
  await page.getByRole('button', { name: 'Delete my account' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Delete my account' }).click()
  return dialog
}

/** Answers the browser's sign-in calls (link and Google) and records their bodies. */
async function mockSignIn(page) {
  const calls = {}
  await page.route(
    (url) => url.pathname.startsWith('/auth/sign-in/'),
    async (route) => {
      const request = route.request()
      const endpoint = new URL(request.url()).pathname.replace(/^\/auth\//, '')
      ;(calls[endpoint] ||= []).push(request.postDataJSON())
      if (endpoint === 'sign-in/social') return route.fulfill({ status: 200, json: { url: `${BASE}/account/`, redirect: false } })
      return route.fulfill({ status: 200, json: { status: true } })
    }
  )
  return calls
}

test.describe('account page', () => {
  test('has the name, sign out, sign out everywhere and delete; nothing about passwords', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/account/')
    await expect(page.getByLabel('First name')).toHaveValue('Sam')
    await expect(page.locator('#main').getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign out everywhere' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Delete account' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible()
    await expect(page.locator('input[type="password"]')).toHaveCount(0)
    await expect(page.getByText(/password/i)).toHaveCount(0)
  })

  test('saving the name goes to Neon (updateUser)', async ({ page, request }) => {
    const token = await signIn(page, tag('name'))
    await openPage(page, '/account/')
    await page.getByLabel('First name').fill('Sam Rider')
    await page.getByRole('button', { name: 'Save name' }).click()
    await expect(page.locator('#profile-status')).toHaveText('Name saved.')
    expect((await mockCalls(request, token)).updateUser).toEqual([{ name: 'Sam Rider' }])
  })

  test('Sign out ends the Neon session and lands on the home page', async ({ page, request }) => {
    const token = await signIn(page, tag('out'))
    await openPage(page, '/account/')
    await page.locator('#main').getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.waitForURL((url) => url.pathname === '/')
    expect(await sessionCookie(page)).toBeUndefined()
    expect((await mockCalls(request, token)).signOut).toHaveLength(1)
  })

  test('Sign out everywhere revokes every Neon session', async ({ page, request }) => {
    const token = await signIn(page, tag('everywhere'))
    await openPage(page, '/account/')
    await page.getByRole('button', { name: 'Sign out everywhere' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out everywhere' }).click()
    await page.waitForURL((url) => url.pathname === '/login/')
    await expect(page.getByRole('status')).toHaveText('You’ve been signed out on every device.')
    expect((await mockCalls(request, token)).revokeSessions).toHaveLength(1)
    expect(await sessionCookie(page)).toBeUndefined()
  })
})

test.describe('deleting an account', () => {
  test('signed in 11 minutes ago: sign in again first, by link or Google, back to the delete step', async ({ page, request }) => {
    const token = await signIn(page, tag('stale'))
    const calls = await mockSignIn(page)
    await openPage(page, '/account/')
    const dialog = await startDelete(page)
    await expect(dialog).toContainText('For your security, sign in again to delete your account')
    // Next's own check: Go isn't asked.
    expect((await mockCalls(request, token)).deleteData).toBeUndefined()

    await dialog.getByRole('button', { name: 'Email me a sign-in link' }).click()
    await expect(dialog).toContainText('We’ve sent a sign-in link to rider@example.com.')
    expect(calls['sign-in/magic-link'][0].email).toBe('rider@example.com')
    const link = new URL(calls['sign-in/magic-link'][0].callbackURL)
    expect(link.origin).toBe(BASE)
    expect(link.pathname + link.search).toBe('/account/?delete=1')

    await dialog.getByRole('button', { name: 'Continue with Google' }).click()
    await expect.poll(() => calls['sign-in/social']?.length).toBe(1)
    const google = new URL(calls['sign-in/social'][0].callbackURL)
    expect(google.pathname + google.search).toBe('/account/?delete=1')
  })

  test('Go says the sign-in is too old: the same sign-in-again step', async ({ page, request }) => {
    const token = await signIn(page, tag('fresh-reauth'))
    await openPage(page, '/account/')
    const dialog = await startDelete(page)
    await expect(dialog).toContainText('For your security, sign in again to delete your account')
    expect((await mockCalls(request, token)).deleteData).toHaveLength(1)
  })

  test('back from signing in again (?delete=1): the delete step is open', async ({ page }) => {
    await signIn(page, tag('fresh'))
    await openPage(page, '/account/?delete=1')
    await expect(page.getByRole('dialog')).toContainText('Delete your account?')
    // Everything Go's DeleteAccountData removes is named, on the page and in the dialog.
    await expect(page.locator('.panel--danger .panel__lede')).toContainText('your progress, your Pass Plan and your theory test results')
    await expect(page.getByRole('dialog')).toContainText('your progress, your Pass Plan and your theory test results')
  })

  test('signed in just now: Go deletes once, every Neon cookie is cleared, "Your account has been deleted."', async ({ page, request }) => {
    const token = await signIn(page, tag('fresh'))
    await addSessionData(page)
    await openPage(page, '/account/')
    expect(await neonCookies(page)).toContain('__Secure-neon-auth.session_data')
    await startDelete(page)
    await page.waitForURL((url) => url.pathname === '/login/' && url.searchParams.get('deleted') === '1')
    await expect(page.getByRole('status')).toHaveText('Your account has been deleted.')
    // Next's server-side call to Go carries the browser's (already checked) Origin: Go refuses
    // an unsafe request without one, server-to-server included.
    expect((await mockCalls(request, token)).deleteData).toEqual([{ origin: BASE }])
    expect(await neonCookies(page)).toEqual([])
  })

  test('the session has gone by the time Delete is pressed: never "deleted", sent to sign in and back', async ({ page, request }) => {
    const token = await signIn(page, tag('fresh-gone'))
    await openPage(page, '/account/')
    await page.context().clearCookies({ name: SESSION_COOKIE })
    await startDelete(page)
    await page.waitForURL((url) => url.pathname === '/login/')
    const url = new URL(page.url())
    expect(url.searchParams.get('next')).toBe('/account/?delete=1')
    expect(url.searchParams.has('deleted')).toBe(false)
    await expect(page.getByText('Your account has been deleted.')).toHaveCount(0)
    expect((await mockCalls(request, token)).deleteData).toBeUndefined()
  })

  test('Go can’t be reached: we couldn’t confirm it, try again', async ({ page }) => {
    await signIn(page, tag('fresh-down'))
    await openPage(page, '/account/')
    const dialog = await startDelete(page)
    // The connection may have dropped after Go finished, so never claim nothing was deleted.
    await expect(dialog).toContainText('We couldn’t confirm your account was deleted. Try again.')
    await expect(dialog).not.toContainText('Nothing was deleted')
    await expect(dialog).not.toContainText('already gone')
    expect(await sessionCookie(page)).toBeDefined()
  })

  test('Neon’s delete fails after our data is gone: "Try again" finishes the job', async ({ page, request }) => {
    const token = await signIn(page, tag('fresh-retry'))
    await openPage(page, '/account/')
    const dialog = await startDelete(page)
    await expect(dialog).toContainText('We couldn’t finish deleting your account. Your progress, Pass Plan and theory test results are already gone')
    expect(await sessionCookie(page)).toBeDefined()
    await dialog.getByRole('button', { name: 'Try again' }).click()
    await page.waitForURL((url) => url.pathname === '/login/' && url.searchParams.get('deleted') === '1')
    await expect(page.getByRole('status')).toHaveText('Your account has been deleted.')
    expect((await mockCalls(request, token)).deleteData).toHaveLength(2)
    expect(await sessionCookie(page)).toBeUndefined()
  })

  test('deleting switched off in Go: says so plainly', async ({ page }) => {
    await signIn(page, tag('fresh-off'))
    await openPage(page, '/account/')
    const dialog = await startDelete(page)
    await expect(dialog).toContainText('Deleting accounts isn’t available right now.')
    expect(await sessionCookie(page)).toBeDefined()
  })

  test('the delete route refuses a POST without a same-origin Origin (403), and accepts this site’s', async ({ playwright }) => {
    const token = `e2e-member.${tag('fresh-origin')}`
    const cookie = `${SESSION_COOKIE}=${token}`
    const api = await playwright.request.newContext({ baseURL: BASE })
    const origins = [undefined, 'https://evil.example', 'null', 'http://localhost:3101', 'https://localhost:3100']
    for (const headers of origins.map((Origin) => (Origin ? { Cookie: cookie, Origin } : { Cookie: cookie }))) {
      const response = await api.post('/account/delete/', { headers, maxRedirects: 0 })
      expect(response.status(), JSON.stringify(headers)).toBe(403)
    }
    // The same request from this site is accepted (Go then answers it).
    const ok = await api.post('/account/delete/', { headers: { Cookie: cookie, Origin: BASE }, maxRedirects: 0 })
    expect(await ok.json()).toEqual({ reason: 'deleted' })
    expect((await mockCalls(api, token)).deleteData).toHaveLength(1)
    await api.dispose()
  })
})

test.describe('marking progress', () => {
  test('sends Go the session’s Neon token as a Bearer', async ({ page, request }) => {
    const token = await signIn(page, tag('progress'))
    await openPage(page, '/members/mod-2-roundabouts/')
    await page.getByRole('button', { name: 'Mark as complete' }).click()
    await expect(page.getByRole('button', { name: 'Completed' })).toBeVisible()
    const calls = await mockCalls(request, token)
    expect(calls.progress).toEqual([{ completed: true }])
    expect(calls.badOrigin).toBeUndefined()
  })

  test('the browser’s Bearer is the JWT from /auth/token, not the session token, with this site’s Origin', async ({ page, request }) => {
    const token = await signIn(page, tag('progress-jwt'))
    const sent = []
    page.on('request', (req) => {
      if (req.url().includes('/api/progress/')) sent.push(req.headers())
    })
    await openPage(page, '/members/mod-2-roundabouts/')
    await page.getByRole('button', { name: 'Mark as complete' }).click()
    await expect(page.getByRole('button', { name: 'Completed' })).toBeVisible()
    expect(sent).toHaveLength(1)
    const bearer = sent[0].authorization.replace(/^Bearer /, '')
    expect(bearer).not.toBe(token)
    expect(bearer.split('.')).toHaveLength(3)
    const claims = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString())
    expect(claims).not.toHaveProperty('sid')
    expect(claims).not.toHaveProperty('jti')
    expect(sent[0].origin).toBe(BASE)
    expect((await mockCalls(request, token)).progress).toEqual([{ completed: true }])
  })
})

test.describe('the mock behaves like Neon and Go', () => {
  test('the session token is not a JWT Go accepts, and unsafe /api/* calls need this site’s Origin', async ({ request }) => {
    const token = `e2e-member.${tag('fidelity')}`
    const session = await request.get('/auth/get-session', { headers: { Cookie: `${SESSION_COOKIE}=${token}` } })
    expect((await session.json()).session.token).toBe(token)
    const jwt = (await (await request.get('/auth/token', { headers: { Cookie: `${SESSION_COOKIE}=${token}` } })).json()).token
    expect(jwt).not.toBe(token)

    const API = 'http://127.0.0.1:3199'
    const asSession = await request.get(`${API}/api/me`, { headers: { Authorization: `Bearer ${token}` } })
    expect((await asSession.json()).user).toBeNull()
    const asJwt = await request.get(`${API}/api/me`, { headers: { Authorization: `Bearer ${jwt}` } })
    expect((await asJwt.json()).user.id).toBe('u_e2e')

    const put = (headers) => request.put(`${API}/api/progress/mod-2-roundabouts`, { headers, data: { completed: true } })
    expect((await put({ Authorization: `Bearer ${jwt}` })).status()).toBe(403)
    expect((await put({ Authorization: `Bearer ${jwt}`, Origin: 'https://evil.example' })).status()).toBe(403)
    expect((await put({ Authorization: `Bearer ${token}`, Origin: BASE })).status()).toBe(401)
    expect((await put({ Authorization: `Bearer ${jwt}`, Origin: BASE })).status()).toBe(200)
  })
})
