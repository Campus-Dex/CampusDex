import { describe, it, expect } from 'vitest'
import { AI_RATE_LIMIT, API_RATE_LIMIT } from '@/lib/security/rate-limit'
import { rateLimit } from '../../api-worker/src/rate-limit'

// campusdex.com/api/* routes to the campus-api Worker, so the main app's
// middleware limiter never runs in production. These cover the Worker's gate.
const call = (path: string, ip: string) =>
  rateLimit(new Request(`https://campusdex.com${path}`, { headers: { 'CF-Connecting-IP': ip } }), path)

describe('campus-api rate limiting', () => {
  it('blocks an AI route once the AI budget is spent', () => {
    const ip = '203.0.113.10'

    for (let i = 0; i < AI_RATE_LIMIT.limit; i++) {
      expect(call('/api/ai/event-report', ip)).toBeNull()
    }

    const blocked = call('/api/ai/event-report', ip)
    expect(blocked?.status).toBe(429)
    expect(blocked?.headers.get('Retry-After')).toBeTruthy()
  })

  it('keeps the AI and general API budgets in separate buckets', () => {
    const ip = '203.0.113.11'

    for (let i = 0; i <= AI_RATE_LIMIT.limit; i++) call('/api/ai/extract-skills', ip)
    expect(call('/api/ai/extract-skills', ip)?.status).toBe(429)

    // Same IP, non-AI path: untouched, and its budget is the larger one.
    expect(call('/api/imagekit-auth', ip)).toBeNull()
    expect(API_RATE_LIMIT.limit).toBeGreaterThan(AI_RATE_LIMIT.limit)
  })

  it('ignores non-API paths', () => {
    const ip = '203.0.113.12'

    for (let i = 0; i <= AI_RATE_LIMIT.limit; i++) call('/.well-known/security.txt', ip)

    expect(call('/.well-known/security.txt', ip)).toBeNull()
  })

  it('buckets each client IP separately', () => {
    for (let i = 0; i <= AI_RATE_LIMIT.limit; i++) call('/api/ai/event-report', '203.0.113.20')

    expect(call('/api/ai/event-report', '203.0.113.20')?.status).toBe(429)
    expect(call('/api/ai/event-report', '203.0.113.21')).toBeNull()
  })
})
