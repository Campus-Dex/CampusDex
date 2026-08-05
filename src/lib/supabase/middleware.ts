import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest, tenantSlug: string | null) {
  const allCookies = request.cookies.getAll()
  const hasAuthCookie = allCookies.some(
    c => c.name.startsWith('sb-') || c.name.includes('auth') || c.name.includes('token')
  )

  const protectedPaths = [
    '/feed', '/profile', '/clubs', '/events', '/leaderboard',
    '/admin', '/wallet', '/settings', '/academic', '/gvac',
    '/portfolio', '/communities', '/placement', '/ranks', '/volunteers'
  ]
  const isProtected = protectedPaths.some(path => request.nextUrl.pathname.startsWith(path))
  const isAuthPage = request.nextUrl.pathname.startsWith('/portal')
  const isTenantRoot = !!tenantSlug && tenantSlug !== 'admin' && request.nextUrl.pathname === '/'

  // Fast path 1: Unauthenticated user (no auth cookies) accessing protected route -> redirect immediately
  if (!hasAuthCookie && isProtected) {
    const url = request.nextUrl.clone()
    url.pathname = '/portal'
    return { response: NextResponse.redirect(url), user: null }
  }

  // Fast path 2: Unauthenticated user (no auth cookies) accessing auth or public pages -> pass through
  if (!hasAuthCookie) {
    return { response: NextResponse.next({ request }), user: null }
  }

  // Fast path 3: Has a cookie, but this request doesn't need a verified user
  // in middleware. Protected pages re-verify authoritatively downstream via
  // getSessionUser() (see (dashboard)/layout.tsx and every Server Action in
  // src/actions), and RLS is the real authorization boundary either way.
  // Skipping the live getUser() network call here is what keeps Edge
  // Middleware from firing an outbound Supabase Auth request on every page
  // load / Server Action — the cause of 504 MIDDLEWARE_INVOCATION_TIMEOUT
  // under burst traffic (e.g. 100 people checking into an event at once).
  if (!isAuthPage && !isTenantRoot) {
    return { response: NextResponse.next({ request }), user: null }
  }

  // User has auth cookies and this request needs a verified session (portal
  // login page, or a tenant subdomain root deciding /feed vs /portal/{slug}):
  // create response and Supabase client to verify and refresh the session.
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              maxAge: options?.maxAge ?? 60 * 60 * 24 * 400, // 400 days
              sameSite: options?.sameSite ?? 'lax',
              secure: options?.secure ?? process.env.NODE_ENV === 'production',
              path: options?.path ?? '/',
            })
          )
        },
      },
    }
  )

  // getClaims() verifies locally against the cached JWKS (this project uses
  // asymmetric signing keys) instead of calling the Auth server, so this is
  // usually a local check, not a network hop. Safety timeout (2000ms ceiling)
  // stays as a guard against the symmetric-secret fallback path.
  let user: any = null
  try {
    const getClaimsPromise = supabase.auth.getClaims()
    const timeoutPromise = new Promise<{ data: null }>((resolve) =>
      setTimeout(() => resolve({ data: null }), 2000)
    )
    const res = await Promise.race([getClaimsPromise, timeoutPromise])
    user = res?.data?.claims || null
  } catch (e) {
    user = null
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/feed'
    const redirectResponse = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach(cookie => {
      redirectResponse.cookies.set(cookie.name, cookie.value)
    })
    return { response: redirectResponse, user }
  }

  return { response: supabaseResponse, user }
}
