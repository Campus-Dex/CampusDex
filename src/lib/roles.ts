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
 * The multi-tenant rebuild models this cleanly in `@/lib/rbac`; this module is
 * the equivalent for the legacy schema until that cutover completes.
 */

export const PROFILE_ROLES = {
  SUPERADMIN: 'superadmin',
  ADMIN: 'admin',
  FACULTY: 'faculty',
  CLUB_LEADER: 'club_leader',
  ALUMNI: 'alumni',
  STUDENT: 'student',
  USER: 'user',
} as const

export type ProfileRole = (typeof PROFILE_ROLES)[keyof typeof PROFILE_ROLES]

/** Roles that can open the admin panel. */
export const ADMIN_ROLES: readonly string[] = [PROFILE_ROLES.ADMIN, PROFILE_ROLES.SUPERADMIN]

// --- predicates (null-safe; accept the raw string from the DB) --------------

export function isSuperAdmin(role?: string | null): boolean {
  return role === PROFILE_ROLES.SUPERADMIN
}

/** admin OR superadmin — use this for every "is this an administrator" check. */
export function isAdmin(role?: string | null): boolean {
  return role === PROFILE_ROLES.ADMIN || role === PROFILE_ROLES.SUPERADMIN
}

export function isFaculty(role?: string | null): boolean {
  return role === PROFILE_ROLES.FACULTY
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
    case PROFILE_ROLES.ALUMNI: return 'Alumni'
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

/**
 * Break-glass superadmin identity used as a fallback in server-side admin
 * checks so the platform operator is never locked out (e.g. before the DB role
 * is set). Overridable via env; defaults to the historical value to preserve
 * existing access. Server-only — do not rely on this client-side.
 */
export const SUPERADMIN_FALLBACK_ROLLNO =
  process.env.SUPERADMIN_FALLBACK_ROLLNO || 'harshit_kumar_fa06'
