import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import {
  createRateLimiter,
  getClientIp,
  AI_RATE_LIMIT,
  API_RATE_LIMIT,
} from '@/lib/security/rate-limit'
import { applySecurityHeaders } from '@/lib/security/headers'

// Rate limiters
const checkAiLimit = createRateLimiter(AI_RATE_LIMIT)
const checkApiLimit = createRateLimiter(API_RATE_LIMIT)

/**
 * Extracts institution subdomain slug from Host header.
 * Examples:
 * - ge.campusdex.com -> ge
 * - dcrust.localhost:3000 -> dcrust
 * - campusdex.com -> null
 */
function getSubdomain(request: NextRequest): string | null {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || ''
  const hostname = host.split(':')[0].toLowerCase()

  if (!hostname || hostname === 'campusdex.com' || hostname === 'www.campusdex.com' || hostname === 'localhost' || hostname === '127.0.0.1') {
    return null
  }

  if (hostname.endsWith('.localhost') || hostname.endsWith('.127.0.0.1')) {
    const parts = hostname.split('.')
    if (parts.length >= 2) return parts[0]
  }

  if (hostname.endsWith('.campusdex.com')) {
    const parts = hostname.split('.')
    if (parts.length >= 3) return parts[0]
  }

  const parts = hostname.split('.')
  if (parts.length > 2 && parts[0] !== 'www') {
    return parts[0]
  }

  return null
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const tenantSlug = getSubdomain(request)

  // Fast path 1: Rate-limit API routes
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

  // Fast path 2: Link prefetches warming router cache return immediately
  const isPrefetch = 
    request.headers.get('Next-Router-Prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.get('sec-purpose') === 'prefetch' ||
    request.headers.get('x-middleware-prefetch') === '1'

  if (isPrefetch) {
    const response = NextResponse.next({ request })
    if (tenantSlug) response.headers.set('x-tenant-slug', tenantSlug)
    applySecurityHeaders(response.headers)
    return response
  }

  // Clone headers & inject tenant context
  const requestHeaders = new Headers(request.headers)
  if (tenantSlug) {
    requestHeaders.set('x-tenant-slug', tenantSlug)
  }

  // Handle subdomain root rewrite: ge.campusdex.com/ -> /portal/ge
  if (tenantSlug && tenantSlug !== 'admin' && pathname === '/') {
    const url = request.nextUrl.clone()
    url.pathname = `/portal/${encodeURIComponent(tenantSlug)}`
    const rewriteResponse = NextResponse.rewrite(url, {
      request: { headers: requestHeaders }
    })
    rewriteResponse.headers.set('x-tenant-slug', tenantSlug)
    applySecurityHeaders(rewriteResponse.headers)
    return rewriteResponse
  }

  // Update session and return response with tenant headers
  const response = await updateSession(request)
  if (tenantSlug) {
    response.headers.set('x-tenant-slug', tenantSlug)
  }
  applySecurityHeaders(response.headers)
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|html)$).*)',
  ],
}
