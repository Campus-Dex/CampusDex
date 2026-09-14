import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest, tenantSlug: string | null) {
  const allCookies = request.cookies.getAll()
  const hasAuthCookie = allCookies.some(
    c => c.name.startsWith('sb-') || c.name.includes('auth') || c.name.includes('token')
  )

  const protectedPaths = [
    '/feed', '/profile', '/clubs', '/events', '/leaderboard',
    '/admin', '/wallet', '/settings', '/ranks', '/volunteers'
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

  // Every request with auth cookies goes through the Supabase client below so
  // an expired access token is refreshed HERE, where the rotated cookies can be
  // written to the response. Server Components cannot set cookies, so if the
  // refresh first happens in a page render the browser keeps the old refresh
  // token, Supabase revokes it on rotation, and the next request fails with
  // "Refresh Token Not Found" — the user is silently logged out. getSession()
  // is a local cookie read; it only calls Supabase Auth when the token has
  // actually expired (~once an hour per user), so this is not the per-request
  // getUser() round trip that caused the 504s under burst traffic.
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

  // getSession() reads the cookie without verifying its signature. That is
  // acceptable *here specifically* because this result only chooses a redirect
  // (portal vs feed) and grants no access: authorization is re-established
  // downstream by getSessionUser() in the dashboard layout and in every Server
  // Action, and RLS is the real boundary. Do not reuse this value as proof of
  // identity.
  let user: any = null
  try {
    const { data: { session } } = await supabase.auth.getSession()
    user = session?.user || null
  } catch (e) {
    user = null
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/feed'
    const redirectResponse = NextResponse.redirect(url)
    // Copy the whole cookie (maxAge included), not just name/value — otherwise
    // the refreshed tokens become session cookies and iOS PWAs drop them.
    supabaseResponse.cookies.getAll().forEach(cookie => {
      redirectResponse.cookies.set(cookie)
    })
    return { response: redirectResponse, user }
  }

  return { response: supabaseResponse, user }
}
