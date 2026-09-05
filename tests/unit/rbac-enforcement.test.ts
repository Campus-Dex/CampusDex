import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LEGACY_TO_SCOPED_ROLE, PROFILE_ROLES } from '@/lib/roles'
import { SCOPED_ROLES } from '@/lib/rbac/roles'

// The legacy role a profile carries and the scoped role its primary membership
// carries are written by TWO places: LEGACY_TO_SCOPED_ROLE here, and the CASE
// inside public.set_primary_role(). If they ever disagree, every role change
// silently corrupts the membership table — which is the exact failure this
// whole migration exists to prevent, so it is worth a test that reads the SQL.
const MIGRATION = readFileSync(
  join(process.cwd(), 'supabase/migrations/196_rbac_enforcement.sql'),
  'utf8',
)

describe('legacy -> scoped role mapping', () => {
  it('covers every role a profile can actually hold', () => {
    for (const role of Object.values(PROFILE_ROLES)) {
      expect(LEGACY_TO_SCOPED_ROLE[role], `no mapping for ${role}`).toBeTruthy()
    }
  })

  it('only ever maps to a role that exists in the catalog', () => {
    const known = new Set<string>(Object.values(SCOPED_ROLES))
    for (const [legacy, scoped] of Object.entries(LEGACY_TO_SCOPED_ROLE)) {
      expect(known.has(scoped), `${legacy} -> ${scoped} is not a real role`).toBe(true)
    }
  })

  it('sends both unprivileged legacy roles to student', () => {
    // 'user' predates 'student' and still exists on real rows.
    expect(LEGACY_TO_SCOPED_ROLE.user).toBe(SCOPED_ROLES.STUDENT)
    expect(LEGACY_TO_SCOPED_ROLE.student).toBe(SCOPED_ROLES.STUDENT)
  })

  it('does not quietly promote anyone', () => {
    // A mapping bug here is a privilege escalation, not a cosmetic slip.
    expect(LEGACY_TO_SCOPED_ROLE.student).not.toBe(SCOPED_ROLES.SUPER_ADMIN)
    expect(LEGACY_TO_SCOPED_ROLE.faculty).toBe(SCOPED_ROLES.FACULTY)
    expect(LEGACY_TO_SCOPED_ROLE.librarian).toBe(SCOPED_ROLES.LIBRARIAN)
    expect(LEGACY_TO_SCOPED_ROLE.admin).toBe(SCOPED_ROLES.INSTITUTION_ADMIN)
    expect(LEGACY_TO_SCOPED_ROLE.superadmin).toBe(SCOPED_ROLES.SUPER_ADMIN)
  })

  it('matches the CASE inside set_primary_role(), pair for pair', () => {
    const sql = MIGRATION.slice(
      MIGRATION.indexOf('v_scoped := case p_legacy_role'),
      MIGRATION.indexOf('-- Keep the scope they already had'),
    )
    expect(sql.length).toBeGreaterThan(0)

    for (const [legacy, scoped] of Object.entries(LEGACY_TO_SCOPED_ROLE)) {
      if (scoped === SCOPED_ROLES.STUDENT) continue // the SQL `else` branch
      expect(
        sql.includes(`when '${legacy}'`) && sql.includes(`then '${scoped}'`),
        `set_primary_role is missing ${legacy} -> ${scoped}`,
      ).toBe(true)
    }
  })
})

describe('migration 196 safety properties', () => {
  it('adds the institution_admin library rows BEFORE swapping is_library_staff', () => {
    // Order matters: the swap moves 8 RLS policies onto library.manage, and
    // institution_admin was seeded without any library permission. Reversed,
    // this migration locks the admin out of the library mid-transaction.
    const rows = MIGRATION.indexOf("('institution_admin', 'library.manage')")
    const swap = MIGRATION.indexOf('create or replace function public.is_library_staff')
    expect(rows).toBeGreaterThan(-1)
    expect(swap).toBeGreaterThan(-1)
    expect(rows).toBeLessThan(swap)
  })

  it('keeps is_library_staff security definer', () => {
    // It is called from RLS policies on tables the caller cannot read directly.
    // Losing SECURITY DEFINER would make every library policy evaluate false.
    const fn = MIGRATION.slice(MIGRATION.indexOf('create or replace function public.is_library_staff'))
    expect(fn.slice(0, 400)).toContain('security definer')
  })

  it('guards set_primary_role, which is security definer', () => {
    const fn = MIGRATION.slice(
      MIGRATION.indexOf('create or replace function public.set_primary_role'),
      MIGRATION.indexOf('grant execute on function public.set_primary_role'),
    )
    expect(fn).toContain('security definer')
    // Bypassing RLS without re-checking the caller would let anyone reassign
    // anyone's role.
    expect(fn).toContain("has_role('admin')")
  })

  it('only maps a class to a section when its students share one department', () => {
    // A class spanning two departments has no single correct parent. Guessing
    // one would put students under a department they are not in.
    expect(MIGRATION).toContain('having count(distinct p.department) = 1')
  })

  it('rewrites only the primary membership on a role change', () => {
    // Deleting by role instead of by is_primary would wipe someone's HOD or
    // TPO grant as a side effect of changing their main role.
    const fn = MIGRATION.slice(
      MIGRATION.indexOf('create or replace function public.set_primary_role'),
      MIGRATION.indexOf('grant execute on function public.set_primary_role'),
    )
    expect(fn).toContain('delete from public.memberships where user_id = p_user_id and is_primary')
  })
})
