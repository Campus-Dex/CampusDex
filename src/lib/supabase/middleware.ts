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
    return { response: NextResponse.redirect(url), user: null }
  }

  // Fast path 2: Unauthenticated user (no auth cookies) accessing auth or public pages -> pass through
  if (!hasAuthCookie) {
    return { response: NextResponse.next({ request }), user: null }
  }

  // User has auth cookies: Create response and Supabase client to verify and refresh the session in middleware.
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

  // Safety timeout (2000ms ceiling) to guarantee Edge Middleware never exceeds Vercel timeout budget
  let user: any = null
  try {
    const getUserPromise = supabase.auth.getUser()
    const timeoutPromise = new Promise<{ data: { user: null } }>((resolve) =>
      setTimeout(() => resolve({ data: { user: null } }), 2000)
    )
    const res = await Promise.race([getUserPromise, timeoutPromise])
    user = res?.data?.user || null
  } catch (e) {
    user = null
  }

  if (!user && isProtected) {
    const url = request.nextUrl.clone()
    url.pathname = '/portal'
    const redirectResponse = NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach(cookie => {
      redirectResponse.cookies.set(cookie.name, cookie.value)
    })
    return { response: redirectResponse, user: null }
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
