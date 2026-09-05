/**
 * CampusDex — Permission Model
 * ---------------------------------------------------------------------------
 * Permissions are fine-grained capability strings ("noun.verb"). Every server
 * action / route derives its authorization from `hasPermission(...)` against
 * the caller's session — never from a frontend flag.
 *
 * Two layers of authority combine:
 *   1. SYSTEM permissions  — granted by the user's system role (this file).
 *   2. CONTEXTUAL grants   — granted by a relationship to a specific resource
 *      (being a club's president, an event's mentor, an assigned volunteer).
 *      These are resolved per-resource in the service layer / RLS, NOT here.
 *
 * This matrix answers "may a role EVER do X within its own tenant?". Data
 * isolation (which org/institution) is enforced separately by tenant scoping
 * + RLS. A permission is necessary but not sufficient — the row must also be
 * in the caller's tenant.
 */

import { SYSTEM_ROLES, type SystemRole, type FacultyDesignation } from './roles'

export const PERMISSIONS = {
  // Platform
  PLATFORM_MANAGE: 'platform.manage',
  ORG_CREATE: 'org.create',
  ORG_DELETE: 'org.delete',
  ORG_SUSPEND: 'org.suspend',
  ORG_UPDATE: 'org.update',
  ORG_VIEW_ANALYTICS: 'org.view_analytics',
  SUBSCRIPTION_MANAGE: 'subscription.manage',
  AUDIT_VIEW: 'audit.view',

  // Institutions
  INSTITUTION_CREATE: 'institution.create',
  INSTITUTION_DELETE: 'institution.delete',
  INSTITUTION_UPDATE: 'institution.update',
  INSTITUTION_VIEW_ANALYTICS: 'institution.view_analytics',

  // Users
  USER_INVITE: 'user.invite',
  USER_APPROVE: 'user.approve',
  USER_MANAGE: 'user.manage',
  USER_ASSIGN_ROLE: 'user.assign_role',
  ADMIN_ASSIGN: 'admin.assign', // assign org/institution admins

  // Clubs
  CLUB_CREATE: 'club.create',
  CLUB_DELETE: 'club.delete',
  CLUB_UPDATE: 'club.update',
  CLUB_MANAGE_MEMBERS: 'club.manage_members',
  CLUB_ASSIGN_LEADERSHIP: 'club.assign_leadership',
  CLUB_ASSIGN_MENTOR: 'club.assign_mentor',
  CLUB_POST: 'club.post',
  CLUB_VIEW: 'club.view',

  // Events
  EVENT_CREATE: 'event.create',
  EVENT_UPDATE: 'event.update',
  EVENT_DELETE: 'event.delete',
  EVENT_SUBMIT: 'event.submit',           // submit for approval
  EVENT_APPROVE: 'event.approve',         // approve/reject
  EVENT_APPROVE_FLAGSHIP: 'event.approve_flagship',
  EVENT_REGISTER: 'event.register',
  EVENT_CHECKIN: 'event.checkin',         // scan / mark attendance
  EVENT_MANAGE_VOLUNTEERS: 'event.manage_volunteers',
  EVENT_ISSUE_CERTIFICATE: 'event.issue_certificate',
  EVENT_UPLOAD_GALLERY: 'event.upload_gallery',
  EVENT_SUBMIT_FEEDBACK: 'event.submit_feedback',
  EVENT_VIEW_REPORTS: 'event.view_reports',
  EVENT_VIEW: 'event.view',

  // Announcements
  ANNOUNCEMENT_PUBLISH: 'announcement.publish',

  // Reports & analytics
  REPORT_GENERATE: 'report.generate',
  REPORT_VIEW: 'report.view',

  // Library
  LIBRARY_MANAGE: 'library.manage',
  LIBRARY_CIRCULATE: 'library.circulate',
  LIBRARY_FINE_MANAGE: 'library.fine_manage',

  // Examinations
  EXAM_MANAGE: 'exam.manage',
  EXAM_PUBLISH_RESULT: 'exam.publish_result',

  // Fees
  FEE_COLLECT: 'fee.collect',
  FEE_MANAGE: 'fee.manage',

  // Admissions, hostel, transport, placement
  ADMISSION_MANAGE: 'admission.manage',
  HOSTEL_MANAGE: 'hostel.manage',
  TRANSPORT_MANAGE: 'transport.manage',
  PLACEMENT_MANAGE: 'placement.manage',

  /** See the full picture of students inside your scope (HOD, coordinator). */
  STUDENT_VIEW_SCOPED: 'student.view_scoped',
} as const

/**
 * Every module the permission grid covers. A module is the noun half of a
 * `noun.verb` permission.
 */
export const MODULES = [
  'platform', 'org', 'institution', 'user', 'club', 'event', 'announcement',
  'report', 'audit', 'library', 'exam', 'fee', 'admission', 'hostel',
  'transport', 'placement', 'student', 'subscription', 'admin',
] as const
export type Module = (typeof MODULES)[number]

export const CRUD_ACTIONS = ['read', 'create', 'update', 'delete'] as const
export type CrudAction = (typeof CRUD_ACTIONS)[number]

/**
 * `library.read`, `hostel.update`, and the other 74.
 *
 * A template literal type rather than 76 hand-written constants: the same
 * compile-time safety, and adding a module is one entry in MODULES instead of
 * four more lines. Seeded into `public.role_permissions` by migration 197.
 */
export type ModulePermission = `${Module}.${CrudAction}`

/** Build a CRUD permission. `mod('hostel', 'update')` → 'hostel.update'. */
export function mod(module: Module, action: CrudAction): ModulePermission {
  return `${module}.${action}`
}

/**
 * Anything a guard can be asked about: a named capability from PERMISSIONS, or
 * a CRUD cell. The named ones are not replaceable by CRUD — issuing a book is
 * `library.circulate`, not "creating a loan row", and approving an event is a
 * decision rather than an update.
 */
export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS] | ModulePermission

const P = PERMISSIONS

/** Everything a student may do without any leadership role. */
const STUDENT_BASE: Permission[] = [
  P.CLUB_VIEW,
  P.EVENT_VIEW,
  P.EVENT_REGISTER,
  P.EVENT_SUBMIT_FEEDBACK,
]

/**
 * SYSTEM permission matrix.
 *
 * @deprecated Superseded by `public.role_permissions`, which is seeded from
 * this shape in migration 195. The mapping lives in the database so a new
 * persona (Hostel Warden, TPO) is an INSERT rather than a deploy — see
 * `getSessionContext()`, which loads it at request time. Kept only for the
 * legacy `app.*` tenancy path in `src/actions/tenancy.ts`.
 */
export const ROLE_PERMISSIONS: Record<SystemRole, readonly Permission[]> = {
  [SYSTEM_ROLES.SUPER_ADMIN]: Object.values(P), // full platform authority

  [SYSTEM_ROLES.ORGANIZATION_ADMIN]: [
    P.INSTITUTION_CREATE,
    P.INSTITUTION_DELETE,
    P.INSTITUTION_UPDATE,
    P.INSTITUTION_VIEW_ANALYTICS,
    P.ORG_UPDATE,
    P.ORG_VIEW_ANALYTICS,
    P.ADMIN_ASSIGN,
    P.USER_MANAGE,
    P.AUDIT_VIEW,
    P.CLUB_VIEW,
    P.EVENT_VIEW,
    P.EVENT_VIEW_REPORTS,
    P.REPORT_GENERATE,
    P.REPORT_VIEW,
  ],

  [SYSTEM_ROLES.INSTITUTION_ADMIN]: [
    P.INSTITUTION_UPDATE,
    P.INSTITUTION_VIEW_ANALYTICS,
    P.USER_INVITE,
    P.USER_APPROVE,
    P.USER_MANAGE,
    P.USER_ASSIGN_ROLE,
    P.CLUB_CREATE,
    P.CLUB_DELETE,
    P.CLUB_UPDATE,
    P.CLUB_MANAGE_MEMBERS,
    P.CLUB_ASSIGN_LEADERSHIP,
    P.CLUB_ASSIGN_MENTOR,
    P.CLUB_POST,
    P.CLUB_VIEW,
    P.EVENT_CREATE,
    P.EVENT_UPDATE,
    P.EVENT_DELETE,
    P.EVENT_SUBMIT,
    P.EVENT_APPROVE,
    P.EVENT_APPROVE_FLAGSHIP,
    P.EVENT_CHECKIN,
    P.EVENT_MANAGE_VOLUNTEERS,
    P.EVENT_ISSUE_CERTIFICATE,
    P.EVENT_UPLOAD_GALLERY,
    P.EVENT_VIEW_REPORTS,
    P.EVENT_VIEW,
    P.ANNOUNCEMENT_PUBLISH,
    P.AUDIT_VIEW,
    P.REPORT_GENERATE,
    P.REPORT_VIEW,
  ],

  // Base faculty; refined per designation below.
  [SYSTEM_ROLES.FACULTY]: [
    P.CLUB_VIEW,
    P.EVENT_VIEW,
    P.EVENT_VIEW_REPORTS,
  ],

  [SYSTEM_ROLES.STUDENT]: STUDENT_BASE,
}

/**
 * Faculty designation adds supervisory permissions on top of base faculty.
 * A faculty user's effective system permissions = FACULTY ∪ designation set.
 */
export const FACULTY_DESIGNATION_PERMISSIONS: Record<FacultyDesignation, readonly Permission[]> = {
  director: [
    P.INSTITUTION_VIEW_ANALYTICS,
    P.EVENT_APPROVE_FLAGSHIP,
    P.EVENT_VIEW_REPORTS,
    P.REPORT_VIEW,
  ],
  principal: [
    P.INSTITUTION_VIEW_ANALYTICS,
    P.EVENT_APPROVE,
    P.EVENT_APPROVE_FLAGSHIP,
    P.ANNOUNCEMENT_PUBLISH,
    P.EVENT_VIEW_REPORTS,
    P.REPORT_VIEW,
  ],
  club_mentor: [
    P.EVENT_APPROVE, // for their mentored clubs (scoped in RLS)
    P.CLUB_POST,
    P.CLUB_MANAGE_MEMBERS,
    P.EVENT_VIEW_REPORTS,
  ],
  faculty_coordinator: [
    P.EVENT_MANAGE_VOLUNTEERS,
    P.EVENT_CHECKIN,
    P.EVENT_UPLOAD_GALLERY,
  ],
  hod: [
    P.INSTITUTION_VIEW_ANALYTICS,
    P.EVENT_APPROVE,
    P.EVENT_APPROVE_FLAGSHIP,
    P.EVENT_VIEW_REPORTS,
    P.REPORT_VIEW,
  ],
}

/**
 * Contextual permissions granted by a leadership relationship to a SPECIFIC
 * resource. Callers pass what they know about the caller's relationship to the
 * target; this returns the extra permissions that unlock for that resource.
 *
 * This never widens tenant scope — it only augments capability inside a tenant
 * the caller already belongs to.
 */
export function contextualClubPermissions(isExec: boolean): Permission[] {
  if (!isExec) return []
  return [
    P.CLUB_UPDATE,
    P.CLUB_MANAGE_MEMBERS,
    P.CLUB_ASSIGN_LEADERSHIP,
    P.CLUB_POST,
    P.EVENT_CREATE,
    P.EVENT_UPDATE,
    P.EVENT_SUBMIT,
    P.EVENT_MANAGE_VOLUNTEERS,
    P.EVENT_UPLOAD_GALLERY,
    P.EVENT_VIEW_REPORTS,
  ]
}

export function contextualEventScanPermissions(canScan: boolean): Permission[] {
  return canScan ? [P.EVENT_CHECKIN] : []
}
