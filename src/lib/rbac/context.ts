/**
 * CampusDex — Session & Tenant Context (server-only)
 * ---------------------------------------------------------------------------
 * Resolves the authenticated caller into a fully-hydrated `SessionContext`:
 * their system role, tenant (org + institution), faculty designation, and the
 * club leadership roles they hold. From this we compute the caller's effective
 * SYSTEM permission set once, and expose scoped tenant helpers.
 *
 * This is the ONLY place the app should learn "who is this and what may they
 * do". Server actions/routes call `requireSession()` (see guard.ts) rather
 * than re-querying the user.
 */

import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import {
  ROLE_PERMISSIONS,
  FACULTY_DESIGNATION_PERMISSIONS,
  type Permission,
} from './permissions'
import {
  SYSTEM_ROLES,
  CLUB_EXEC_ROLES,
  TENANT_STATUS,
  type SystemRole,
  type FacultyDesignation,
  type ClubRole,
} from './roles'

export interface ClubMembership {
  clubId: string
  role: ClubRole
}

export interface SessionUser {
  id: string
  role: SystemRole
  organizationId: string | null
  institutionId: string | null
  fullName: string
  email: string
  avatarUrl: string | null
  status: string
}

export interface SessionContext {
  user: SessionUser
  facultyDesignation: FacultyDesignation | null
  clubRoles: ClubMembership[]
  /** Effective SYSTEM permissions (role + faculty designation). */
  permissions: ReadonlySet<Permission>

  // --- convenience predicates ---
  isSuperAdmin: boolean
  isActive: boolean
  /** Does the caller hold a system permission (tenant-agnostic)? */
  can(permission: Permission): boolean
  /** Is the caller an exec (president/VP/head) of the given club? */
  isClubExec(clubId: string): boolean
  /** The caller's role within a specific club, if any. */
  clubRole(clubId: string): ClubRole | null
}

function computeSystemPermissions(
  role: SystemRole,
  designation: FacultyDesignation | null,
): Set<Permission> {
  const set = new Set<Permission>(ROLE_PERMISSIONS[role] ?? [])
  if (role === SYSTEM_ROLES.FACULTY && designation) {
    for (const p of FACULTY_DESIGNATION_PERMISSIONS[designation]) set.add(p)
  }
  return set
}

/**
 * Load the current caller's full context, or `null` if unauthenticated.
 * Wrapped in React `cache` so multiple guards in one request share one query.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const authUser = await getSessionUser()
  if (!authUser) return null

  const supabase = await createClient()

  // The multi-tenant model lives in the `app` schema.
  const db = supabase.schema('app')

  // Single round trip for the user row + designation + club memberships.
  const [{ data: userRow }, { data: facultyRow }, { data: memberships }] = await Promise.all([
    db
      .from('users')
      .select('id, role, organization_id, institution_id, full_name, email, avatar_url, status')
      .eq('id', authUser.id)
      .maybeSingle(),
    db
      .from('faculty_profiles')
      .select('designation')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    db
      .from('club_members')
      .select('club_id, role')
      .eq('student_id', authUser.id),
  ])

  if (!userRow) return null

  const role = userRow.role as SystemRole
  const designation = (facultyRow?.designation as FacultyDesignation | undefined) ?? null
  const clubRoles: ClubMembership[] = (memberships ?? []).map((m) => ({
    clubId: m.club_id as string,
    role: m.role as ClubRole,
  }))

  const permissions = computeSystemPermissions(role, designation)

  const user: SessionUser = {
    id: userRow.id as string,
    role,
    organizationId: (userRow.organization_id as string | null) ?? null,
    institutionId: (userRow.institution_id as string | null) ?? null,
    fullName: userRow.full_name as string,
    email: userRow.email as string,
    avatarUrl: (userRow.avatar_url as string | null) ?? null,
    status: userRow.status as string,
  }

  const execClubIds = new Set(
    clubRoles.filter((c) => CLUB_EXEC_ROLES.includes(c.role)).map((c) => c.clubId),
  )
  const clubRoleMap = new Map(clubRoles.map((c) => [c.clubId, c.role]))

  return {
    user,
    facultyDesignation: designation,
    clubRoles,
    permissions,
    isSuperAdmin: role === SYSTEM_ROLES.SUPER_ADMIN,
    isActive: user.status === TENANT_STATUS.ACTIVE,
    can: (permission) => permissions.has(permission),
    isClubExec: (clubId) => execClubIds.has(clubId),
    clubRole: (clubId) => clubRoleMap.get(clubId) ?? null,
  }
})
