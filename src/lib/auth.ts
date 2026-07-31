import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/types/database'

/**
 * Request-scoped session accessors. **Server-only.**
 *
 * Why this exists
 * ---------------
 * `supabase.auth.getUser()` is not a local cookie read — it is an HTTPS call to
 * the Supabase Auth server to verify the JWT. The app called it 183 times
 * across 78 files, and a single navigation would hit it in the middleware, then
 * the dashboard layout, then the page, then again inside nested server
 * components. Each `createClient()` builds a fresh client, so nothing deduped
 * them: one page switch paid for 4–6 sequential round trips before any HTML
 * could stream.
 *
 * React's `cache()` memoises per *server request*, so every caller in one
 * render shares a single result. Concurrent callers share the same in-flight
 * promise rather than racing duplicate requests.
 *
 * Nothing is weakened: the JWT is still verified against Supabase once per
 * request, and RLS remains the real authority on every query.
 */

/** The verified auth user, or null when signed out. One round trip per request. */
export const getSessionUser = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
})

/**
 * The caller's full profile row, or null when signed out.
 *
 * Selects `*` on purpose: the shell, sidebar and topbar all want different
 * columns, and the cost here is the round trip, not the column list. One query
 * serving every consumer beats three narrow ones.
 */
export const getSessionProfile = cache(async (): Promise<Profile | null> => {
  const user = await getSessionUser()
  if (!user) return null

  const supabase = await createClient()
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
  return (data as Profile) ?? null
})

/**
 * Just the role — for layouts that gate on it and nothing else.
 *
 * Deliberately reuses `getSessionProfile` rather than issuing a narrow query:
 * the profile is almost always needed elsewhere in the same render, so sharing
 * one cached row costs zero extra round trips.
 */
export const getSessionRole = cache(async (): Promise<string | null> => {
  const profile = await getSessionProfile()
  return profile?.role ?? null
})

/** Convenience for the common "who am I, and am I signed in" pair. */
export const getSession = cache(async () => {
  const [user, profile] = await Promise.all([getSessionUser(), getSessionProfile()])
  return { user, profile }
})
