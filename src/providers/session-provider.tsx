'use client'

import { createContext, useContext } from 'react'
import type { Profile } from '@/types/database'

/**
 * The signed-in user, handed down from the server instead of re-fetched.
 *
 * Why: six client components called `supabase.auth.getUser()` in a mount
 * effect, and one of them was `post-card` — rendered once per post, so a
 * 20-post feed fired 20 concurrent round trips to Supabase Auth just to learn
 * an id the server already had. The dashboard layout resolves the profile
 * anyway, so it seeds this context and every consumer reads it for free.
 *
 * This is identity for rendering decisions only ("is this my post?"). It is
 * never an authorization signal — those live in server actions and RLS, which
 * re-derive the caller from the verified session.
 */

interface SessionValue {
  userId: string | null
  profile: Profile | null
}

const SessionContext = createContext<SessionValue>({ userId: null, profile: null })

export function SessionProvider({
  profile,
  children,
}: {
  profile: Profile | null
  children: React.ReactNode
}) {
  // The object identity only changes when the profile row does, so consumers
  // aren't re-rendered by unrelated shell state (sidebar collapse, etc.).
  return (
    <SessionContext.Provider value={{ userId: profile?.id ?? null, profile }}>
      {children}
    </SessionContext.Provider>
  )
}

/** The current user's id, or null when signed out. No network call. */
export function useSessionUserId(): string | null {
  return useContext(SessionContext).userId
}

/** The current user's full profile row, or null when signed out. */
export function useSessionProfile(): Profile | null {
  return useContext(SessionContext).profile
}
