/**
 * CampusDex — Session & Tenant Context (server-only)
 * ---------------------------------------------------------------------------
 * Resolves the authenticated caller into a fully-hydrated `SessionContext`:
 * their role, their scoped memberships, and the permissions those confer.
 *
 * This is the ONLY place the app should learn "who is this and what may they
 * do". Server actions/routes call `requireSession()` (see guard.ts) rather
 * than re-querying the user.
 *
 * Where the data comes from, and why it is split:
 *
 *   public.profiles          the live role column, name, avatar, department.
 *                            Every feature in /(dashboard) runs on this.
 *   public.memberships       role + org_unit_id. The scoped model.
 *   public.role_permissions  role -> permission. DATA, not code, so a new
 *                            persona needs no deploy.
 *   public.org_units         the tree, loaded flat so subtree checks are sync.
 *   app.users                organization_id / institution_id ONLY.
 *
 * That last read looks odd and is deliberate: `public.profiles` has no tenant
 * columns, and `assertSameInstitution()` in guard.ts — used by
 * `src/actions/tenancy.ts` — needs them. Dropping it would silently break
 * those guards, so the tenant ids keep coming from the schema that has them
 * until the tenancy actions move over too.
 */

import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { type Permission } from './permissions'
import {
  CLUB_EXEC_ROLES,
  SCOPED_ROLES,
  TENANT_STATUS,
  type SystemRole,
  type FacultyDesignation,
  type ClubRole,
} from './roles'
import {
  effectivePermissions,
  grantsPermission,
  type ParentMap,
  type ScopedMembership,
} from './scope'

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
  /** Scoped role grants: what they are, and how far each one reaches. */
  memberships: ScopedMembership[]
  /** Every permission held, ignoring scope. Use `canAt` when scope matters. */
  permissions: ReadonlySet<Permission>

  // --- convenience predicates ---
  isSuperAdmin: boolean
  isActive: boolean
  /** Does the caller hold this permission anywhere? */
  can(permission: Permission): boolean
  /**
   * Does the caller hold this permission over `orgUnitId` specifically?
   *
   * This is the one to reach for on departmental or section data — `can()`
   * answers "at all", which is not the same question for an HOD scoped to one
   * department.
   */
  canAt(permission: Permission, orgUnitId: string | null): boolean
  /** The org units this caller is scoped to. Empty means unscoped or none. */
  scopedUnitIds: string[]
  /** Is the caller an exec (president/VP/head) of the given club? */
  isClubExec(clubId: string): boolean
  /** The caller's role within a specific club, if any. */
  clubRole(clubId: string): ClubRole | null
}

/**
 * Load the current caller's full context, or `null` if unauthenticated.
 * Wrapped in React `cache` so multiple guards in one request share one query.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const authUser = await getSessionUser()
  if (!authUser) return null

  const supabase = await createClient()
  // org_units / memberships / role_permissions land in the generated Database
  // types only once migration 195 has been applied to the project — regenerate
  // them then and this cast goes away.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const tenantDb = supabase.schema('app')

  const [
    { data: profileRow },
    { data: membershipRows },
    { data: permissionRows },
    { data: unitRows },
    { data: tenantRow },
    { data: facultyRow },
    { data: clubRows },
  ] = await Promise.all([
    db.from('profiles')
      .select('id, role, full_name, email, avatar_url, department')
      .eq('id', authUser.id)
      .maybeSingle(),
    db.from('memberships')
      .select('role, org_unit_id, expires_at')
      .eq('user_id', authUser.id),
    db.from('role_permissions').select('role, permission'),
    db.from('org_units').select('id, parent_id'),
    tenantDb.from('users')
      .select('organization_id, institution_id, status')
      .eq('id', authUser.id)
      .maybeSingle(),
    tenantDb.from('faculty_profiles')
      .select('designation')
      .eq('user_id', authUser.id)
      .maybeSingle(),
    tenantDb.from('club_members')
      .select('club_id, role')
      .eq('student_id', authUser.id),
  ])

  if (!profileRow) return null

  const now = Date.now()
  const memberships: ScopedMembership[] = (membershipRows ?? [])
    .filter((m: { expires_at: string | null }) =>
      !m.expires_at || new Date(m.expires_at).getTime() > now)
    .map((m: { role: string; org_unit_id: string | null }) => ({
      role: m.role,
      orgUnitId: m.org_unit_id,
    }))

  const rolePermissions = new Map<string, Set<string>>()
  for (const row of (permissionRows ?? []) as { role: string; permission: string }[]) {
    let set = rolePermissions.get(row.role)
    if (!set) rolePermissions.set(row.role, (set = new Set()))
    set.add(row.permission)
  }

  const parentOf: ParentMap = new Map(
    ((unitRows ?? []) as { id: string; parent_id: string | null }[])
      .map(u => [u.id, u.parent_id] as const),
  )

  const permissions = effectivePermissions(memberships, rolePermissions) as Set<Permission>

  const role = profileRow.role as SystemRole
  const designation = (facultyRow?.designation as FacultyDesignation | undefined) ?? null
  const clubRoles: ClubMembership[] = (clubRows ?? []).map(
    (m: { club_id: string; role: string }) => ({ clubId: m.club_id, role: m.role as ClubRole }),
  )

  const user: SessionUser = {
    id: profileRow.id as string,
    role,
    organizationId: (tenantRow?.organization_id as string | null) ?? null,
    institutionId: (tenantRow?.institution_id as string | null) ?? null,
    fullName: profileRow.full_name as string,
    email: profileRow.email as string,
    avatarUrl: (profileRow.avatar_url as string | null) ?? null,
    // Status lives on the tenant row; absent one, an existing profile is live.
    status: (tenantRow?.status as string | undefined) ?? TENANT_STATUS.ACTIVE,
  }

  const execClubIds = new Set(
    clubRoles.filter(c => CLUB_EXEC_ROLES.includes(c.role)).map(c => c.clubId),
  )
  const clubRoleMap = new Map(clubRoles.map(c => [c.clubId, c.role]))

  return {
    user,
    facultyDesignation: designation,
    clubRoles,
    memberships,
    permissions,
    isSuperAdmin: memberships.some(m => m.role === SCOPED_ROLES.SUPER_ADMIN),
    isActive: user.status === TENANT_STATUS.ACTIVE,
    can: permission => permissions.has(permission),
    canAt: (permission, orgUnitId) =>
      grantsPermission(memberships, rolePermissions, permission, orgUnitId, parentOf),
    scopedUnitIds: memberships
      .map(m => m.orgUnitId)
      .filter((id): id is string => id !== null),
    isClubExec: clubId => execClubIds.has(clubId),
    clubRole: clubId => clubRoleMap.get(clubId) ?? null,
  }
})
