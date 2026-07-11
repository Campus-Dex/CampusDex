import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import {
  createRateLimiter,
  getClientIp,
  AI_RATE_LIMIT,
  API_RATE_LIMIT,
} from '@/lib/security/rate-limit'
import { applySecurityHeaders } from '@/lib/security/headers'

// Module-scope limiters: counters persist for the lifetime of this
// server instance/isolate. See src/lib/security/rate-limit.ts for the
// scaling caveats and the upgrade path to a shared store.
const checkAiLimit = createRateLimiter(AI_RATE_LIMIT)
const checkApiLimit = createRateLimiter(API_RATE_LIMIT)

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Rate-limit API routes before doing any session/database work, so
  // abusive traffic is rejected as cheaply as possible.
  if (pathname.startsWith('/api/')) {
    const ip = getClientIp(request)
    const isAiRoute = pathname.startsWith('/api/ai/')
    const result = isAiRoute ? checkAiLimit(`${ip}:ai`) : checkApiLimit(`${ip}:api`)

    if (!result.ok) {
      const response = NextResponse.json(
        { error: 'Too many requests. Please slow down and try again.' },
        { status: 429, headers: { 'Retry-After': String(result.retryAfterSeconds) } }
      )
      applySecurityHeaders(response.headers)
      return response
    }
  }

  // Existing auth/session behavior — unchanged.
  const response = await updateSession(request)
  applySecurityHeaders(response.headers)
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|html)$).*)',
  ],
}
