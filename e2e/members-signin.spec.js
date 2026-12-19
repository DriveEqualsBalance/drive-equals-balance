import { expect, test } from '@playwright/test'
import { openPage, SESSION_COOKIE, signIn } from './pages.js'

/*
 * The one sign-in page (/login/): an emailed link or Google, through Neon Auth.
 * The browser talks to Next's /auth/* handler, which these tests stand in for with page.route,
 * so nothing here ever reaches Neon or Google.
 */
const BASE = 'http://localhost:3100'

/**
 * Answers the browser's /auth/* calls. `magicLink` is the HTTP status for "send a link";
 * every request body is recorded by endpoint, e.g. `calls['sign-in/magic-link']`.
 */
async function mockAuth(page, { magicLink = 200 } = {}) {
  const calls = {}
  await page.route(
    (url) => url.pathname.startsWith('/auth/'),
    async (route) => {
      const request = route.request()
      const endpoint = new URL(request.url()).pathname.replace(/^\/auth\//, '')
      let body = null
      try {
        body = request.postDataJSON()
      } catch {
        body = null
      }
      ;(calls[endpoint] ||= []).push(body)
      if (endpoint === 'sign-in/magic-link') {
        return magicLink === 200
          ? route.fulfill({ status: 200, json: { status: true } })
          : route.fulfill({ status: magicLink, json: { code: 'SEND_FAILED', message: 'send failed' } })
      }
      if (endpoint === 'sign-in/social') {
        // No `redirect`, so the page stays put and the test can read what was sent.
        return route.fulfill({ status: 200, json: { url: `${BASE}/login/`, redirect: false } })
      }
      return route.fulfill({ status: 200, json: null })
    }
  )
  return calls
}

async function sendLink(page, email = 'a@example.com') {
  await page.getByLabel('Email address').fill(email)
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click()
}

test.describe('sign-in page', () => {
  test('offers an emailed link and Google', async ({ page }) => {
    await mockAuth(page)
    await openPage(page, '/login/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in or create an account')
    await expect(page.getByLabel('Email address')).toHaveAttribute('type', 'email')
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeVisible()
    await expect(page.getByLabel('Password')).toHaveCount(0)
  })

  test('after sending: "Check your email", a 60-second wait to resend, and back to a different email', async ({ page }) => {
    await page.clock.install()
    const calls = await mockAuth(page)
    await openPage(page, '/login/')
    await sendLink(page)

    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
    await expect(page.getByText('We’ve sent a sign-in link to a@example.com.')).toBeVisible()
    expect(calls['sign-in/magic-link']).toHaveLength(1)
    expect(calls['sign-in/magic-link'][0].email).toBe('a@example.com')

    const again = page.getByRole('button', { name: 'Send another link' })
    await expect(again).toBeDisabled()
    await page.clock.runFor(59_000)
    await expect(again).toBeDisabled()
    await page.clock.runFor(2_000)
    await expect(again).toBeEnabled()
    await again.click()
    await expect.poll(() => calls['sign-in/magic-link'].length).toBe(2)
    expect(calls['sign-in/magic-link'][1].email).toBe('a@example.com')
    await expect(again).toBeDisabled()

    await page.getByRole('button', { name: 'Use a different email' }).click()
    const email = page.getByLabel('Email address')
    await expect(email).toBeFocused()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toHaveCount(0)
  })

  test('a failed send says so in the status region', async ({ page }) => {
    await mockAuth(page, { magicLink: 502 })
    await openPage(page, '/login/')
    await sendLink(page)
    await expect(page.getByRole('status')).toHaveText('We couldn’t send the email. Try again in a minute.')
    await expect(page.getByRole('heading', { name: 'Check your email' })).toHaveCount(0)
  })

  test('an empty email is flagged on the field', async ({ page }) => {
    const calls = await mockAuth(page)
    await openPage(page, '/login/')
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click()
    const email = page.getByLabel('Email address')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toBeFocused()
    await expect(email).toHaveAccessibleDescription('Enter your email address.')
    expect(calls['sign-in/magic-link']).toBeUndefined()
  })

  for (const error of ['expired', 'INVALID_TOKEN']) {
    test(`?error=${error} explains the link has expired`, async ({ page }) => {
      await mockAuth(page)
      await openPage(page, `/login/?error=${error}`)
      await expect(page.getByRole('status')).toHaveText('That link has expired. We can send you a new one.')
    })
  }
})

test.describe('where sign-in returns to (callbackURL)', () => {
  const cases = [
    { next: null, expected: '/members/' },
    { next: '/members/mod-2-roundabouts/', expected: '/members/mod-2-roundabouts/' },
    { next: 'https://evil.example/', expected: '/members/' },
    { next: '//evil.example/', expected: '/members/' },
    { next: '/auth/sign-out', expected: '/members/' },
    { next: '/auth', expected: '/members/' },
    { next: '/\\evil.example/', expected: '/members/' },
    { next: '/%2e%2e/auth/sign-out', expected: '/members/' },
    { next: '/AUTH/sign-out', expected: '/members/' },
    { next: '/%61uth/sign-out', expected: '/members/' },
    { next: '/%2561uth/sign-out', expected: '/members/' },
  ]
  for (const { next, expected } of cases) {
    test(`next=${next} → ${expected}`, async ({ page }) => {
      const calls = await mockAuth(page)
      await openPage(page, next ? `/login/?next=${encodeURIComponent(next)}` : '/login/')
      await sendLink(page)
      await expect.poll(() => calls['sign-in/magic-link']?.length).toBe(1)
      const link = new URL(calls['sign-in/magic-link'][0].callbackURL)
      expect(link.origin).toBe(BASE)
      expect(link.pathname + link.search).toBe(expected)

      await page.getByRole('button', { name: 'Use a different email' }).click()
      await page.getByRole('button', { name: 'Continue with Google' }).click()
      await expect.poll(() => calls['sign-in/social']?.length).toBe(1)
      const google = calls['sign-in/social'][0]
      expect(google.provider).toBe('google')
      const back = new URL(google.callbackURL)
      expect(back.origin).toBe(BASE)
      expect(back.pathname + back.search).toBe(expected)
    })
  }

  test('a failed or used link comes back to the sign-in page', async ({ page }) => {
    const calls = await mockAuth(page)
    await openPage(page, `/login/?next=${encodeURIComponent('/members/')}`)
    await sendLink(page)
    await expect.poll(() => calls['sign-in/magic-link']?.length).toBe(1)
    const back = new URL(calls['sign-in/magic-link'][0].errorCallbackURL)
    expect(back.origin).toBe(BASE)
    expect(back.pathname).toBe('/login/')
    expect(back.searchParams.get('next')).toBe('/members/')
  })
})

test.describe('old auth pages', () => {
  for (const path of ['/signup/', '/forgot-password/', '/reset-password/', '/verify-email/']) {
    test(`${path} → 308 /login/, keeping ?next=`, async ({ request }) => {
      const plain = await request.get(path, { maxRedirects: 0 })
      expect(plain.status()).toBe(308)
      expect(new URL(plain.headers().location, BASE).pathname).toBe('/login/')

      const withNext = await request.get(`${path}?next=%2Fmembers%2F`, { maxRedirects: 0 })
      expect(withNext.status()).toBe(308)
      const location = new URL(withNext.headers().location, BASE)
      expect(location.pathname).toBe('/login/')
      expect(location.searchParams.get('next')).toBe('/members/')
    })
  }
})

test.describe('signed in on the server', () => {
  test('a member page sends Go the session’s JWT and renders signed in', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/members/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back, Sam')
  })

  test('still signed in when Neon refreshes the session while the page renders', async ({ page }) => {
    await signIn(page)
    await page.context().addCookies([
      { name: '__Secure-neon-auth.e2e_refresh', value: '1', domain: 'localhost', path: '/', secure: true, httpOnly: true },
    ])
    await openPage(page, '/members/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back, Sam')
  })

  test('a signed-in member who opens /login/ goes on to next', async ({ page }) => {
    await signIn(page)
    await openPage(page, `/login/?next=${encodeURIComponent('/members/mod-2-roundabouts/')}`)
    await expect(page).toHaveURL(/\/members\/mod-2-roundabouts\/$/)
  })
})

test.describe('back from an emailed link or Google', () => {
  const challenge = { name: '__Secure-neon-auth.session_challenge', value: 'c', domain: 'localhost', path: '/', secure: true, httpOnly: true }

  test('the session verifier is swapped for the session cookie, then the page renders signed in', async ({ page }) => {
    await page.context().addCookies([challenge])
    await openPage(page, '/members/?neon_auth_session_verifier=good')
    await expect(page).toHaveURL(/\/members\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back, Sam')
  })

  test('an emailed link’s verifier is swapped without a challenge cookie, then the page renders signed in', async ({ page }) => {
    await openPage(page, '/members/?neon_auth_session_verifier=ml-good')
    await expect(page).toHaveURL(/\/members\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back, Sam')
  })

  test('an emailed link opened from a mail site (its Referer) still signs in', async ({ page }) => {
    await page.setExtraHTTPHeaders({ referer: 'https://mail.example.com/inbox' })
    await openPage(page, '/members/?neon_auth_session_verifier=ml-good')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back, Sam')
  })

  test('an emailed link for the sign-in page itself signs in and goes on to next', async ({ page }) => {
    await openPage(page, '/login/?next=%2Faccount%2F&neon_auth_session_verifier=ml-good')
    await expect(page).toHaveURL(/\/account\/$/)
  })

  test('a spent emailed link ends on the sign-in page saying the link has expired', async ({ page }) => {
    await openPage(page, '/members/?neon_auth_session_verifier=ml-used')
    await expect(page).toHaveURL((url) => url.pathname === '/login/')
    await expect(page.getByRole('status')).toHaveText('That link has expired. We can send you a new one.')
    expect(new URL(page.url()).searchParams.get('next')).toBe('/members/')
  })

  const OTHER_BROWSER = 'That link was opened in a different browser. Open it in the browser you asked from, or send a new link here.'

  test('a link opened in a different browser (no challenge cookie) says so on the sign-in page', async ({ page }) => {
    await openPage(page, '/members/?neon_auth_session_verifier=good')
    await expect(page).toHaveURL((url) => url.pathname === '/login/')
    await expect(page.getByRole('status')).toHaveText(OTHER_BROWSER)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in or create an account')
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible()
    expect(new URL(page.url()).searchParams.get('next')).toBe('/members/')
  })

  test('the same, when the link was for the sign-in page itself', async ({ page }) => {
    await openPage(page, '/login/?neon_auth_session_verifier=good')
    await expect(page.getByRole('status')).toHaveText(OTHER_BROWSER)
  })

  test('the sign-in page’s next= leaves out Neon’s error and verifier', async ({ request }) => {
    const response = await request.get('/members/mod-2-roundabouts/?a=1&error=INVALID_TOKEN&neon_auth_session_verifier=x', {
      maxRedirects: 0,
    })
    expect(response.status()).toBe(307)
    const login = new URL(response.headers().location, BASE)
    expect(login.pathname).toBe('/login/')
    expect(login.searchParams.get('next')).toBe('/members/mod-2-roundabouts/?a=1')
    expect(login.searchParams.get('error')).toBe('INVALID_TOKEN')
  })

  test('a spent verifier ends on the sign-in page, not signed in', async ({ page }) => {
    await page.context().addCookies([challenge])
    await openPage(page, '/members/?neon_auth_session_verifier=used')
    await expect(page).toHaveURL((url) => url.pathname === '/login/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in or create an account')
    await expect(page.getByRole('status')).toHaveText('That didn’t work. Please try again.')
  })
})

test.describe('Neon Auth handler', () => {
  test('is mounted at /auth/* under trailingSlash: get-session answers without a redirect', async ({ request }) => {
    const signedOut = await request.get('/auth/get-session', { maxRedirects: 0 })
    expect(signedOut.status()).toBe(200)

    const response = await request.get('/auth/get-session', {
      maxRedirects: 0,
      headers: { Cookie: `${SESSION_COOKIE}=e2e-member` },
    })
    expect(response.status()).toBe(200)
    const body = await response.json()
    expect(body.user.email).toBe('rider@example.com')
  })
})
