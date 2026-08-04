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

  // Fast path 1: Unauthenticated user (no auth cookies) accessing protected route -> redirect immediately
  if (!hasAuthCookie && isProtected) {
    const url = request.nextUrl.clone()
    url.pathname = '/portal'
    return NextResponse.redirect(url)
  }

  // Fast path 2: Unauthenticated user (no auth cookies) accessing auth or public pages -> pass through
  if (!hasAuthCookie) {
    return NextResponse.next({ request })
  }

  // User has auth cookies: Create response and Supabase client to verify and refresh the session in middleware.
  // Next.js Server Components cannot modify cookies on GET requests, so middleware MUST call getUser() to refresh session cookies.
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
              // iOS standalone PWA (Add-to-Home-Screen) uses a separate cookie
              // jar that treats cookies without an explicit maxAge/expires as
              // session cookies — wiped the moment the user swipes the app away.
              // Setting maxAge to 400 days (the browser-enforced ceiling) makes
              // the refresh-token cookie survive app restarts.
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

  // This call validates the session JWT and refreshes expired tokens, triggering setAll() to update persistent cookies.
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user && isProtected) {
    const url = request.nextUrl.clone()
    url.pathname = '/portal'
    const redirectResponse = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach(cookie => {
      redirectResponse.cookies.set(cookie.name, cookie.value)
    })
    return redirectResponse
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = '/feed'
    const redirectResponse = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach(cookie => {
      redirectResponse.cookies.set(cookie.name, cookie.value)
    })
    return redirectResponse
  }

  return supabaseResponse
}
