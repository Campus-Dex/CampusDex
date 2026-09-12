'use server'

import { headers } from 'next/headers'
import { after } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isAdmin as isAdminRole } from '@/lib/roles'
import { getClientIp } from '@/lib/security/rate-limit'
import { diffFields } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Writer client. The RLS insert policy on activity_logs is
// `auth.role() = 'authenticated'`, but the events most worth auditing happen
// with NO session: failed sign-ins, signup before email confirmation, OTP
// failures, password-reset requests. Those inserts would be rejected and — since
// logActivity swallows errors — silently vanish. The service-role client writes
// them regardless. Only reachable server-side, so this is not an insert vector
// for clients; reads stay admin-only under the unchanged SELECT policy.
// ---------------------------------------------------------------------------
async function getLogWriter() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (url && serviceKey) {
    return createServiceClient(url, serviceKey)
  }
  // No service key (local dev): fall back to the session client. Unauthenticated
  // events will not be recorded — RLS rejects them.
  return await createClient()
}

// ---------------------------------------------------------------------------
// Request context — captured here once so the ~100 call sites never have to
// thread IP/UA through themselves.
// ---------------------------------------------------------------------------
async function requestContext() {
  try {
    const h = await headers()
    return {
      ip_address: getClientIp(h),
      user_agent: h.get('user-agent'),
    }
  } catch {
    // headers() throws outside a request scope (e.g. background jobs)
    return { ip_address: null, user_agent: null }
  }
}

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
  /** Field values before an update — diffed against `after` into metadata.changes */
  before?: Record<string, any> | null
  /** Field values after an update — diffed against `before` into metadata.changes */
  after?: Record<string, any> | null
}) {
  // Read the request context NOW, while the request scope is guaranteed alive.
  // `write` below runs inside `after()`, after the response has been sent, and
  // headers() is not reliably available there — which is why view logs written
  // from deferred/metadata paths were landing with a null IP and user agent.
  const context = await requestContext()

  const write = async () => {
    try {
      const metadata: Record<string, any> = { ...(params.metadata || {}) }

      if (params.after) {
        const changes = diffFields(params.before, params.after)
        if (Object.keys(changes).length > 0) metadata.changes = changes
      }

      const supabase = await getLogWriter()
      await supabase.from('activity_logs').insert({
        user_id: params.userId,
        action: params.action,
        entity_type: params.entityType,
        entity_id: params.entityId || null,
        metadata,
        description: params.description,
        ...context,
      })
    } catch {
      // Silently swallow — logging should never break the primary action
    }
  }

  // Most call sites fire-and-forget (`logActivity({...})` with no await) to keep
  // the primary action fast. A bare floating promise gets abandoned when the
  // response finishes, which silently dropped every un-awaited log. `after()`
  // hands the work to the runtime to run once the response is sent, so the
  // insert completes either way and callers still pay no latency.
  try {
    after(write)
  } catch {
    // Not inside a request scope (scripts, background jobs) — write inline.
    await write()
  }
}

// ---------------------------------------------------------------------------
// Log a read/view. Separate entry point from logActivity because views are
// orders of magnitude higher volume than mutations — this stream can be shut
// off with ACTIVITY_LOG_VIEWS=off (env change, no redeploy of logic needed)
// if the table starts growing faster than it's worth.
// ---------------------------------------------------------------------------
export async function logView(params: {
  userId: string
  action: string
  entityId?: string
  metadata?: Record<string, any>
  description: string
}) {
  if (process.env.ACTIVITY_LOG_VIEWS === 'off') return
  await logActivity({ ...params, entityType: 'view' })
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

  const role = await getSessionRole()
  if (!isAdminRole(role)) return { error: 'Unauthorized', logs: [], total: 0 }

  const limit = filters?.limit || 50
  const offset = filters?.offset || 0

  let query = supabase
    .from('activity_logs')
    .select('*, profiles:user_id(full_name, username, avatar_url, role, roll_no)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (filters?.entityType) {
    query = query.eq('entity_type', filters.entityType)
  } else {
    // Views/searches outnumber mutations by orders of magnitude and would bury
    // everything else. They are opt-in via the "Views & Searches" filter.
    query = query.neq('entity_type', 'view')
  }
  if (filters?.action) {
    query = query.eq('action', filters.action)
  }
  if (filters?.search) {
    query = query.ilike('description', `%${filters.search}%`)
  }
  if (filters?.startDate) {
    const startIso = new Date(`${filters.startDate}T00:00:00+05:30`).toISOString()
    query = query.gte('created_at', startIso)
  }
  if (filters?.endDate) {
    const endIso = new Date(`${filters.endDate}T23:59:59.999+05:30`).toISOString()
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
  } else {
    // Views/searches outnumber mutations by orders of magnitude and would bury
    // everything else. They are opt-in via the "Views & Searches" filter.
    query = query.neq('entity_type', 'view')
  }
  if (filters?.action) {
    query = query.eq('action', filters.action)
  }
  if (filters?.search) {
    query = query.ilike('description', `%${filters.search}%`)
  }
  if (filters?.startDate) {
    const startIso = new Date(`${filters.startDate}T00:00:00+05:30`).toISOString()
    query = query.gte('created_at', startIso)
  }
  if (filters?.endDate) {
    const endIso = new Date(`${filters.endDate}T23:59:59.999+05:30`).toISOString()
    query = query.lte('created_at', endIso)
  }

  const { data: rawLogs, error } = await query
  if (error) return { error: error.message, data: null }

  // Group logs day-wise (YYYY-MM-DD in Asia/Kolkata)
  const logsByDate: Record<string, any[]> = {}
  for (const log of (rawLogs || [])) {
    const day = log.created_at
      ? new Date(log.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      : 'unknown_date'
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
      request: {
        ip_address: log.ip_address ?? null,
        user_agent: log.user_agent ?? null,
      },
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
