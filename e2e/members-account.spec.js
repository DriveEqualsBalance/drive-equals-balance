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
    await expect(page.getByLabel('Display name')).toHaveValue('Sam')
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign out everywhere' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Delete account' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible()
    await expect(page.locator('input[type="password"]')).toHaveCount(0)
    await expect(page.getByText(/password/i)).toHaveCount(0)
  })

  test('saving the name goes to Neon (updateUser)', async ({ page, request }) => {
    const token = await signIn(page, tag('name'))
    await openPage(page, '/account/')
    await page.getByLabel('Display name').fill('Sam Rider')
    await page.getByRole('button', { name: 'Save name' }).click()
    await expect(page.locator('#profile-status')).toHaveText('Name saved.')
    expect((await mockCalls(request, token)).updateUser).toEqual([{ name: 'Sam Rider' }])
  })

  test('Sign out ends the Neon session and lands on the home page', async ({ page, request }) => {
    const token = await signIn(page, tag('out'))
    await openPage(page, '/account/')
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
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
  })

  test('signed in just now: Go deletes once, the session is cleared, "Your account has been deleted."', async ({ page, request }) => {
    const token = await signIn(page, tag('fresh'))
    await openPage(page, '/account/')
    await startDelete(page)
    await page.waitForURL((url) => url.pathname === '/login/' && url.searchParams.get('deleted') === '1')
    await expect(page.getByRole('status')).toHaveText('Your account has been deleted.')
    expect((await mockCalls(request, token)).deleteData).toHaveLength(1)
    expect(await sessionCookie(page)).toBeUndefined()
  })

  test('Neon’s delete fails after our data is gone: "Try again" finishes the job', async ({ page, request }) => {
    const token = await signIn(page, tag('fresh-retry'))
    await openPage(page, '/account/')
    const dialog = await startDelete(page)
    await expect(dialog).toContainText('We couldn’t finish deleting your account.')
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

  test('the delete route refuses a POST without a same-origin Origin (403)', async ({ playwright }) => {
    const token = `e2e-member.${tag('fresh-origin')}`
    const cookie = `${SESSION_COOKIE}=${token}`
    const api = await playwright.request.newContext({ baseURL: BASE })
    for (const headers of [{ Cookie: cookie }, { Cookie: cookie, Origin: 'https://evil.example' }]) {
      const response = await api.post('/account/delete/', { headers, maxRedirects: 0 })
      expect(response.status()).toBe(403)
    }
    expect((await mockCalls(api, token)).deleteData).toBeUndefined()
    await api.dispose()
  })
})

test.describe('marking progress', () => {
  test('sends Go the session’s Neon token as a Bearer', async ({ page, request }) => {
    const token = await signIn(page, tag('progress'))
    await openPage(page, '/members/mod-2-roundabouts/')
    await page.getByRole('button', { name: 'Mark as complete' }).click()
    await expect(page.getByRole('button', { name: 'Completed' })).toBeVisible()
    expect((await mockCalls(request, token)).progress).toEqual([{ completed: true }])
  })
})
