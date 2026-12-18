import { expect, test } from '@playwright/test'
import { memberPages, openPage, pages, signIn } from './pages.js'

/*
 * Tabs through every focusable element and checks the focus ring is drawn (≥2px solid) and
 * contrasts ≥3:1 with the surface around it (WCAG 1.4.11). The surface is whatever is painted
 * just outside the ring: the first mostly opaque background in the element stack at that point.
 * Inside the hero (#center) it's taken as black, since the photo or video sits under a dark
 * overlay that getComputedStyle can't see. Iframes are skipped: focus moves into them, and
 * the embed draws its own ring.
 */
const MAX_TABS = 80

function measureFocused() {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
    return { r, g, b, a }
  }
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const ratio = (x, y) => {
    const [hi, lo] = [lum(x), lum(y)].sort((p, q) => q - p)
    return (hi + 0.05) / (lo + 0.05)
  }

  let el = document.activeElement
  if (!el || el === document.body) return null
  if (el.tagName === 'IFRAME') return { label: `iframe ${el.title}`, ok: true, skipped: true }
  const label = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}.${[...el.classList].join('.')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}"`

  // A ring can't be seen on something that isn't drawn. (Computed outline styles still report a
  // ring on a display:none element, which once let a broken rule hide focused member-page links.)
  if (!el.checkVisibility()) return { label, ok: false, reason: 'focused element is not rendered' }

  // An invisible control (e.g. the opacity-0 file input) shows its ring on a wrapper.
  let ringEl = el
  if (getComputedStyle(el).opacity === '0') {
    ringEl = el.parentElement
    while (ringEl && getComputedStyle(ringEl).outlineStyle === 'none') ringEl = ringEl.parentElement
    if (!ringEl) return { label, ok: false, reason: 'invisible control with no ring on a wrapper' }
  }
  // A stretched link may draw its ring on ::after.
  let style = getComputedStyle(ringEl)
  if (style.outlineStyle === 'none' && getComputedStyle(ringEl, '::after').outlineStyle !== 'none') {
    style = getComputedStyle(ringEl, '::after')
  }
  if (style.outlineStyle === 'none' || parseFloat(style.outlineWidth) < 2) {
    return { label, ok: false, reason: `outline ${style.outlineStyle} ${style.outlineWidth}` }
  }

  // Sample just outside the ring (left edge, or right edge if the left is off-screen).
  const rect = ringEl.getBoundingClientRect()
  const gap = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth) + 2
  let x = rect.left - gap
  if (x < 0) x = rect.right + gap
  const y = Math.min(Math.max(rect.top + rect.height / 2, 0), innerHeight - 1)
  let surface = { r: 255, g: 255, b: 255 }
  for (const node of document.elementsFromPoint(Math.min(x, innerWidth - 1), y)) {
    if (ringEl.contains(node)) continue
    if (node.closest('#center') && !node.closest('.site-nav')) {
      surface = { r: 0, g: 0, b: 0 }
      break
    }
    const bg = parse(getComputedStyle(node).backgroundColor)
    if (bg && bg.a >= 0.5) {
      surface = bg
      break
    }
  }
  const ring = parse(style.outlineColor)
  const contrast = ratio(ring, surface)
  return { label, ok: contrast >= 3, reason: `ring ${style.outlineColor} on rgb(${surface.r}, ${surface.g}, ${surface.b}) = ${contrast.toFixed(2)}:1` }
}

// Signed out, then the signed-in member pages (mock API); states that need a click are left to the screenshots.
const allPages = [...pages, ...memberPages.filter((entry) => !entry.open).map((entry) => ({ ...entry, member: true }))]

/** Controls a page must reach by Tab (matched against the focused element's label). */
const mustReach = {
  login: ['Email me a sign-in link', 'Continue with Google'],
}

for (const { name, path, member, session } of allPages) {
  test(`${name}: every focusable element shows a ring with ≥3:1 contrast`, async ({ page }) => {
    if (member) await signIn(page, session)
    await openPage(page, path)
    const seen = new Set()
    const failures = []
    for (let i = 0; i < MAX_TABS; i++) {
      await page.keyboard.press('Tab')
      const result = await page.evaluate(measureFocused)
      if (!result) break
      if (seen.has(result.label)) break // wrapped back round
      seen.add(result.label)
      if (!result.ok) failures.push(`${result.label}: ${result.reason}`)
    }
    expect(seen.size, 'tabbed through at least one element').toBeGreaterThan(0)
    for (const text of mustReach[name] || []) {
      expect([...seen].some((label) => label.includes(text)), `Tab reaches "${text}"`).toBe(true)
    }
    expect(failures).toEqual([])
  })
}
