import {
  createRateLimiter,
  AI_RATE_LIMIT,
  API_RATE_LIMIT,
} from '../../src/lib/security/rate-limit'

// These budgets used to be enforced in the main app's middleware, but
// campusdex.com/api/* routes to this Worker and the more specific route wins,
// so middleware never sees an API request in production. Enforce here instead.
// ponytail: counters are per-isolate (real limit = limit x warm isolates);
// move to a shared store or a Cloudflare rate-limiting rule if that's too loose.
const checkAiLimit = createRateLimiter(AI_RATE_LIMIT)
const checkApiLimit = createRateLimiter(API_RATE_LIMIT)

/** A 429 response when the caller is over budget, otherwise null. */
export function rateLimit(request: Request, pathname: string): Response | null {
  if (!pathname.startsWith('/api/')) return null

  // CF-Connecting-IP is set by the edge and cannot be spoofed by the client,
  // unlike the x-forwarded-for the main app's helper reads.
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const isAiRoute = pathname.startsWith('/api/ai/')
  const result = isAiRoute ? checkAiLimit(`${ip}:ai`) : checkApiLimit(`${ip}:api`)

  if (result.ok) return null

  return Response.json(
    { error: 'Too many requests. Please slow down and try again.' },
    { status: 429, headers: { 'Retry-After': String(result.retryAfterSeconds) } },
  )
}
