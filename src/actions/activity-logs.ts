'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { isAdmin as isAdminRole } from '@/lib/roles'

// ---------------------------------------------------------------------------
// Log an activity — fire-and-forget helper used internally by other actions.
// This never throws so it won't break the calling action on failure.
// ---------------------------------------------------------------------------
export async function logActivity(params: {
  userId: string
  action: string
  entityType: string
  entityId?: string
  metadata?: Record<string, any>
  description: string
}) {
  try {
    const supabase = await createClient()
    await supabase.from('activity_logs').insert({
      user_id: params.userId,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId || null,
      metadata: params.metadata || {},
      description: params.description,
    })
  } catch {
    // Silently swallow — logging should never break the primary action
  }
}

// ---------------------------------------------------------------------------
// Fetch activity logs (admin only) with filtering and pagination
// ---------------------------------------------------------------------------
export async function fetchActivityLogs(filters?: {
  entityType?: string
  action?: string
  search?: string
  startDate?: string
  endDate?: string
  limit?: number
  offset?: number
}) {
  const supabase = await createClient() as any
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated', logs: [], total: 0 }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isAdminRole(profile?.role)) return { error: 'Unauthorized', logs: [], total: 0 }

  const limit = filters?.limit || 50
  const offset = filters?.offset || 0

  let query = supabase
    .from('activity_logs')
    .select('*, profiles:user_id(full_name, username, avatar_url, role, roll_no)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (filters?.entityType) {
    query = query.eq('entity_type', filters.entityType)
  }
  if (filters?.action) {
    query = query.eq('action', filters.action)
  }
  if (filters?.search) {
    query = query.ilike('description', `%${filters.search}%`)
  }
  if (filters?.startDate) {
    const startIso = new Date(`${filters.startDate}T00:00:00`).toISOString()
    query = query.gte('created_at', startIso)
  }
  if (filters?.endDate) {
    const endIso = new Date(`${filters.endDate}T23:59:59.999`).toISOString()
    query = query.lte('created_at', endIso)
  }

  const { data, error, count } = await query

  if (error) return { error: error.message, logs: [], total: 0 }
  return { logs: data || [], total: count || 0 }
}

// ---------------------------------------------------------------------------
// Export structured day-wise JSON activity logs (admin only)
// ---------------------------------------------------------------------------
export async function exportActivityLogsJson(filters?: {
  entityType?: string
  action?: string
  search?: string
  startDate?: string
  endDate?: string
}) {
  const supabase = await createClient() as any
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated', data: null }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!isAdminRole(profile?.role)) return { error: 'Unauthorized', data: null }

  let query = supabase
    .from('activity_logs')
    .select('*, profiles:user_id(full_name, username, avatar_url, role, roll_no)')
    .order('created_at', { ascending: false })
    .limit(2000)

  if (filters?.entityType) {
    query = query.eq('entity_type', filters.entityType)
  }
  if (filters?.action) {
    query = query.eq('action', filters.action)
  }
  if (filters?.search) {
    query = query.ilike('description', `%${filters.search}%`)
  }
  if (filters?.startDate) {
    const startIso = new Date(`${filters.startDate}T00:00:00`).toISOString()
    query = query.gte('created_at', startIso)
  }
  if (filters?.endDate) {
    const endIso = new Date(`${filters.endDate}T23:59:59.999`).toISOString()
    query = query.lte('created_at', endIso)
  }

  const { data: rawLogs, error } = await query
  if (error) return { error: error.message, data: null }

  // Group logs day-wise (YYYY-MM-DD)
  const logsByDate: Record<string, any[]> = {}
  for (const log of (rawLogs || [])) {
    const day = log.created_at ? log.created_at.split('T')[0] : 'unknown_date'
    if (!logsByDate[day]) {
      logsByDate[day] = []
    }
    logsByDate[day].push({
      id: log.id,
      timestamp: log.created_at,
      action: log.action,
      entity_type: log.entity_type,
      entity_id: log.entity_id,
      description: log.description,
      user: log.profiles ? {
        full_name: log.profiles.full_name,
        username: log.profiles.username,
        roll_no: log.profiles.roll_no,
        role: log.profiles.role,
      } : null,
      metadata: log.metadata,
    })
  }

  const structuredExport = {
    exported_at: new Date().toISOString(),
    total_logs: (rawLogs || []).length,
    date_range: {
      from: filters?.startDate || 'all',
      to: filters?.endDate || 'all',
    },
    logs_by_date: logsByDate,
  }

  return { data: structuredExport }
}
