import { test, expect } from '@playwright/test'

// Smoke tests: the app boots, public pages render, and the auth wall works.
// These run against every configured browser/viewport project.

test.describe('public pages', () => {
  test('portal (login) page renders', async ({ page }) => {
    const response = await page.goto('/portal')
    expect(response, 'portal should respond').toBeTruthy()
    expect(response!.status()).toBeLessThan(400)
    // The page should render real content, not an error boundary.
    await expect(page.locator('body')).not.toContainText(/application error/i)
  })

  test('root page responds without a server error', async ({ page }) => {
    const response = await page.goto('/')
    expect(response).toBeTruthy()
    expect(response!.status()).toBeLessThan(500)
  })
})

test.describe('auth wall', () => {
  const protectedPaths = ['/feed', '/profile', '/events', '/clubs', '/admin']

  for (const path of protectedPaths) {
    test(`unauthenticated visit to ${path} redirects to /portal`, async ({ page }) => {
      await page.goto(path)
      await expect(page).toHaveURL(/\/portal/)
    })
  }
})
