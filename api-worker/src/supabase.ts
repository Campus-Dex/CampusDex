import { createServerClient, type CookieOptions } from '@supabase/ssr'
import type { Database } from './lib/database'

function parseCookies(header: string | null): { name: string; value: string }[] {
  if (!header) return []
  return header
    .split(';')
    .map((part) => {
      const i = part.indexOf('=')
      if (i === -1) return null
      return { name: part.slice(0, i).trim(), value: decodeURIComponent(part.slice(i + 1).trim()) }
    })
    .filter((c): c is { name: string; value: string } => !!c && c.name.length > 0)
}

function serializeSetCookie(name: string, value: string, options: CookieOptions = {}): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path ?? '/'}`,
    `Max-Age=${options.maxAge ?? 60 * 60 * 24 * 400}`,
    `SameSite=${options.sameSite ?? 'Lax'}`,
  ]
  if (options.secure ?? true) parts.push('Secure')
  if (options.httpOnly) parts.push('HttpOnly')
  if (options.domain) parts.push(`Domain=${options.domain}`)
  return parts.join('; ')
}

/** Fetch-native replacement for src/lib/supabase/server.ts's Next-coupled createClient(). */
export function createClient(request: Request) {
  const outgoing: string[] = []

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => parseCookies(request.headers.get('Cookie')),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            outgoing.push(serializeSetCookie(name, value, options))
          )
        },
      },
    }
  )

  return { supabase, outgoing }
}

/** Appends any Set-Cookie headers collected during the request onto the outgoing Response. */
export function withCookies(response: Response, outgoing: string[]): Response {
  outgoing.forEach((cookie) => response.headers.append('Set-Cookie', cookie))
  return response
}
