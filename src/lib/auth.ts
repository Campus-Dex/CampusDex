import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/types/database'
import type { User } from '@supabase/supabase-js'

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
 * `getClaims()` verifies the JWT locally (WebCrypto against a cached JWKS —
 * this project uses asymmetric ES256 signing keys) instead of calling the
 * Auth server, so the one round trip per request above is now usually zero.
 * This is what lets a burst of concurrent page loads (e.g. everyone opening
 * an event page at once) scale without piling up outbound calls to Supabase
 * Auth. It falls back to a real getUser() network call automatically if the
 * project ever moves back to a symmetric secret.
 *
 * Nothing is weakened: the JWT signature is still verified every request, and
 * RLS remains the real authority on every query.
 */

/** The verified auth user, or null when signed out. Usually zero round trips. */
export const getSessionUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) return null
  const c = data.claims
  // ponytail: only carries the User fields this codebase actually reads
  // (id/email/phone/role/aud/app_metadata/user_metadata, verified via repo-wide
  // grep). If a caller ever needs a full field like identities/created_at,
  // that caller needs supabase.auth.getUser() instead, not a change here.
  return {
    id: c.sub,
    email: c.email,
    phone: c.phone,
    role: c.role,
    aud: c.aud,
    app_metadata: c.app_metadata ?? {},
    user_metadata: c.user_metadata ?? {},
  } as unknown as User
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
