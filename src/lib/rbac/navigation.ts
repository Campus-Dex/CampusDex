/**
 * CampusDex — Dynamic Dashboard Navigation
 * ---------------------------------------------------------------------------
 * The sidebar/dashboard is assembled from the caller's SessionContext, not
 * hardcoded per page. Each nav item declares what it requires; `buildNav()`
 * filters the catalogue against the caller's permissions and leadership so
 * every role — and every student's extra leadership modules — appears
 * automatically without bespoke routing logic.
 *
 * This is a UX affordance ONLY. Hiding a link is never a security control;
 * the guard + RLS behind each route are. A user who forges a URL still hits
 * the server-side checks.
 */

import { PERMISSIONS, type Permission } from './permissions'
import type { SessionContext } from './context'

export interface NavItem {
  key: string
  label: string
  href: string
  icon: string // lucide icon name — resolved in the client nav component
  /** Requires ANY of these system permissions (empty = everyone). */
  anyPermission?: Permission[]
  /** Only show if the caller holds a club exec role somewhere. */
  requiresClubExec?: boolean
  /** Only show if the caller is an assigned volunteer somewhere. */
  requiresVolunteer?: boolean
  section: NavSection
}

export type NavSection = 'main' | 'leadership' | 'management' | 'platform'

/**
 * The new multi-tenant UI is mounted under the literal `/app` segment so it can
 * coexist with the legacy single-tenant routes during cutover. Catalogue hrefs
 * are authored WITHOUT the prefix; `buildNav` prepends it.
 */
export const APP_BASE = '/app'

const P = PERMISSIONS

/**
 * The full navigation catalogue. Ordering within a section is preserved.
 */
const NAV_CATALOGUE: NavItem[] = [
  // --- Everyone (student baseline) ---
  { key: 'home', label: 'Home', href: '/dashboard', icon: 'Home', section: 'main' },
  { key: 'clubs', label: 'Clubs', href: '/clubs', icon: 'Users', section: 'main', anyPermission: [P.CLUB_VIEW] },
  { key: 'events', label: 'Events', href: '/events', icon: 'CalendarDays', section: 'main', anyPermission: [P.EVENT_VIEW] },
  { key: 'calendar', label: 'Event Calendar', href: '/calendar', icon: 'Calendar', section: 'main', anyPermission: [P.EVENT_VIEW] },
  { key: 'my-registrations', label: 'My Registrations', href: '/me/registrations', icon: 'Ticket', section: 'main', anyPermission: [P.EVENT_REGISTER] },
  { key: 'my-certificates', label: 'My Certificates', href: '/me/certificates', icon: 'Award', section: 'main', anyPermission: [P.EVENT_REGISTER] },
  { key: 'qr-pass', label: 'QR Pass', href: '/me/pass', icon: 'QrCode', section: 'main', anyPermission: [P.EVENT_REGISTER] },

  // --- Leadership (appears automatically per role) ---
  { key: 'club-admin', label: 'My Club', href: '/manage/club', icon: 'Shield', section: 'leadership', requiresClubExec: true },
  { key: 'club-members', label: 'Member Management', href: '/manage/club/members', icon: 'UserCog', section: 'leadership', requiresClubExec: true },
  { key: 'club-events', label: 'Event Management', href: '/manage/club/events', icon: 'CalendarPlus', section: 'leadership', requiresClubExec: true },
  { key: 'scanner', label: 'QR Scanner', href: '/manage/scanner', icon: 'ScanLine', section: 'leadership', requiresVolunteer: true },
  { key: 'checkin', label: 'Check-in Dashboard', href: '/manage/checkin', icon: 'CheckCircle', section: 'leadership', anyPermission: [P.EVENT_CHECKIN] },
  { key: 'volunteers', label: 'Volunteer Management', href: '/manage/volunteers', icon: 'HandHelping', section: 'leadership', anyPermission: [P.EVENT_MANAGE_VOLUNTEERS] },

  // --- Institution / faculty management ---
  { key: 'inst-overview', label: 'Institution', href: '/admin', icon: 'Building2', section: 'management', anyPermission: [P.INSTITUTION_VIEW_ANALYTICS] },
  { key: 'manage-clubs', label: 'Clubs', href: '/admin/clubs', icon: 'Users', section: 'management', anyPermission: [P.CLUB_CREATE, P.CLUB_UPDATE] },
  { key: 'manage-events', label: 'Events', href: '/admin/events', icon: 'CalendarDays', section: 'management', anyPermission: [P.EVENT_CREATE, P.EVENT_APPROVE] },
  { key: 'approvals', label: 'Pending Approvals', href: '/admin/approvals', icon: 'ClipboardCheck', section: 'management', anyPermission: [P.EVENT_APPROVE, P.USER_APPROVE] },
  { key: 'people', label: 'People', href: '/admin/users', icon: 'IdCard', section: 'management', anyPermission: [P.USER_MANAGE] },
  { key: 'certificates-admin', label: 'Certificates', href: '/admin/certificates', icon: 'Award', section: 'management', anyPermission: [P.EVENT_ISSUE_CERTIFICATE] },
  { key: 'announcements', label: 'Announcements', href: '/admin/announcements', icon: 'Megaphone', section: 'management', anyPermission: [P.ANNOUNCEMENT_PUBLISH] },
  { key: 'reports', label: 'Reports', href: '/admin/reports', icon: 'FileBarChart', section: 'management', anyPermission: [P.REPORT_VIEW, P.EVENT_VIEW_REPORTS] },
  { key: 'analytics', label: 'Analytics', href: '/admin/analytics', icon: 'BarChart3', section: 'management', anyPermission: [P.INSTITUTION_VIEW_ANALYTICS, P.ORG_VIEW_ANALYTICS] },

  // --- Organization ---
  { key: 'org-institutions', label: 'Institutions', href: '/org/institutions', icon: 'Building', section: 'management', anyPermission: [P.INSTITUTION_CREATE] },
  { key: 'org-admins', label: 'Admins', href: '/org/admins', icon: 'ShieldCheck', section: 'management', anyPermission: [P.ADMIN_ASSIGN] },
  { key: 'org-branding', label: 'Branding', href: '/org/branding', icon: 'Palette', section: 'management', anyPermission: [P.ORG_UPDATE] },

  // --- Platform (super admin) ---
  { key: 'platform-orgs', label: 'Organizations', href: '/platform/organizations', icon: 'Globe', section: 'platform', anyPermission: [P.ORG_CREATE] },
  { key: 'platform-subs', label: 'Subscriptions', href: '/platform/subscriptions', icon: 'CreditCard', section: 'platform', anyPermission: [P.SUBSCRIPTION_MANAGE] },
  { key: 'platform-analytics', label: 'Platform Analytics', href: '/platform/analytics', icon: 'Activity', section: 'platform', anyPermission: [P.PLATFORM_MANAGE] },
  { key: 'audit', label: 'Audit Logs', href: '/platform/audit', icon: 'ScrollText', section: 'platform', anyPermission: [P.AUDIT_VIEW] },

  // --- Always-on tail ---
  { key: 'notifications', label: 'Notifications', href: '/notifications', icon: 'Bell', section: 'main' },
  { key: 'profile', label: 'Profile', href: '/profile', icon: 'User', section: 'main' },
  { key: 'settings', label: 'Settings', href: '/settings', icon: 'Settings', section: 'main' },
]

function isVisible(item: NavItem, ctx: SessionContext): boolean {
  if (item.requiresClubExec && ctx.clubRoles.every((c) => !ctx.isClubExec(c.clubId))) {
    return false
  }
  if (item.requiresVolunteer) {
    // Volunteer modules surface when the user holds a volunteer club role OR
    // has any event scan permission. The precise per-event scan right is
    // checked server-side; here we just decide whether to show the entry.
    const isVolunteer = ctx.clubRoles.some((c) => c.role === 'volunteer')
    if (!isVolunteer && !ctx.can(P.EVENT_CHECKIN)) return false
  }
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
  platform: 'Platform',
}

const SECTION_ORDER: NavSection[] = ['main', 'leadership', 'management', 'platform']

const withBase = (i: NavItem): NavItem => ({ ...i, href: APP_BASE + i.href })

/** Build the caller's grouped, permission-filtered navigation. */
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
