import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Automated accessibility scan (axe-core — same engine as axe DevTools).
// Fails on serious/critical violations; logs the rest for manual triage.
// Complements, not replaces, a manual WAVE + keyboard/screen-reader pass
// (see TESTING.md). Chromium-only; mobile projects exclude this file via
// testIgnore in playwright.config.ts.
test.skip(({ browserName }) => browserName !== 'chromium', 'chromium only')

const publicPages = ['/', '/portal']

for (const path of publicPages) {
  test(`axe scan: ${path} has no serious or critical violations`, async ({ page }) => {
    await page.goto(path)
    await page.waitForLoadState('networkidle')

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()

    const bySeverity = (impact: string) =>
      results.violations.filter(v => v.impact === impact)

    // Log everything so minor issues stay visible in the report.
    for (const v of results.violations) {
      console.log(`[axe:${v.impact}] ${path} — ${v.id}: ${v.help} (${v.nodes.length} nodes)`)
    }

    const blocking = [...bySeverity('critical'), ...bySeverity('serious')]
    expect(
      blocking,
      blocking.map(v => `${v.id}: ${v.help}`).join('\n')
    ).toEqual([])
  })
}
