/**
 * CampusDex — Roles, Designations & Statuses
 * ---------------------------------------------------------------------------
 * Single source of truth for every role/status string in the app. These MUST
 * mirror the Postgres enums in migration 100/101. Never hardcode a role string
 * elsewhere — import from here so a rename is a compile error, not a bug.
 */

// --- System role (one per user; mirrors app_role enum) ---------------------
export const SYSTEM_ROLES = {
  SUPER_ADMIN: 'super_admin',
  ORGANIZATION_ADMIN: 'organization_admin',
  INSTITUTION_ADMIN: 'institution_admin',
  FACULTY: 'faculty',
  STUDENT: 'student',
} as const
export type SystemRole = (typeof SYSTEM_ROLES)[keyof typeof SYSTEM_ROLES]

/**
 * --- Scoped roles (mirrors public.app_roles) -------------------------------
 *
 * The 12 personas the permission matrix must express. These are the `role`
 * column of `public.memberships`, and each is paired with an `org_unit_id`
 * that says how far it reaches — an HOD over a department subtree, a class
 * coordinator over one section, a TPO institution-wide.
 *
 * Adding a persona is an INSERT into app_roles + role_permissions. This
 * constant exists so TypeScript call sites get a compile error on a typo, NOT
 * as the source of truth: the role -> permission mapping lives in the database
 * precisely so a new persona needs no deploy.
 */
export const SCOPED_ROLES = {
  SUPER_ADMIN: 'super_admin',
  INSTITUTION_ADMIN: 'institution_admin',
  DEPARTMENT_HEAD: 'department_head',
  FACULTY: 'faculty',
  CLASS_COORDINATOR: 'class_coordinator',
  EXAM_CELL: 'exam_cell',
  ACCOUNTS: 'accounts',
  ADMISSION_OFFICER: 'admission_officer',
  LIBRARIAN: 'librarian',
  HOSTEL_WARDEN: 'hostel_warden',
  TRANSPORT_INCHARGE: 'transport_incharge',
  TPO: 'tpo',
  CLUB_LEADER: 'club_leader',
  STUDENT: 'student',
} as const
export type ScopedRole = (typeof SCOPED_ROLES)[keyof typeof SCOPED_ROLES]

/** The levels of `public.org_units.kind`, outermost first. */
export const ORG_UNIT_KINDS = ['institution', 'department', 'program', 'section'] as const
export type OrgUnitKind = (typeof ORG_UNIT_KINDS)[number]

export const SCOPED_ROLE_LABELS: Record<ScopedRole, string> = {
  super_admin: 'Super Admin',
  institution_admin: 'Institution Admin',
  department_head: 'Department Head (HOD)',
  faculty: 'Faculty',
  class_coordinator: 'Class Coordinator',
  exam_cell: 'Exam Cell / CoE',
  accounts: 'Accounts / Fee Clerk',
  admission_officer: 'Admission Officer',
  librarian: 'Librarian',
  hostel_warden: 'Hostel Warden',
  transport_incharge: 'Transport In-charge',
  tpo: 'TPO',
  club_leader: 'Club Leader',
  student: 'Student',
}

// --- Faculty designation (refines a faculty user) --------------------------
export const FACULTY_DESIGNATIONS = {
  DIRECTOR: 'director',
  PRINCIPAL: 'principal',
  CLUB_MENTOR: 'club_mentor',
  FACULTY_COORDINATOR: 'faculty_coordinator',
  HOD: 'hod',
} as const
export type FacultyDesignation =
  (typeof FACULTY_DESIGNATIONS)[keyof typeof FACULTY_DESIGNATIONS]

// --- Club leadership role (stored per club_members row) ---------------------
export const CLUB_ROLES = {
  PRESIDENT: 'president',
  VICE_PRESIDENT: 'vice_president',
  HEAD_COORDINATOR: 'head_coordinator',
  HEAD: 'head',
  COORDINATOR: 'coordinator',
  VOLUNTEER: 'volunteer',
  MEMBER: 'member',
} as const
export type ClubRole = (typeof CLUB_ROLES)[keyof typeof CLUB_ROLES]

/** Club roles that confer management rights over a club (exec team). */
export const CLUB_EXEC_ROLES: readonly ClubRole[] = [
  CLUB_ROLES.PRESIDENT,
  CLUB_ROLES.VICE_PRESIDENT,
  CLUB_ROLES.HEAD_COORDINATOR,
  CLUB_ROLES.HEAD,
]

// --- Lifecycle status (tenant_status enum) ---------------------------------
export const TENANT_STATUS = {
  PENDING: 'pending',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  ARCHIVED: 'archived',
} as const
export type TenantStatus = (typeof TENANT_STATUS)[keyof typeof TENANT_STATUS]

// --- Event workflow status -------------------------------------------------
export const EVENT_STATUS = {
  DRAFT: 'draft',
  PENDING_APPROVAL: 'pending_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  ONGOING: 'ongoing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const
export type EventStatus = (typeof EVENT_STATUS)[keyof typeof EVENT_STATUS]

// --- Display metadata ------------------------------------------------------
export const ROLE_LABELS: Record<SystemRole, string> = {
  super_admin: 'Platform Super Admin',
  organization_admin: 'Organization Admin',
  institution_admin: 'Institution Admin',
  faculty: 'Faculty',
  student: 'Student',
}

export const FACULTY_DESIGNATION_LABELS: Record<FacultyDesignation, string> = {
  director: 'Director',
  principal: 'Principal',
  club_mentor: 'Club Mentor',
  faculty_coordinator: 'Faculty Coordinator',
  hod: 'Head of Department (HOD)',
}

export const CLUB_ROLE_LABELS: Record<ClubRole, string> = {
  president: 'President',
  vice_president: 'Vice President',
  head_coordinator: 'Head Coordinator',
  head: 'Head',
  coordinator: 'Coordinator',
  volunteer: 'Volunteer',
  member: 'Member',
}

/**
 * Tenancy tier of a system role — used to reason about scoping generically.
 * platform → no tenant; organization → org only; institution → org+inst.
 */
export const ROLE_SCOPE: Record<SystemRole, 'platform' | 'organization' | 'institution'> = {
  super_admin: 'platform',
  organization_admin: 'organization',
  institution_admin: 'institution',
  faculty: 'institution',
  student: 'institution',
}

/** Roles that may self-register (everything else is provisioned by an admin). */
export const SELF_REGISTERABLE_ROLES: readonly SystemRole[] = [
  SYSTEM_ROLES.FACULTY,
  SYSTEM_ROLES.STUDENT,
]
