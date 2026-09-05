/**
 * CampusDex — Legacy Profile Roles (single source of truth)
 * ---------------------------------------------------------------------------
 * Governs `profiles.role` in the current /(dashboard) app. Every admin /
 * superadmin decision should flow through the predicates here instead of
 * scattered `role === 'admin' || role === 'superadmin'` string comparisons,
 * which previously drifted (inconsistent labels) and silently excluded
 * `superadmin` from staff-only features.
 *
 * Role model — `superadmin` is a strict SUPERSET of `admin`:
 *   superadmin ⊃ admin ⊃ (panel access)
 *   • admin       — full admin panel: users, clubs, events, verification.
 *   • superadmin  — everything admin can do, PLUS managing other admins and
 *                   assigning the superadmin role itself.
 *
 * @deprecated for authorization decisions. Migration 195 moved the source of
 * truth to `public.memberships` + `public.role_permissions`, where a role
 * carries an `org_unit_id` and its capabilities are rows rather than code.
 *
 * These predicates are NOT permission-backed and cannot become so: they are
 * synchronous and take a role string, while a permission check is a database
 * read. Rewriting them would mean changing all 38 call sites at once, which is
 * exactly the flag day migration 195 was shaped to avoid. They therefore keep
 * their present behaviour EXACTLY, and remain correct — `has_role()` still
 * answers from `profiles.role` — while call sites migrate one at a time to:
 *
 *   const ctx = await requirePermission(PERMISSIONS.LIBRARY_MANAGE)
 *   const ctx = await requirePermissionAt(PERMISSIONS.STUDENT_VIEW_SCOPED, unitId)
 *
 * New code should not import from this file.
 */

export const PROFILE_ROLES = {
  SUPERADMIN: 'superadmin',
  ADMIN: 'admin',
  FACULTY: 'faculty',
  CLUB_LEADER: 'club_leader',
  LIBRARIAN: 'librarian',
  STUDENT: 'student',
  USER: 'user',
} as const

export type ProfileRole = (typeof PROFILE_ROLES)[keyof typeof PROFILE_ROLES]

/**
 * Legacy `profiles.role` -> scoped role in `public.memberships`.
 *
 * The one place that knows the correspondence. Migration 195's backfill uses
 * exactly this mapping; if you change one, change both or the parity check in
 * that migration's notes will start failing.
 */
export const LEGACY_TO_SCOPED_ROLE: Record<string, string> = {
  superadmin: 'super_admin',
  admin: 'institution_admin',
  librarian: 'librarian',
  club_leader: 'club_leader',
  faculty: 'faculty',
  student: 'student',
  user: 'student',
}

/** Roles that can open the admin panel. */
export const ADMIN_ROLES: readonly string[] = [PROFILE_ROLES.ADMIN, PROFILE_ROLES.SUPERADMIN]

// --- predicates (null-safe; accept the raw string from the DB) --------------

export function isSuperAdmin(role?: string | null): boolean {
  return role === PROFILE_ROLES.SUPERADMIN || role === 'super_admin'
}

/** admin OR superadmin OR tenant admins — use this for every "is this an administrator" check. */
export function isAdmin(role?: string | null): boolean {
  if (!role) return false
  return (
    role === PROFILE_ROLES.ADMIN ||
    role === PROFILE_ROLES.SUPERADMIN ||
    role === 'super_admin' ||
    role === 'organization_admin' ||
    role === 'institution_admin'
  )
}

export function isFaculty(role?: string | null): boolean {
  return role === PROFILE_ROLES.FACULTY || role === 'faculty'
}

/** Library desk staff. No super-tier above it, so plain equality. */
export function isLibrarian(role?: string | null): boolean {
  return role === PROFILE_ROLES.LIBRARIAN
}

export function isClubLeader(role?: string | null): boolean {
  return role === PROFILE_ROLES.CLUB_LEADER
}

/** Elevated staff: administrators or faculty. */
export function isStaff(role?: string | null): boolean {
  return isAdmin(role) || isFaculty(role)
}

/** Who can create posts / events / announcements (staff + club leaders). */
export function canCreateContent(role?: string | null): boolean {
  return isStaff(role) || isClubLeader(role)
}

/**
 * Faculty grants — an admin ticks these per faculty account (migration 170).
 * Admins and club leaders are always allowed; faculty only when granted, which
 * is exactly what the RLS policies on `events` / `event_banners` enforce.
 */
export interface GrantedProfile {
  role?: string | null
  can_create_events?: boolean | null
  can_create_banners?: boolean | null
}

export function canCreateEvents(profile?: GrantedProfile | null): boolean {
  if (!profile) return false
  if (isAdmin(profile.role) || isClubLeader(profile.role)) return true
  return isFaculty(profile.role) && !!profile.can_create_events
}

export function canCreateBanners(profile?: GrantedProfile | null): boolean {
  if (!profile) return false
  if (isAdmin(profile.role)) return true
  return isFaculty(profile.role) && !!profile.can_create_banners
}

/** Only a superadmin may promote/demote admins or grant the superadmin role. */
export function canManageAdmins(role?: string | null): boolean {
  return isSuperAdmin(role)
}

// --- display metadata -------------------------------------------------------

export function getRoleLabel(role?: string | null): string {
  switch (role) {
    case PROFILE_ROLES.SUPERADMIN: return 'Super Admin'
    case PROFILE_ROLES.ADMIN: return 'Administrator'
    case PROFILE_ROLES.FACULTY: return 'Faculty'
    case PROFILE_ROLES.CLUB_LEADER: return 'Club Leader'
    case PROFILE_ROLES.LIBRARIAN: return 'Librarian'
    case 'alumni': return 'Alumni'
    default: return 'Student'
  }
}

export interface RoleBadge {
  label: string
  /** lucide icon name, resolved by the rendering component. */
  icon: 'Crown' | 'Shield' | 'GraduationCap' | null
  /** Tailwind classes giving each role a distinct identity. */
  className: string
  /** Accent color token for icons/text. */
  accent: string
}

/**
 * Visual identity per role. Superadmin gets a distinct gold/gradient treatment
 * with a crown so it reads as clearly above a regular administrator.
 */
export function getRoleBadge(role?: string | null): RoleBadge {
  switch (role) {
    case PROFILE_ROLES.SUPERADMIN:
      return {
        label: 'Super Admin',
        icon: 'Crown',
        className:
          'bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-sm',
        accent: 'text-amber-400',
      }
    case PROFILE_ROLES.ADMIN:
      return {
        label: 'Administrator',
        icon: 'Shield',
        className: 'bg-primary/15 text-primary',
        accent: 'text-primary',
      }
    case PROFILE_ROLES.FACULTY:
      return {
        label: 'Faculty',
        icon: 'GraduationCap',
        className: 'bg-emerald-500/15 text-emerald-500',
        accent: 'text-emerald-400',
      }
    default:
      return { label: getRoleLabel(role), icon: null, className: 'bg-muted text-foreground', accent: 'text-primary' }
  }
}
