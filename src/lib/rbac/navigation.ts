/**
 * CampusDex — Dynamic Dashboard Navigation
 * ---------------------------------------------------------------------------
 * The sidebar is assembled from the caller's SessionContext, not hardcoded per
 * page. Each item declares:
 *   • `roles`         — which SYSTEM roles it is meant for (audience), and
 *   • `anyPermission` — the capability needed within that audience, and/or
 *   • context flags   — leadership relationships (club exec / volunteer).
 *
 * Role scoping matters because the super admin holds EVERY permission, so a
 * permission-only filter would show them student/leadership/institution modules
 * that don't apply to a platform operator. `roles` fixes that: a platform
 * operator sees platform + universal items only; a student sees personal +
 * leadership items; an institution admin sees management; etc.
 *
 * This is a UX affordance ONLY. Hiding a link is never a security control —
 * the guard + RLS behind each route are.
 */

import { PERMISSIONS, type Permission } from './permissions'
import { SYSTEM_ROLES, type SystemRole } from './roles'
import type { SessionContext } from './context'

export interface NavItem {
  key: string
  label: string
  href: string
  icon: string // lucide icon name — resolved in the client nav component
  /** Audience: only show for these system roles (undefined = every role). */
  roles?: SystemRole[]
  /** Requires ANY of these system permissions (empty = no capability gate). */
  anyPermission?: Permission[]
  /** Only show if the caller holds a club exec role somewhere. */
  requiresClubExec?: boolean
  /** Only show if the caller is an assigned volunteer somewhere. */
  requiresVolunteer?: boolean
  section: NavSection
}

export type NavSection = 'main' | 'leadership' | 'management' | 'organization' | 'platform'

/**
 * The new multi-tenant UI is mounted under the literal `/app` segment so it can
 * coexist with the legacy single-tenant routes during cutover. Catalogue hrefs
 * are authored WITHOUT the prefix; `buildNav` prepends it.
 */
export const APP_BASE = '/app'

const P = PERMISSIONS
const R = SYSTEM_ROLES

// Common audiences.
const INSTITUTION_MEMBERS: SystemRole[] = [R.INSTITUTION_ADMIN, R.FACULTY, R.STUDENT]

/**
 * The full navigation catalogue. Ordering within a section is preserved.
 */
const NAV_CATALOGUE: NavItem[] = [
  // --- Menu (universal + institution browse + personal) ---
  { key: 'home', label: 'Home', href: '/dashboard', icon: 'Home', section: 'main' },
  { key: 'clubs', label: 'Clubs', href: '/clubs', icon: 'Users', section: 'main', roles: INSTITUTION_MEMBERS, anyPermission: [P.CLUB_VIEW] },
  { key: 'events', label: 'Events', href: '/events', icon: 'CalendarDays', section: 'main', roles: INSTITUTION_MEMBERS, anyPermission: [P.EVENT_VIEW] },
  { key: 'calendar', label: 'Event Calendar', href: '/calendar', icon: 'Calendar', section: 'main', roles: INSTITUTION_MEMBERS, anyPermission: [P.EVENT_VIEW] },
  // Personal (student-only) modules.
  { key: 'my-registrations', label: 'My Registrations', href: '/me/registrations', icon: 'Ticket', section: 'main', roles: [R.STUDENT] },
  { key: 'my-certificates', label: 'My Certificates', href: '/me/certificates', icon: 'Award', section: 'main', roles: [R.STUDENT] },
  { key: 'qr-pass', label: 'QR Pass', href: '/me/pass', icon: 'QrCode', section: 'main', roles: [R.STUDENT] },

  // --- Leadership (contextual; students/faculty only) ---
  { key: 'club-admin', label: 'My Club', href: '/manage/club', icon: 'Shield', section: 'leadership', roles: [R.STUDENT, R.FACULTY], requiresClubExec: true },
  { key: 'club-members', label: 'Member Management', href: '/manage/club/members', icon: 'UserCog', section: 'leadership', roles: [R.STUDENT, R.FACULTY], requiresClubExec: true },
  { key: 'club-events', label: 'Event Management', href: '/manage/club/events', icon: 'CalendarPlus', section: 'leadership', roles: [R.STUDENT, R.FACULTY], requiresClubExec: true },
  { key: 'scanner', label: 'QR Scanner', href: '/manage/scanner', icon: 'ScanLine', section: 'leadership', roles: [R.STUDENT, R.FACULTY], requiresVolunteer: true },
  { key: 'checkin', label: 'Check-in Dashboard', href: '/manage/checkin', icon: 'CheckCircle', section: 'leadership', roles: [R.STUDENT, R.FACULTY, R.INSTITUTION_ADMIN], anyPermission: [P.EVENT_CHECKIN] },
  { key: 'volunteers', label: 'Volunteer Management', href: '/manage/volunteers', icon: 'HandHelping', section: 'leadership', roles: [R.STUDENT, R.FACULTY, R.INSTITUTION_ADMIN], anyPermission: [P.EVENT_MANAGE_VOLUNTEERS] },

  // --- Institution management (institution admin + faculty) ---
  { key: 'inst-overview', label: 'Institution', href: '/admin', icon: 'Building2', section: 'management', roles: [R.INSTITUTION_ADMIN, R.FACULTY], anyPermission: [P.INSTITUTION_VIEW_ANALYTICS] },
  { key: 'manage-clubs', label: 'Clubs', href: '/admin/clubs', icon: 'Users', section: 'management', roles: [R.INSTITUTION_ADMIN], anyPermission: [P.CLUB_CREATE, P.CLUB_UPDATE] },
  { key: 'manage-events', label: 'Events', href: '/admin/events', icon: 'CalendarDays', section: 'management', roles: [R.INSTITUTION_ADMIN], anyPermission: [P.EVENT_CREATE, P.EVENT_APPROVE] },
  { key: 'approvals', label: 'Pending Approvals', href: '/admin/approvals', icon: 'ClipboardCheck', section: 'management', roles: [R.INSTITUTION_ADMIN, R.FACULTY], anyPermission: [P.EVENT_APPROVE, P.USER_APPROVE] },
  { key: 'people', label: 'People', href: '/admin/users', icon: 'IdCard', section: 'management', roles: [R.INSTITUTION_ADMIN], anyPermission: [P.USER_MANAGE] },
  { key: 'certificates-admin', label: 'Certificates', href: '/admin/certificates', icon: 'Award', section: 'management', roles: [R.INSTITUTION_ADMIN], anyPermission: [P.EVENT_ISSUE_CERTIFICATE] },
  { key: 'announcements', label: 'Announcements', href: '/admin/announcements', icon: 'Megaphone', section: 'management', roles: [R.INSTITUTION_ADMIN, R.FACULTY], anyPermission: [P.ANNOUNCEMENT_PUBLISH] },
  { key: 'reports', label: 'Reports', href: '/admin/reports', icon: 'FileBarChart', section: 'management', roles: [R.INSTITUTION_ADMIN, R.FACULTY], anyPermission: [P.REPORT_VIEW, P.EVENT_VIEW_REPORTS] },
  { key: 'analytics', label: 'Analytics', href: '/admin/analytics', icon: 'BarChart3', section: 'management', roles: [R.INSTITUTION_ADMIN], anyPermission: [P.INSTITUTION_VIEW_ANALYTICS] },

  // --- Organization (organization admin) ---
  { key: 'org-institutions', label: 'Institutions', href: '/org/institutions', icon: 'Building', section: 'organization', roles: [R.ORGANIZATION_ADMIN], anyPermission: [P.INSTITUTION_CREATE] },
  { key: 'org-admins', label: 'Admins', href: '/org/admins', icon: 'ShieldCheck', section: 'organization', roles: [R.ORGANIZATION_ADMIN], anyPermission: [P.ADMIN_ASSIGN] },
  { key: 'org-analytics', label: 'Analytics', href: '/org/analytics', icon: 'BarChart3', section: 'organization', roles: [R.ORGANIZATION_ADMIN], anyPermission: [P.ORG_VIEW_ANALYTICS] },
  { key: 'org-branding', label: 'Branding', href: '/org/branding', icon: 'Palette', section: 'organization', roles: [R.ORGANIZATION_ADMIN], anyPermission: [P.ORG_UPDATE] },

  // --- Platform (super admin) ---
  { key: 'platform-orgs', label: 'Organizations', href: '/platform/organizations', icon: 'Globe', section: 'platform', roles: [R.SUPER_ADMIN], anyPermission: [P.ORG_CREATE] },
  { key: 'platform-subs', label: 'Subscriptions', href: '/platform/subscriptions', icon: 'CreditCard', section: 'platform', roles: [R.SUPER_ADMIN], anyPermission: [P.SUBSCRIPTION_MANAGE] },
  { key: 'platform-analytics', label: 'Platform Analytics', href: '/platform/analytics', icon: 'Activity', section: 'platform', roles: [R.SUPER_ADMIN], anyPermission: [P.PLATFORM_MANAGE] },
  { key: 'audit', label: 'Audit Logs', href: '/platform/audit', icon: 'ScrollText', section: 'platform', roles: [R.SUPER_ADMIN], anyPermission: [P.AUDIT_VIEW] },

  // --- Always-on tail (universal) ---
  { key: 'notifications', label: 'Notifications', href: '/notifications', icon: 'Bell', section: 'main' },
  { key: 'profile', label: 'Profile', href: '/profile', icon: 'User', section: 'main' },
  { key: 'settings', label: 'Settings', href: '/settings', icon: 'Settings', section: 'main' },
]

function isVisible(item: NavItem, ctx: SessionContext): boolean {
  // 1. Audience: is this item meant for the caller's system role?
  if (item.roles && !item.roles.includes(ctx.user.role)) return false

  // 2. Contextual leadership relationships.
  if (item.requiresClubExec && ctx.clubRoles.every((c) => !ctx.isClubExec(c.clubId))) {
    return false
  }
  if (item.requiresVolunteer) {
    const isVolunteer = ctx.clubRoles.some((c) => c.role === 'volunteer')
    if (!isVolunteer && !ctx.can(P.EVENT_CHECKIN)) return false
  }

  // 3. Capability within the audience.
  if (item.anyPermission && item.anyPermission.length > 0) {
    return item.anyPermission.some((p) => ctx.can(p))
  }
  return true
}

export interface NavGroup {
  section: NavSection
  label: string
  items: NavItem[]
}

const SECTION_LABELS: Record<NavSection, string> = {
  main: 'Menu',
  leadership: 'Leadership',
  management: 'Management',
  organization: 'Organization',
  platform: 'Platform',
}

const SECTION_ORDER: NavSection[] = ['main', 'leadership', 'management', 'organization', 'platform']

const withBase = (i: NavItem): NavItem => ({ ...i, href: APP_BASE + i.href })

/** Build the caller's grouped, role- + permission-filtered navigation. */
export function buildNav(ctx: SessionContext): NavGroup[] {
  const visible = NAV_CATALOGUE.filter((i) => isVisible(i, ctx)).map(withBase)
  return SECTION_ORDER.map((section) => ({
    section,
    label: SECTION_LABELS[section],
    items: visible.filter((i) => i.section === section),
  })).filter((g) => g.items.length > 0)
}

/** Flat list (e.g. for a command palette / mobile nav). */
export function buildFlatNav(ctx: SessionContext): NavItem[] {
  return NAV_CATALOGUE.filter((i) => isVisible(i, ctx)).map(withBase)
}
