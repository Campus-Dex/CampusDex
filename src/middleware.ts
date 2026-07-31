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

  // `updateSession` calls supabase.auth.getUser(), which is an HTTPS round trip
  // to the Auth server — not a cookie read. Link prefetches would each pay for
  // one, and the sidebar plus the GVAC tab rail prefetch a dozen links on
  // mount, so a single page view could trigger a dozen auth calls for pages
  // the user never opens.
  //
  // Prefetches don't need it: they only warm the router cache, cookie rotation
  // can wait for the real navigation, and the prefetched payload is still
  // rendered by page guards and RLS. Skipping is a latency win, not a hole.
  if (request.headers.get('Next-Router-Prefetch') === '1') {
    const response = NextResponse.next({ request })
    applySecurityHeaders(response.headers)
    return response
  }

  const response = await updateSession(request)
  applySecurityHeaders(response.headers)
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|html)$).*)',
  ],
}
