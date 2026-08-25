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

// NOTE: this file must stay `middleware.ts`, not Next 16's `proxy.ts`.
// The proxy convention always runs on the Node.js runtime, and
// @opennextjs/cloudflare only supports edge middleware — it fails the build
// with "Node.js middleware is not currently supported". The deprecation
// warning in dev is cosmetic; renaming breaks the Cloudflare deploy.
export async function middleware(request: NextRequest) {
  // Fast Drop 0: Block known automated attack tools & load-testers instantly (0 CPU overhead)
  const userAgent = (request.headers.get('user-agent') || '').toLowerCase()
  if (
    process.env.NODE_ENV === 'production' &&
    (userAgent.includes('k6') ||
      userAgent.includes('pageloader') ||
      userAgent.includes('locust') ||
      userAgent.includes('jmeter') ||
      userAgent.includes('gatling') ||
      userAgent.includes('artillery') ||
      userAgent.includes('autocannon') ||
      userAgent.includes('python-requests') ||
      userAgent.includes('aiohttp') ||
      userAgent.includes('go-http-client'))
  ) {
    return new NextResponse('Access Denied: Automated Load Testing Prohibited', { status: 403 })
  }

  const { pathname } = request.nextUrl
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || ''
  const hostname = host.split(':')[0].toLowerCase()

  // 301 Permanent Redirect legacy domains (campusdex.dev, campusdex.vercel.app) -> campusdex.com for Google Search indexing
  if (
    hostname === 'campusdex.dev' ||
    hostname === 'www.campusdex.dev' ||
    hostname === 'campusdex.vercel.app' ||
    hostname.endsWith('.vercel.app')
  ) {
    const targetUrl = new URL(request.nextUrl.pathname + request.nextUrl.search, 'https://campusdex.com')
    return NextResponse.redirect(targetUrl, 301)
  }

  const tenantSlug = getSubdomain(request)

  // Enforce Subdomain Access: Direct access to /portal/[slug] on main domain (e.g. campusdex.com/portal/ge)
  // MUST redirect directly to the campus subdomain (e.g. ge.campusdex.com)
  if (!tenantSlug && pathname.startsWith('/portal/')) {
    const pathParts = pathname.split('/').filter(Boolean)
    const targetSlug = pathParts[1]
    if (targetSlug && targetSlug !== 'admin') {
      const port = request.nextUrl.port ? `:${request.nextUrl.port}` : ''
      const protocol = request.nextUrl.protocol

      let newHost = `${targetSlug}.campusdex.com`
      if (hostname.endsWith('localhost') || hostname.endsWith('127.0.0.1')) {
        newHost = `${targetSlug}.${hostname}`
      }

      const redirectUrl = `${protocol}//${newHost}${port}/`
      const redirectResponse = NextResponse.redirect(redirectUrl, 301)
      applySecurityHeaders(redirectResponse.headers)
      return redirectResponse
    }
  }

  // Clone headers & inject tenant context
  const requestHeaders = new Headers(request.headers)
  if (tenantSlug) {
    requestHeaders.set('x-tenant-slug', tenantSlug)
  }

  // Fast path 1: API routes (rate limit & return immediately without session validation overhead)
  if (pathname.startsWith('/api/')) {
    const ip = getClientIp(request.headers)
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

    const response = NextResponse.next({
      request: { headers: requestHeaders }
    })
    applySecurityHeaders(response.headers)
    return response
  }

  // Fast path 2: Link prefetches warming router cache return immediately
  const isPrefetch = 
    request.headers.get('Next-Router-Prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.get('sec-purpose') === 'prefetch' ||
    request.headers.get('x-middleware-prefetch') === '1'

  if (isPrefetch) {
    const response = NextResponse.next({
      request: { headers: requestHeaders }
    })
    if (tenantSlug) response.headers.set('x-tenant-slug', tenantSlug)
    applySecurityHeaders(response.headers)
    return response
  }

  // Validate session ONCE per page request
  const { response: sessionResponse, user } = await updateSession(request, tenantSlug)

  // Handle subdomain root rewrite: ge.campusdex.com/ -> /portal/ge or /feed
  if (tenantSlug && tenantSlug !== 'admin' && pathname === '/') {
    if (user) {
      // User is authenticated — redirect to /feed
      const url = request.nextUrl.clone()
      url.pathname = '/feed'
      const redirectResponse = NextResponse.redirect(url)
      sessionResponse.cookies.getAll().forEach(cookie => {
        redirectResponse.cookies.set(cookie.name, cookie.value)
      })
      redirectResponse.headers.set('x-tenant-slug', tenantSlug)
      applySecurityHeaders(redirectResponse.headers)
      return redirectResponse
    }

    // Not authenticated — rewrite to /portal/slug
    const url = request.nextUrl.clone()
    url.pathname = `/portal/${encodeURIComponent(tenantSlug)}`
    const rewriteResponse = NextResponse.rewrite(url, {
      request: { headers: requestHeaders }
    })
    rewriteResponse.headers.set('x-tenant-slug', tenantSlug)
    applySecurityHeaders(rewriteResponse.headers)
    return rewriteResponse
  }

  if (tenantSlug) {
    sessionResponse.headers.set('x-tenant-slug', tenantSlug)
  }
  applySecurityHeaders(sessionResponse.headers)
  return sessionResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|site.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|css|js)$).*)',
  ],
}
