import { type NextRequest } from 'next/server'

// ─── Basic in-memory rate limiting ──────────────────────────────────
// Fixed-window counter, keyed per client (usually per IP + route group).
//
// LIMITATION (intentional, documented): the counter lives in this
// process's memory. On serverless/edge platforms (e.g. Cloudflare Workers)
// each isolate keeps its own counters, so the real global limit is
// (limit × number of warm instances). That still stops the common
// abuse cases (single-source floods, runaway client loops, brute-force
// bursts) without adding infrastructure. If/when stronger guarantees
// are needed, swap `createRateLimiter` for a shared store such as
// Upstash Redis (@upstash/ratelimit) — the call sites won't change.

export interface RateLimitConfig {
  /** Max requests allowed per window. */
  limit: number
  /** Window length in milliseconds. */
  windowMs: number
}

export interface RateLimitResult {
  ok: boolean
  /** Requests left in the current window (0 when blocked). */
  remaining: number
  /** Seconds until the window resets — use for the Retry-After header. */
  retryAfterSeconds: number
}

interface WindowEntry {
  count: number
  windowStart: number
}

// Above this many tracked keys, expired entries are swept on the next
// check. Bounds memory without needing a background timer (timers are
// unreliable in edge/serverless runtimes).
const CLEANUP_THRESHOLD = 10_000

export function createRateLimiter(config: RateLimitConfig) {
  const windows = new Map<string, WindowEntry>()

  return function check(key: string, now: number = Date.now()): RateLimitResult {
    if (windows.size > CLEANUP_THRESHOLD) {
      for (const [k, entry] of windows) {
        if (now - entry.windowStart >= config.windowMs) windows.delete(k)
      }
    }

    const entry = windows.get(key)

    // No entry yet, or the previous window expired: start a fresh window.
    if (!entry || now - entry.windowStart >= config.windowMs) {
      windows.set(key, { count: 1, windowStart: now })
      return { ok: true, remaining: config.limit - 1, retryAfterSeconds: 0 }
    }

    entry.count += 1
    const retryAfterSeconds = Math.ceil(
      (entry.windowStart + config.windowMs - now) / 1000
    )

    if (entry.count > config.limit) {
      return { ok: false, remaining: 0, retryAfterSeconds }
    }
    return { ok: true, remaining: config.limit - entry.count, retryAfterSeconds: 0 }
  }
}

/**
 * Best-effort client IP. Behind Cloudflare/most proxies the real client IP is
 * the first entry of x-forwarded-for. Falls back to a shared 'unknown'
 * bucket (fine for local dev; all local traffic shares one counter).
 */
export function getClientIp(request: NextRequest): string {
  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) return forwardedFor.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? 'unknown'
}

// ─── Route-group budgets ────────────────────────────────────────────
// AI routes call the paid Gemini API and are the most abusable, so they
// get a much smaller budget than ordinary API routes.
export const AI_RATE_LIMIT: RateLimitConfig = { limit: 30, windowMs: 60_000 }
export const API_RATE_LIMIT: RateLimitConfig = { limit: 300, windowMs: 60_000 }
