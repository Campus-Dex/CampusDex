import { defineConfig, devices } from '@playwright/test'

// E2E, integration and accessibility tests.
//
// Requires a .env.local with valid NEXT_PUBLIC_SUPABASE_URL /
// NEXT_PUBLIC_SUPABASE_ANON_KEY (the dev server's middleware needs them).
// Run: npm run test:e2e   (Playwright starts the dev server itself)
export default defineConfig({
  testDir: './tests/e2e',
  // Generous per-test timeout: the webpack dev server compiles pages on
  // first visit, which can take tens of seconds on a cold start.
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    // Mobile viewports — automated half of the multi-device checklist.
    // API/a11y specs are engine-independent, so run them once (desktop
    // chromium) instead of re-flooding the rate limiter per viewport.
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'] },
      testIgnore: ['**/api-security.spec.ts', '**/accessibility.spec.ts'],
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 14'] },
      testIgnore: ['**/api-security.spec.ts', '**/accessibility.spec.ts'],
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
