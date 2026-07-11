import { describe, it, expect } from 'vitest'
import type { NextRequest } from 'next/server'
import {
  createRateLimiter,
  getClientIp,
  AI_RATE_LIMIT,
  API_RATE_LIMIT,
} from '@/lib/security/rate-limit'

const WINDOW = 60_000

describe('createRateLimiter', () => {
  it('allows requests up to the limit within one window', () => {
    const check = createRateLimiter({ limit: 3, windowMs: WINDOW })
    const t0 = 1_000_000

    expect(check('ip1', t0).ok).toBe(true)
    expect(check('ip1', t0 + 10).ok).toBe(true)
    expect(check('ip1', t0 + 20).ok).toBe(true)
  })

  it('blocks the request that exceeds the limit', () => {
    const check = createRateLimiter({ limit: 3, windowMs: WINDOW })
    const t0 = 1_000_000

    check('ip1', t0)
    check('ip1', t0 + 10)
    check('ip1', t0 + 20)
    const blocked = check('ip1', t0 + 30)

    expect(blocked.ok).toBe(false)
    expect(blocked.remaining).toBe(0)
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0)
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60)
  })

  it('reports decreasing remaining budget', () => {
    const check = createRateLimiter({ limit: 3, windowMs: WINDOW })
    const t0 = 1_000_000

    expect(check('ip1', t0).remaining).toBe(2)
    expect(check('ip1', t0 + 1).remaining).toBe(1)
    expect(check('ip1', t0 + 2).remaining).toBe(0)
  })

  it('resets the budget once the window has passed', () => {
    const check = createRateLimiter({ limit: 2, windowMs: WINDOW })
    const t0 = 1_000_000

    check('ip1', t0)
    check('ip1', t0 + 1)
    expect(check('ip1', t0 + 2).ok).toBe(false)

    // One full window later the same key is allowed again.
    expect(check('ip1', t0 + WINDOW).ok).toBe(true)
  })

  it('tracks keys independently', () => {
    const check = createRateLimiter({ limit: 1, windowMs: WINDOW })
    const t0 = 1_000_000

    expect(check('ip1', t0).ok).toBe(true)
    expect(check('ip1', t0 + 1).ok).toBe(false)
    expect(check('ip2', t0 + 2).ok).toBe(true)
  })

  it('keeps blocking for the remainder of the window', () => {
    const check = createRateLimiter({ limit: 1, windowMs: WINDOW })
    const t0 = 1_000_000

    check('key', t0)
    expect(check('key', t0 + WINDOW - 1).ok).toBe(false)
    expect(check('key', t0 + WINDOW).ok).toBe(true)
  })
})

describe('route-group budgets', () => {
  it('gives AI routes a much smaller budget than general API routes', () => {
    expect(AI_RATE_LIMIT.limit).toBeLessThan(API_RATE_LIMIT.limit)
  })
})

describe('getClientIp', () => {
  const requestWithHeaders = (headers: Record<string, string>) =>
    ({ headers: new Headers(headers) }) as unknown as NextRequest

  it('takes the first entry of x-forwarded-for', () => {
    const req = requestWithHeaders({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })
    expect(getClientIp(req)).toBe('203.0.113.7')
  })

  it('falls back to x-real-ip', () => {
    const req = requestWithHeaders({ 'x-real-ip': '198.51.100.2' })
    expect(getClientIp(req)).toBe('198.51.100.2')
  })

  it("falls back to 'unknown' when no headers are present", () => {
    expect(getClientIp(requestWithHeaders({}))).toBe('unknown')
  })
})
