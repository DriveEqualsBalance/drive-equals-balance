import { expect, test } from '@playwright/test'
import { openPage, SESSION_COOKIE, signIn } from './pages.js'

test.describe('hero video toggle', () => {
  test('stays paused under reduced motion until the visitor presses play', async ({ page }) => {
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Pause background video' })
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(await page.locator('.hero__media').evaluate((v) => v.paused)).toBe(true)

    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })

  test('plays by default when motion is allowed, and the visitor can pause it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Pause background video' })
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => page.locator('.hero__media').evaluate((v) => v.paused)).toBe(true)
  })
})

test.describe('mobile menu', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'the menu toggle only shows below 769px')
  })

  test('Escape closes the menu and returns focus to the toggle', async ({ page }) => {
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Menu' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await page.getByRole('navigation', { name: 'Site' }).getByRole('link').first().focus()
    await page.keyboard.press('Escape')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).toBeFocused()
  })

  test('widening past the mobile breakpoint closes the menu', async ({ page }) => {
    await openPage(page, '/')
    const toggle = page.getByRole('button', { name: 'Menu' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')

    // Hidden at this width, so it drops out of role queries; find it by class.
    const hiddenToggle = page.locator('.site-nav__toggle')
    await page.setViewportSize({ width: 1024, height: 812 })
    await expect(hiddenToggle).toBeHidden()
    await expect(hiddenToggle).toHaveAttribute('aria-expanded', 'false')

    await page.setViewportSize({ width: 375, height: 812 })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('Projects in the nav', () => {
  test('opens to Project R1, marks it current on its page, and Escape closes it', async ({ page }) => {
    await openPage(page, '/r1-series/')
    const nav = page.getByRole('navigation', { name: 'Site' })
    // At 768px and below the links sit behind the menu button.
    const menu = page.getByRole('button', { name: 'Menu' })
    const inSheet = await menu.isVisible()
    if (inSheet) await menu.click()
    const projects = nav.getByRole('button', { name: 'Projects' })
    await expect(projects).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.getByRole('link', { name: 'Project R1' })).toBeHidden()

    await projects.click()
    await expect(projects).toHaveAttribute('aria-expanded', 'true')
    const r1 = nav.getByRole('link', { name: 'Project R1' })
    await expect(r1).toHaveAttribute('href', '/r1-series.html')
    await expect(r1).toHaveAttribute('aria-current', 'page')

    await r1.focus()
    await page.keyboard.press('Escape')
    await expect(projects).toHaveAttribute('aria-expanded', 'false')
    await expect(projects).toBeFocused()
    // On phones Escape closes the group only, not the menu around it.
    if (inSheet) await expect(menu).toHaveAttribute('aria-expanded', 'true')
  })

  test('a click outside closes it', async ({ page }) => {
    await openPage(page, '/')
    const menu = page.getByRole('button', { name: 'Menu' })
    if (await menu.isVisible()) await menu.click()
    const projects = page.getByRole('navigation', { name: 'Site' }).getByRole('button', { name: 'Projects' })
    await projects.click()
    await expect(projects).toHaveAttribute('aria-expanded', 'true')
    // Near the bottom, clear of the menu sheet on narrow screens.
    await page.mouse.click(10, page.viewportSize().height - 20)
    // On narrow screens the click closes the menu sheet too, which hides the button from role queries.
    await expect(page.locator('.site-nav__group-toggle')).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('account in the nav', () => {
  test('signed out: the nav offers "Sign in"', async ({ page }) => {
    await openPage(page, '/pass-plan/')
    const header = page.locator('header.site-nav')
    // Below 769px the link sits in the closed drop-down, out of role queries; find it by its href.
    await expect(header.locator('a[href="/login/"]')).toHaveText('Sign in')
  })

  test('signed out: no member nav', async ({ page }) => {
    for (const path of ['/pass-plan/', '/courses/mod1/']) {
      await openPage(page, path)
      await expect(page.locator('header.site-nav')).toBeVisible()
      await expect(page.locator('.member-nav')).toBeHidden()
    }
  })

  test('signed in: the member nav replaces the top bar, with My ride first and a Courses section', async ({ page }) => {
    await signIn(page)
    for (const path of ['/members/', '/pass-plan/', '/?view=site', '/courses/mod1/']) {
      await openPage(page, path)
      await expect(page.locator('header.site-nav')).toBeHidden()
      const toggle = page.locator('.member-nav__toggle')
      if (await toggle.isVisible()) {
        await toggle.click()
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
      }
      const nav = page.getByRole('navigation', { name: 'Member' })
      const firstLink = nav.getByRole('link').first()
      await expect(firstLink).toHaveText('My Ride')
      await expect(firstLink).toHaveAttribute('href', '/members/')
      if (path === '/members/') await expect(firstLink).toHaveAttribute('aria-current', 'page')
      else await expect(firstLink).not.toHaveAttribute('aria-current')

      await expect(nav.getByRole('link', { name: /Pass Plan/ }).locator('.badge--beta')).toHaveText('Beta')
      const courses = nav.getByRole('list', { name: 'Courses' })
      const course = courses.getByRole('link', { name: /Module 1 course/ })
      await expect(course).toHaveAttribute('href', '/courses/mod1/')
      await expect(course.locator('.badge--beta')).toHaveText('Beta')
      if (path === '/courses/mod1/') await expect(course).toHaveAttribute('aria-current', 'page')
      else await expect(course).not.toHaveAttribute('aria-current')
    }
  })

  test('signed in: wide screens get a sidebar, narrow ones a Menu button that Escape closes', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/account/')
    const toggle = page.locator('.member-nav__toggle')
    const nav = page.getByRole('navigation', { name: 'Member' })
    const wide = (page.viewportSize()?.width ?? 0) >= 1024
    if (wide) {
      await expect(toggle).toBeHidden()
      const box = await page.locator('.member-nav').boundingBox()
      expect(box?.x).toBe(0)
      expect(box?.height).toBe(page.viewportSize()?.height)
      // The page starts to the right of the sidebar.
      const main = await page.locator('#main').boundingBox()
      expect(main?.x).toBeGreaterThanOrEqual(box?.width ?? 0)
    } else {
      await expect(nav.getByRole('link', { name: 'My Ride' })).toBeHidden()
      await toggle.click()
      await expect(nav.getByRole('link', { name: 'My Ride' })).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await expect(toggle).toBeFocused()
      await expect(nav.getByRole('link', { name: 'My Ride' })).toBeHidden()
      await toggle.click()
    }
    await expect(nav.getByText('rider@example.com')).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Account settings' })).toHaveAttribute('aria-current', 'page')
  })

  test('static pages show the member nav from the sign-in hint before any script runs', async ({ page }) => {
    // The proxy sets the display-only hint next to the Neon session cookie.
    await signIn(page)
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const nav = document.querySelector('.member-nav')
        window.__memberNavBeforeHydration = nav ? getComputedStyle(nav).display : 'missing'
      })
    })
    await openPage(page, '/r1-series/')
    expect(await page.evaluate(() => window.__memberNavBeforeHydration)).not.toBe('none')
    await expect(page.locator('header.site-nav')).toBeHidden()
    await expect(page.locator('.member-nav__brand')).toBeVisible()
  })

  test('Sign out signs out and lands on the home page', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/members/')
    const toggle = page.locator('.member-nav__toggle')
    if (await toggle.isVisible()) await toggle.click()
    const signOut = page.waitForRequest((request) => new URL(request.url()).pathname === '/auth/sign-out')
    await page.locator('.member-nav').getByRole('button', { name: 'Sign out' }).click()
    expect((await signOut).method()).toBe('POST')
    await page.waitForURL((url) => url.pathname === '/')
    const cookies = await page.context().cookies()
    expect(cookies.find((cookie) => cookie.name === SESSION_COOKIE)).toBeUndefined()
    await expect(page.locator('header.site-nav')).toHaveAttribute('data-auth', 'out')
    await expect(page.locator('header.site-nav')).toBeVisible()
  })
})

test.describe('members on the home page and the members area', () => {
  test('signed out: the home page offers a free account and keeps "Watch free lessons" in the hero', async ({ page }) => {
    await openPage(page, '/')
    const section = page.locator('#members')
    await expect(section.getByRole('link', { name: 'Create a free account' })).toHaveAttribute('href', '/login/')
    await expect(section.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login/')
    await expect(section.getByRole('link', { name: 'Go to My ride' })).toBeHidden()
    await expect(page.locator('.hero__actions').getByRole('link', { name: 'Watch free lessons' })).toBeVisible()
    await expect(page.locator('.hero__actions').getByRole('link', { name: 'My ride' })).toBeHidden()
  })

  test('signed in (hint): the public home page links to My ride before any script runs', async ({ page }) => {
    await signIn(page)
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        window.__htmlAuthBeforeHydration = document.documentElement.dataset.auth
      })
    })
    await openPage(page, '/?view=site')
    expect(await page.evaluate(() => window.__htmlAuthBeforeHydration)).toBe('in')
    const section = page.locator('#members')
    await expect(section.getByRole('link', { name: 'Go to My ride' })).toHaveAttribute('href', '/members/')
    await expect(section.getByRole('link', { name: 'Create a free account' })).toBeHidden()
    await expect(page.locator('.hero__actions').getByRole('link', { name: 'My ride' })).toBeVisible()
    await expect(page.locator('.hero__actions').getByRole('link', { name: 'Watch free lessons' })).toBeHidden()
  })

  test('signed in: the home page is My ride, and section links still reach the public page', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/')
    await expect(page).toHaveURL(/\/members\/$/)
    await expect(page).toHaveTitle(/^My ride/)
    const nav = page.locator('.member-nav')
    await expect(nav.locator('.member-nav__brand')).toHaveAttribute('href', '/members/')
    // The public site's sections are for visitors: not in the member nav.
    for (const name of ['Home', 'Mission', 'Lessons', 'Project R1']) {
      await expect(nav.getByRole('link', { name, exact: true })).toHaveCount(0)
    }
    await page.getByRole('link', { name: 'Partner with Drive Equals Balance' }).click()
    await expect(page).toHaveURL(/\/\?view=site#partner$/)
    await expect(page.locator('#partner')).toBeVisible()
  })

  test('signed out: the home page stays put, with plain section links', async ({ page }) => {
    await openPage(page, '/')
    await expect(page).toHaveURL((url) => url.pathname === '/')
    await expect(page.locator('.site-nav__list a', { hasText: 'Lessons' })).toHaveAttribute('href', '/#lessons')
  })

  test('without a pass plan, the members area invites you to build one', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/members/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back, Sam')
    await expect(page.getByRole('heading', { name: 'Your pass plan', level: 2 })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Build my pass plan' })).toHaveAttribute('href', '/pass-plan/')
  })

  test('a brand-new member is welcomed, not welcomed back', async ({ page }) => {
    await signIn(page)
    await openPage(page, '/members/?welcome=1')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome, Sam')
    await expect(page.locator('.member-hero__lede')).toBeVisible()
  })
})

test.describe('site nav', () => {
  test('switches to the light bar past the hero and back to dark over the footer, without scroll listeners', async ({
    page,
  }) => {
    // Count scroll listeners on the window (React's own delegated listener sits on the document).
    await page.addInitScript(() => {
      window.__scrollListeners = 0
      const add = window.addEventListener.bind(window)
      window.addEventListener = (type, ...rest) => {
        if (type === 'scroll') window.__scrollListeners++
        return add(type, ...rest)
      }
    })
    await openPage(page, '/')
    const nav = page.locator('header.site-nav')
    await expect(nav).not.toHaveClass(/site-nav--on-light/)

    await page.locator('#mission').scrollIntoViewIfNeeded()
    await expect(nav).toHaveClass(/site-nav--on-light/)

    // At the bottom the bar is dark only if the footer reaches up under it: on tall windows the
    // footer is shorter than the space below the bar, so the bar stays light over Partner.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const footerUnderBar = await page.evaluate(
      () =>
        document.querySelector('.site-footer').getBoundingClientRect().top <
        document.querySelector('.site-nav__bar').getBoundingClientRect().bottom
    )
    if (footerUnderBar) await expect(nav).not.toHaveClass(/site-nav--on-light/)
    else await expect(nav).toHaveClass(/site-nav--on-light/)

    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(nav).not.toHaveClass(/site-nav--on-light/)
    expect(await page.evaluate(() => window.__scrollListeners)).toBe(0)
  })

  for (const [path, ids] of [
    ['/', ['project-r1', 'mission', 'lessons', 'partner']],
    ['/r1-series/', ['overview', 'collab', 'watch', 'sponsors', 'partner']],
  ]) {
    test(`in-page links on ${path} leave the section heading clear of the bar`, async ({ page }) => {
      await openPage(page, path)
      for (const id of ids) {
        await page.evaluate((hash) => (location.hash = hash), id)
        await expect(page).toHaveURL(new RegExp(`#${id}$`))
        const { navBottom, headingTop } = await page.evaluate((target) => {
          const heading = document.getElementById(target).querySelector('h2')
          return {
            navBottom: document.querySelector('.site-nav__bar').getBoundingClientRect().bottom,
            headingTop: heading.getBoundingClientRect().top,
          }
        }, id)
        expect(headingTop, `#${id} heading`).toBeGreaterThanOrEqual(navBottom)
      }
    })
  }
})

test.describe('YouTube embeds', () => {
  test('nothing loads from YouTube until a video is played', async ({ page }) => {
    const playerRequests = []
    page.on('request', (request) => {
      if (/(^|\.)youtube(-nocookie)?\.com$/.test(new URL(request.url()).hostname)) playerRequests.push(request.url())
    })
    await openPage(page, '/')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.locator('iframe')).toHaveCount(0)
    expect(playerRequests).toEqual([])
    // Nine videos on the home page (mission, featured lesson, 4 lessons, 3 test routes), each a real link to YouTube (works without JavaScript).
    const facades = page.getByRole('link', { name: /^Play video: / })
    await expect(facades).toHaveCount(9)
    await expect(facades.first()).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/watch\?v=/)
  })

  test('a click swaps in the player with autoplay and moves focus into it', async ({ page }) => {
    await openPage(page, '/')
    await page.getByRole('link', { name: 'Play video: Drive Equals Balance — mission' }).click()
    const frame = page.locator('iframe[title="Drive Equals Balance — mission"]')
    await expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dsiLphjd0XM?autoplay=1')
    await expect(frame).toBeFocused()
    await expect(page.locator('iframe')).toHaveCount(1)
  })

  test('a thumbnail that fails to load leaves a clean dark frame, not a broken image', async ({ page }) => {
    await openPage(page, '/r1-series/', { thumbnails: false })
    const video = page.getByRole('link', { name: 'Play video: R1 Series: introduction' })
    await video.scrollIntoViewIfNeeded()
    await expect(video.locator('img')).toHaveCount(0)
    await expect(video.locator('.media__play')).toBeVisible()
  })

  test('Enter on a focused video plays it too', async ({ page }) => {
    await openPage(page, '/r1-series/')
    await page.getByRole('link', { name: 'Play video: R1 Series: introduction' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('iframe[title="R1 Series: introduction"]')).toBeFocused()
  })
})

test.describe('form fields', () => {
  test('an invalid field gets aria-invalid, a coral border and a linked message', async ({ page }) => {
    await openPage(page, '/login/')
    const email = page.getByLabel('Email address')
    const before = await email.evaluate((el) => getComputedStyle(el).borderTopColor)

    await page.getByRole('button', { name: 'Email me a sign-in link' }).click()
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toBeFocused()
    await expect(email).toHaveAccessibleDescription('Enter your email address.')
    await expect(page.getByRole('status')).toHaveText('Enter your email address.')

    const colours = await email.evaluate((el) => {
      const token = (name) => {
        const probe = document.createElement('span')
        probe.style.color = `var(${name})`
        document.body.append(probe)
        const colour = getComputedStyle(probe).color
        probe.remove()
        return colour
      }
      return {
        border: getComputedStyle(el).borderTopColor,
        borderToken: token('--danger-border-on-dark'),
        message: getComputedStyle(document.getElementById('login-email-error')).color,
        messageToken: token('--danger-on-dark'),
      }
    })
    expect(colours.border).not.toBe(before)
    expect(colours.border).toBe(colours.borderToken)
    expect(colours.message).toBe(colours.messageToken)
  })
})
