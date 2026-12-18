import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { mockCalls, openPage, signIn } from './pages.js'

/*
 * The welcome step (docs/superpowers/specs/2026-12-18-welcome-first-name-design.md): a signed-in
 * member with no name is asked for their first name before any member page. Sessions tagged
 * `noname` in e2e/mock-api.mjs have no name until update-user sets one.
 */
const nameless = () => `noname-${randomUUID().slice(0, 8)}`
const HEADING = 'What should we call you?'

test.describe('welcome step', () => {
  for (const path of ['/members/', '/members/mod-2-roundabouts/', '/account/']) {
    test(`a member with no name opening ${path} is asked for their first name first`, async ({ page }) => {
      await signIn(page, nameless())
      await openPage(page, path)
      await expect(page).toHaveURL((url) => url.pathname === '/welcome/' && url.searchParams.get('next') === path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(HEADING)
      await expect(page.getByLabel('First name')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible()
    })
  }

  test('saving the first name goes to Neon, then on to the members page with a first-visit greeting', async ({ page, request }) => {
    const token = await signIn(page, nameless())
    await openPage(page, '/members/')
    await page.getByLabel('First name').fill('  Jo  ')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/members/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome, Jo')
    expect((await mockCalls(request, token)).updateUser).toEqual([{ name: 'Jo' }])
  })

  test('then on to the page they asked for', async ({ page }) => {
    await signIn(page, nameless())
    await openPage(page, '/members/mod-2-roundabouts/')
    await page.getByLabel('First name').fill('Jo')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page).toHaveURL((url) => url.pathname === '/members/mod-2-roundabouts/')
  })

  test('an empty name is flagged on the field and nothing is saved', async ({ page, request }) => {
    const token = await signIn(page, nameless())
    await openPage(page, '/welcome/')
    await page.getByLabel('First name').fill('   ')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.locator('#welcome-name-error')).toHaveText('Enter your first name.')
    await expect(page.getByLabel('First name')).toBeFocused()
    await expect(page).toHaveURL((url) => url.pathname === '/welcome/')
    expect((await mockCalls(request, token)).updateUser).toBeUndefined()
  })

  test('a name over 80 characters is flagged', async ({ page }) => {
    await signIn(page, nameless())
    await openPage(page, '/welcome/')
    await page.getByLabel('First name').evaluate((input) => input.removeAttribute('maxlength'))
    await page.getByLabel('First name').fill('J'.repeat(81))
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.locator('#welcome-name-error')).toHaveText('Use 80 characters or fewer.')
  })

  test('a failed save says so and stays on the page', async ({ page }) => {
    await signIn(page, nameless())
    await openPage(page, '/welcome/')
    await page.route('**/auth/update-user', (route) => route.fulfill({ status: 500, json: { code: 'INTERNAL' } }))
    await page.getByLabel('First name').fill('Jo')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.locator('#welcome-status')).toHaveText('We couldn’t save your name. Please try again.')
    await expect(page).toHaveURL((url) => url.pathname === '/welcome/')
  })

  test('a member who already has a name goes straight on to next', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/welcome/?next=%2Faccount%2F')
    await expect(page).toHaveURL((url) => url.pathname === '/account/')
  })

  test('next must be a page on this site', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/welcome/?next=https%3A%2F%2Fevil.example%2F')
    await expect(page).toHaveURL((url) => url.pathname === '/members/')
  })

  test('signed out, it asks to sign in and comes back here', async ({ page }) => {
    await openPage(page, '/welcome/?next=%2Faccount%2F')
    await expect(page).toHaveURL((url) => url.pathname === '/login/')
    expect(new URL(page.url()).searchParams.get('next')).toBe('/welcome/?next=%2Faccount%2F')
  })
})

test.describe('account page first name', () => {
  test('is required: clearing it is flagged and nothing is saved', async ({ page, request }) => {
    const token = await signIn(page, `name-${randomUUID().slice(0, 8)}`)
    await openPage(page, '/account/')
    await expect(page.getByLabel('First name')).toHaveValue('Sam')
    await page.getByLabel('First name').fill('')
    await page.getByRole('button', { name: 'Save name' }).click()
    await expect(page.locator('#profile-name-error')).toHaveText('Enter your first name.')
    expect((await mockCalls(request, token)).updateUser).toBeUndefined()
  })
})
