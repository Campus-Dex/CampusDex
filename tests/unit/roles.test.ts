import { describe, it, expect } from 'vitest'
import {
  PROFILE_ROLES,
  ADMIN_ROLES,
  isSuperAdmin,
  isAdmin,
  isStaff,
  canCreateContent,
  canManageAdmins,
  getRoleLabel,
  getRoleBadge,
  canCreateEvents,
  canCreateBanners,
} from '@/lib/roles'

describe('role predicates', () => {
  it('isAdmin accepts admin AND superadmin (superset rule)', () => {
    expect(isAdmin(PROFILE_ROLES.ADMIN)).toBe(true)
    expect(isAdmin(PROFILE_ROLES.SUPERADMIN)).toBe(true)
    expect(isAdmin(PROFILE_ROLES.STUDENT)).toBe(false)
    expect(isAdmin(PROFILE_ROLES.FACULTY)).toBe(false)
  })

  it('predicates are null-safe', () => {
    expect(isAdmin(null)).toBe(false)
    expect(isAdmin(undefined)).toBe(false)
    expect(isSuperAdmin(null)).toBe(false)
    expect(isStaff(undefined)).toBe(false)
    expect(canCreateContent(null)).toBe(false)
  })

  it('isSuperAdmin only matches superadmin', () => {
    expect(isSuperAdmin(PROFILE_ROLES.SUPERADMIN)).toBe(true)
    expect(isSuperAdmin(PROFILE_ROLES.ADMIN)).toBe(false)
  })

  it('isStaff covers administrators and faculty', () => {
    expect(isStaff(PROFILE_ROLES.ADMIN)).toBe(true)
    expect(isStaff(PROFILE_ROLES.SUPERADMIN)).toBe(true)
    expect(isStaff(PROFILE_ROLES.FACULTY)).toBe(true)
    expect(isStaff(PROFILE_ROLES.STUDENT)).toBe(false)
    expect(isStaff(PROFILE_ROLES.CLUB_LEADER)).toBe(false)
  })

  it('canCreateContent covers staff and club leaders', () => {
    expect(canCreateContent(PROFILE_ROLES.CLUB_LEADER)).toBe(true)
    expect(canCreateContent(PROFILE_ROLES.FACULTY)).toBe(true)
    expect(canCreateContent(PROFILE_ROLES.ADMIN)).toBe(true)
    expect(canCreateContent(PROFILE_ROLES.STUDENT)).toBe(false)
    expect(canCreateContent('alumni')).toBe(false)
  })

  it('only superadmin can manage admins', () => {
    expect(canManageAdmins(PROFILE_ROLES.SUPERADMIN)).toBe(true)
    expect(canManageAdmins(PROFILE_ROLES.ADMIN)).toBe(false)
  })

  it('ADMIN_ROLES contains exactly admin and superadmin', () => {
    expect([...ADMIN_ROLES].sort()).toEqual(['admin', 'superadmin'])
  })

  it('rejects arbitrary/unknown role strings', () => {
    expect(isAdmin('Administrator')).toBe(false)
    expect(isAdmin('ADMIN')).toBe(false)
    expect(isAdmin('admin ')).toBe(false)
  })
})

describe('display metadata', () => {
  it('labels every known role, defaulting to Student', () => {
    expect(getRoleLabel(PROFILE_ROLES.SUPERADMIN)).toBe('Super Admin')
    expect(getRoleLabel(PROFILE_ROLES.ADMIN)).toBe('Administrator')
    expect(getRoleLabel(PROFILE_ROLES.FACULTY)).toBe('Faculty')
    expect(getRoleLabel(PROFILE_ROLES.CLUB_LEADER)).toBe('Club Leader')
    expect(getRoleLabel('anything-else')).toBe('Student')
    expect(getRoleLabel(null)).toBe('Student')
  })

  it('gives superadmin a distinct badge from admin', () => {
    const superBadge = getRoleBadge(PROFILE_ROLES.SUPERADMIN)
    const adminBadge = getRoleBadge(PROFILE_ROLES.ADMIN)
    expect(superBadge.icon).toBe('Crown')
    expect(adminBadge.icon).toBe('Shield')
    expect(superBadge.className).not.toBe(adminBadge.className)
  })
})

describe('faculty grants', () => {
  const faculty = { role: PROFILE_ROLES.FACULTY }

  it('faculty needs the grant ticked; admins and club leaders never do', () => {
    expect(canCreateEvents(faculty)).toBe(false)
    expect(canCreateEvents({ ...faculty, can_create_events: true })).toBe(true)
    expect(canCreateEvents({ role: PROFILE_ROLES.ADMIN })).toBe(true)
    expect(canCreateEvents({ role: PROFILE_ROLES.SUPERADMIN })).toBe(true)
    expect(canCreateEvents({ role: PROFILE_ROLES.CLUB_LEADER })).toBe(true)
    expect(canCreateEvents({ role: PROFILE_ROLES.STUDENT, can_create_events: true })).toBe(false)
    expect(canCreateEvents(null)).toBe(false)
  })

  it('unticking revokes the grant', () => {
    expect(canCreateEvents({ ...faculty, can_create_events: false })).toBe(false)
    expect(canCreateBanners({ ...faculty, can_create_banners: false })).toBe(false)
  })

  it('the two grants are independent, and club leaders get no banner grant', () => {
    expect(canCreateBanners({ ...faculty, can_create_events: true })).toBe(false)
    expect(canCreateBanners({ ...faculty, can_create_banners: true })).toBe(true)
    expect(canCreateBanners({ role: PROFILE_ROLES.CLUB_LEADER })).toBe(false)
    expect(canCreateBanners({ role: PROFILE_ROLES.ADMIN })).toBe(true)
  })
})
