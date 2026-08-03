import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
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

  // Fast path 1: Unauthenticated user accessing protected route -> redirect immediately (0ms latency)
  if (!hasAuthCookie && isProtected) {
    const url = request.nextUrl.clone()
    url.pathname = '/portal'
    return NextResponse.redirect(url)
  }

  // Fast path 2: Unauthenticated user accessing auth page -> pass through immediately (0ms latency)
  if (!hasAuthCookie && isAuthPage) {
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({
    request,
  })

  // Fast path 3: Authenticated user accessing protected route -> pass through to Server Layout.
  // DashboardLayout calls getSessionUser() securely in the Server Component.
  if (!isAuthPage) {
    return supabaseResponse
  }

  // Only when an authenticated user attempts to open /portal do we verify session to redirect to /feed
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/feed'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}
