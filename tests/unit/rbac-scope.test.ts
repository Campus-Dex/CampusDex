import { describe, it, expect } from 'vitest'
import {
  ancestorsOf, effectivePermissions, grantsPermission, isWithinScope,
  type ParentMap, type ScopedMembership,
} from '@/lib/rbac/scope'

// The tree migration 195 seeds: one institution, departments beneath it, and
// sections beneath those.
//
//   gateway
//   ├── dcs ── dcs_a
//   │       └── dcs_b
//   └── dms ── dms_a
const parentOf: ParentMap = new Map<string, string | null>([
  ['gateway', null],
  ['dcs', 'gateway'],
  ['dms', 'gateway'],
  ['dcs_a', 'dcs'],
  ['dcs_b', 'dcs'],
  ['dms_a', 'dms'],
])

const perms = (m: Record<string, string[]>) =>
  new Map(Object.entries(m).map(([role, list]) => [role, new Set(list)]))

const MATRIX = perms({
  department_head: ['student.view_scoped', 'event.approve'],
  class_coordinator: ['student.view_scoped'],
  hostel_warden: ['hostel.manage'],
  super_admin: ['student.view_scoped', 'hostel.manage', 'platform.manage'],
  student: ['event.view'],
})

describe('ancestorsOf', () => {
  it('includes the unit itself, so a coordinator reaches their own section', () => {
    expect(ancestorsOf('dcs_a', parentOf)).toEqual(['dcs_a', 'dcs', 'gateway'])
  })

  it('stops at the root', () => {
    expect(ancestorsOf('gateway', parentOf)).toEqual(['gateway'])
  })

  it('does not hang on a cycle', () => {
    // A bad re-parent must fail the request, not spin forever.
    const cyclic: ParentMap = new Map([['a', 'b'], ['b', 'a']])
    expect(ancestorsOf('a', cyclic)).toEqual(['a', 'b'])
  })
})

describe('isWithinScope', () => {
  it('an unscoped membership covers everything', () => {
    expect(isWithinScope('dms_a', null, parentOf)).toBe(true)
  })

  it('a department contains its own sections', () => {
    expect(isWithinScope('dcs_a', 'dcs', parentOf)).toBe(true)
    expect(isWithinScope('dcs_b', 'dcs', parentOf)).toBe(true)
  })

  it('a department does NOT contain a sibling department’s section', () => {
    expect(isWithinScope('dms_a', 'dcs', parentOf)).toBe(false)
  })

  it('a section does not contain its own parent', () => {
    expect(isWithinScope('dcs', 'dcs_a', parentOf)).toBe(false)
  })
})

describe('grantsPermission', () => {
  const hod: ScopedMembership[] = [{ role: 'department_head', orgUnitId: 'dcs' }]

  it('a DCS HOD reaches a DCS section', () => {
    expect(grantsPermission(hod, MATRIX, 'student.view_scoped', 'dcs_a', parentOf)).toBe(true)
  })

  // The whole point of the scope column: the old model had no way to say this.
  it('a DCS HOD does NOT reach a DMS section', () => {
    expect(grantsPermission(hod, MATRIX, 'student.view_scoped', 'dms_a', parentOf)).toBe(false)
  })

  it('holding the role is not holding every permission', () => {
    expect(grantsPermission(hod, MATRIX, 'hostel.manage', 'dcs_a', parentOf)).toBe(false)
  })

  it('an unscoped membership reaches every unit', () => {
    const admin: ScopedMembership[] = [{ role: 'super_admin', orgUnitId: null }]
    expect(grantsPermission(admin, MATRIX, 'student.view_scoped', 'dms_a', parentOf)).toBe(true)
  })

  it('a null target asks "anywhere at all", which a scoped role satisfies', () => {
    // Mirrors the `p_target is null` branch of public.has_permission — which is
    // why a guard that cares about one unit has to pass one.
    expect(grantsPermission(hod, MATRIX, 'student.view_scoped', null, parentOf)).toBe(true)
  })

  it('combines several memberships, each with its own reach', () => {
    // Faculty in DCS, and coordinator of one DMS section.
    const both: ScopedMembership[] = [
      { role: 'department_head', orgUnitId: 'dcs' },
      { role: 'class_coordinator', orgUnitId: 'dms_a' },
    ]
    expect(grantsPermission(both, MATRIX, 'student.view_scoped', 'dcs_b', parentOf)).toBe(true)
    expect(grantsPermission(both, MATRIX, 'student.view_scoped', 'dms_a', parentOf)).toBe(true)
    // ...but the coordinator role does not carry approval up to the department.
    expect(grantsPermission(both, MATRIX, 'event.approve', 'dms_a', parentOf)).toBe(false)
  })

  it('an unknown role grants nothing', () => {
    const ghost: ScopedMembership[] = [{ role: 'not_a_role', orgUnitId: null }]
    expect(grantsPermission(ghost, MATRIX, 'student.view_scoped', null, parentOf)).toBe(false)
  })
})

describe('effectivePermissions', () => {
  it('unions across memberships without duplicating', () => {
    const both: ScopedMembership[] = [
      { role: 'department_head', orgUnitId: 'dcs' },
      { role: 'hostel_warden', orgUnitId: null },
    ]
    expect([...effectivePermissions(both, MATRIX)].sort())
      .toEqual(['event.approve', 'hostel.manage', 'student.view_scoped'])
  })

  it('is empty for someone with no memberships', () => {
    expect(effectivePermissions([], MATRIX).size).toBe(0)
  })
})
