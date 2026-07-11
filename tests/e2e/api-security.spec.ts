import { test, expect } from '@playwright/test'

// Integration tests for the security layer added in middleware and the
// API routes: security headers, auth guards, and rate limiting.
//
// These only need one browser engine — restrict to chromium so the five
// browser projects don't multiply API traffic (which would fight over
// the shared per-IP rate-limit budget). The mobile projects additionally
// exclude this file via testIgnore in playwright.config.ts.
test.skip(({ browserName }) => browserName !== 'chromium', 'chromium only')

test.describe('security headers', () => {
  test('every response carries the OWASP header set', async ({ request }) => {
    const response = await request.get('/portal')
    expect(response.headers()['x-content-type-options']).toBe('nosniff')
    expect(response.headers()['x-frame-options']).toBe('SAMEORIGIN')
    expect(response.headers()['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(response.headers()['permissions-policy']).toContain('camera=(self)')
    expect(response.headers()['strict-transport-security']).toContain('max-age=')
  })
})

test.describe('API auth guards (unauthenticated)', () => {
  const cases: Array<{ method: 'get' | 'post'; url: string; body?: object }> = [
    { method: 'post', url: '/api/ai/chat', body: { message: 'hi' } },
    { method: 'post', url: '/api/ai/resume', body: { action: 'score_resume' } },
    { method: 'post', url: '/api/ai/event-report', body: {} },
    { method: 'post', url: '/api/ai/event-report/docx/analyze-creative', body: {} },
    { method: 'get', url: '/api/imagekit-auth' },
    {
      method: 'get',
      url: '/api/events/123e4567-e89b-42d3-a456-426614174000/attendance-csv?date=2026-07-10',
    },
    {
      method: 'post',
      url: '/api/events/123e4567-e89b-42d3-a456-426614174000/issue-certificates',
    },
  ]

  for (const c of cases) {
    test(`${c.method.toUpperCase()} ${c.url.split('?')[0]} rejects anonymous callers`, async ({ request }) => {
      const response =
        c.method === 'get'
          ? await request.get(c.url)
          : await request.post(c.url, { data: c.body ?? {} })
      // 401 = auth guard; 429 is acceptable if the rate-limit budget was
      // already consumed by a neighboring test.
      expect([401, 429]).toContain(response.status())
    })
  }

  test('disabled fix-samsung endpoint returns 410 Gone', async ({ request }) => {
    const response = await request.get('/api/fix-samsung')
    expect([410, 429]).toContain(response.status())
  })
})

test.describe('rate limiting', () => {
  test('AI routes return 429 after the per-minute budget is exhausted', async ({ request }) => {
    // AI budget is 10/min per IP. Fire enough requests to guarantee a 429
    // regardless of what earlier tests consumed.
    let saw429 = false
    let retryAfter: string | undefined

    for (let i = 0; i < 15; i++) {
      const response = await request.post('/api/ai/chat', { data: { message: 'ping' } })
      if (response.status() === 429) {
        saw429 = true
        retryAfter = response.headers()['retry-after']
        break
      }
      // Until the limit trips, the unauthenticated call should hit the auth guard.
      expect(response.status()).toBe(401)
    }

    expect(saw429, 'expected a 429 within 15 rapid requests').toBe(true)
    expect(Number(retryAfter)).toBeGreaterThan(0)
  })
})
