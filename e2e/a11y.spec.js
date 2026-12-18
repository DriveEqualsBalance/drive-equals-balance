import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { memberPages, openPage, pages, signIn } from './pages.js'

/*
 * axe against WCAG 2.2 A/AA. A serious or critical violation fails the test unless it is in
 * axe-baseline.json, the list of known issues the design plan schedules for a later phase.
 * Fixing one should also remove it from the baseline; the test notes any baseline entry that
 * no longer occurs.
 */
const baseline = JSON.parse(readFileSync(new URL('./axe-baseline.json', import.meta.url), 'utf8'))

// Signed out, then the signed-in member pages (mock API); states that need a click are left to the screenshots.
const allPages = [...pages, ...memberPages.filter((entry) => !entry.open).map((entry) => ({ ...entry, member: true }))]

for (const { name, path, member, session } of allPages) {
  test(`${name}: has no new serious or critical axe violations`, async ({ page }, testInfo) => {
    if (member) await signIn(page, session)
    await openPage(page, path)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .exclude('iframe')
      .analyze()

    const found = results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.map((n) => n.target.join(' ')) }))

    const key = `${testInfo.project.name} ${name}`
    const known = baseline[key] || {}
    const unexpected = found.filter((v) => !(v.id in known))
    const fixed = Object.keys(known).filter((id) => !found.some((v) => v.id === id))

    if (fixed.length) {
      testInfo.annotations.push({ type: 'axe-fixed', description: `Remove from axe-baseline.json: ${key} ${fixed.join(', ')}` })
    }
    expect(unexpected, `New axe violations on ${key}`).toEqual([])
  })
}
