'use server'

/**
 * CampusDex — Super-admin platform operations (legacy Admin Dashboard)
 * ---------------------------------------------------------------------------
 * Thin wrappers over the `public.sa_*` SECURITY DEFINER RPCs. Every RPC is
 * hard-guarded in the database to legacy superadmins, so these are safe even
 * though the UI also hides the tabs for non-superadmins.
 */

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity } from './activity-logs'

export interface PlatformStats {
  organizations: number
  institutions: number
  users: number
  clubs: number
  events: number
}

export interface OrganizationRow {
  id: string
  name: string
  slug: string
  domain: string | null
  status: string
  institution_count: number
  created_at: string
}

export interface InstitutionRow {
  id: string
  organization_id: string
  org_name: string
  name: string
  code: string
  type: string
  domain: string | null
  status: string
  created_at: string
}

export async function getPlatformStats(): Promise<{ stats?: PlatformStats; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('sa_platform_stats')
  if (error) return { error: error.message }
  return { stats: data as PlatformStats }
}

export async function listOrganizations(): Promise<{ organizations: OrganizationRow[]; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('sa_list_organizations')
  if (error) return { organizations: [], error: error.message }
  return { organizations: (data ?? []) as OrganizationRow[] }
}

export async function createOrganization(input: {
  name: string
  slug: string
  domain?: string
  email?: string
}): Promise<{ id?: string; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('sa_create_organization', {
    p_name: input.name,
    p_slug: input.slug,
    p_domain: input.domain || null,
    p_email: input.email || null,
  })
  if (error) return { error: error.message }

  const user = await getSessionUser()
  if (user) {
    logActivity({
      userId: user.id,
      action: 'platform.org_create',
      entityType: 'organization',
      entityId: data as string,
      metadata: { ...input },
      description: `Created organization "${input.name}" (${input.slug})`,
    })
  }

  return { id: data as string }
}

export async function listInstitutions(orgId?: string): Promise<{ institutions: InstitutionRow[]; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('sa_list_institutions', { p_org: orgId ?? null })
  if (error) return { institutions: [], error: error.message }
  return { institutions: (data ?? []) as InstitutionRow[] }
}

export async function createInstitution(input: {
  organizationId: string
  name: string
  code: string
  type?: string
  domain?: string
}): Promise<{ id?: string; error?: string }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('sa_create_institution', {
    p_org: input.organizationId,
    p_name: input.name,
    p_code: input.code,
    p_type: input.type || 'other',
    p_domain: input.domain || null,
  })
  if (error) return { error: error.message }

  const user = await getSessionUser()
  if (user) {
    logActivity({
      userId: user.id,
      action: 'platform.institution_create',
      entityType: 'institution',
      entityId: data as string,
      metadata: { ...input },
      description: `Created institution "${input.name}" (${input.code})`,
    })
  }

  return { id: data as string }
}

export interface PlatformAdminUser {
  id: string
  full_name: string
  username: string | null
  email: string | null
  role: string
  is_verified: boolean
  email_confirmed: boolean
  created_at: string
  avatar_url: string | null
  college: string | null
  department: string | null
}

export async function listPlatformAdmins(search?: string): Promise<{ admins: PlatformAdminUser[]; error?: string }> {
  const user = await getSessionUser()
  if (!user) return { admins: [], error: 'Unauthorized' }

  const supabase = await createClient() as any
  let query = supabase
    .from('profiles')
    .select('id, full_name, username, email, role, is_verified, email_confirmed, created_at, avatar_url, college, department')
    .in('role', ['superadmin', 'admin', 'super_admin', 'organization_admin', 'institution_admin'])
    .order('created_at', { ascending: false })

  if (search) {
    const s = search.replace(/[%_]/g, '')
    query = query.or(`full_name.ilike.%${s}%,username.ilike.%${s}%,email.ilike.%${s}%`)
  }

  const { data, error } = await query
  if (error) return { admins: [], error: error.message }
  return { admins: data || [] }
}

export interface PlatformHealth {
  database: 'healthy' | 'degraded' | 'offline'
  edgeWorkers: 'operational' | 'degraded'
  cdnStorage: 'operational' | 'degraded'
  cronWorker: 'operational' | 'idle'
  checkedAt: string
}

export async function getPlatformInfrastructureStatus(): Promise<{ health: PlatformHealth }> {
  const supabase = await createClient() as any
  let dbStatus: 'healthy' | 'degraded' | 'offline' = 'healthy'
  try {
    const { error } = await supabase.from('profiles').select('id', { count: 'exact', head: true })
    if (error) dbStatus = 'degraded'
  } catch {
    dbStatus = 'offline'
  }

  return {
    health: {
      database: dbStatus,
      edgeWorkers: 'operational',
      cdnStorage: 'operational',
      cronWorker: 'operational',
      checkedAt: new Date().toISOString(),
    }
  }
}

