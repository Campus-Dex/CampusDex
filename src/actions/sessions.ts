'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity } from './activity-logs'

/**
 * Live sessions for the signed-in user, and per-device sign-out.
 *
 * Everything here goes through SECURITY DEFINER functions that filter on
 * auth.uid() internally (migration 181). The session-scoped client is used on
 * purpose — NOT the service role — so the database derives the identity from
 * the caller's own JWT. No user id crosses this boundary, and a session id
 * belonging to somebody else matches zero rows.
 */
export interface ActiveSession {
  id: string
  createdAt: string
  lastSeenAt: string
  userAgent: string | null
  ip: string | null
  isCurrent: boolean
}

export async function getMySessions(): Promise<{ error?: string; sessions: ActiveSession[] }> {
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated', sessions: [] }

  const supabase = await createClient() as any
  const { data, error } = await supabase.rpc('my_sessions')
  if (error) return { error: error.message, sessions: [] }

  return {
    sessions: (data || []).map((row: any) => ({
      id: row.id,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      userAgent: row.user_agent,
      ip: row.ip,
      isCurrent: !!row.is_current,
    })),
  }
}

export async function revokeSession(sessionId: string) {
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const supabase = await createClient() as any
  const { data, error } = await supabase.rpc('revoke_my_session', { target_session_id: sessionId })
  if (error) return { error: error.message }
  if (!data) return { error: 'That device is already signed out.' }

  logActivity({
    userId: user.id,
    action: 'auth.session_revoked',
    entityType: 'account',
    entityId: user.id,
    metadata: { revokedSessionId: sessionId },
    description: 'Signed out one of their other devices',
  })

  return { success: true }
}

export async function revokeOtherSessions() {
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const supabase = await createClient() as any
  const { data, error } = await supabase.rpc('revoke_my_other_sessions')
  if (error) return { error: error.message }

  const count = Number(data) || 0
  if (count > 0) {
    logActivity({
      userId: user.id,
      action: 'auth.session_revoked',
      entityType: 'account',
      entityId: user.id,
      metadata: { revokedCount: count, scope: 'others' },
      description: `Signed out ${count} other device${count === 1 ? '' : 's'}`,
    })
  }

  return { success: true, count }
}
