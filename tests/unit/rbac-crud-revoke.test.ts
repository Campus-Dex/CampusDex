import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { CRUD_ACTIONS, MODULES, mod } from '@/lib/rbac/permissions'

const MIGRATION = readFileSync(
  join(process.cwd(), 'supabase/migrations/197_crud_grid_and_soft_revoke.sql'),
  'utf8',
)

/**
 * The migration with `--` comments removed.
 *
 * The "must not contain" assertions below check what the SQL *does*. A comment
 * explaining that there is no scheduled sweep should not read as a scheduled
 * sweep — which is exactly what it did before this existed.
 */
const SQL_ONLY = MIGRATION
  .split('\n')
  .map(line => line.replace(/\r$/, '').replace(/--.*$/, ''))
  .join('\n')

describe('CRUD permission builder', () => {
  it('builds the module.action string', () => {
    expect(mod('hostel', 'update')).toBe('hostel.update')
    expect(mod('library', 'read')).toBe('library.read')
  })

  it('covers every module the migration seeds for super_admin', () => {
    // The SQL lists modules literally; MODULES lists them in TypeScript. A
    // module in one and not the other is a permission nobody can be granted, or
    // a constant that checks against nothing.
    const listed = MIGRATION.slice(
      MIGRATION.indexOf("select 'super_admin', m.module"),
      MIGRATION.indexOf(') as m(module)'),
    )
    for (const m of MODULES) {
      expect(listed.includes(`('${m}')`), `${m} missing from migration 197`).toBe(true)
    }
  })

  it('has no duplicate modules', () => {
    expect(new Set(MODULES).size).toBe(MODULES.length)
  })

  it('is the four CRUD actions, no more', () => {
    expect([...CRUD_ACTIONS]).toEqual(['read', 'create', 'update', 'delete'])
  })
})

describe('migration 197 — soft revoke', () => {
  it('uniqueness covers live grants only', () => {
    // Without `where ... revoked_at is null`, re-granting a role someone once
    // held collides with the retired row: you could end a Hostel Warden and
    // then never appoint them again.
    for (const idx of ['memberships_scoped_idx', 'memberships_global_idx', 'memberships_one_primary_idx']) {
      const at = MIGRATION.indexOf(`create unique index ${idx}`)
      expect(at, `${idx} not created`).toBeGreaterThan(-1)
      const stmt = MIGRATION.slice(at, MIGRATION.indexOf(';', at))
      expect(stmt, `${idx} is not restricted to live rows`).toContain('revoked_at is null')
    }
  })

  it('has_permission ignores a revoked grant', () => {
    const fn = MIGRATION.slice(
      MIGRATION.indexOf('create or replace function public.has_permission'),
      MIGRATION.indexOf('-- A role change now retires'),
    )
    expect(fn).toContain('m.revoked_at is null')
    // expires_at was already honoured and must stay honoured.
    expect(fn).toContain('m.expires_at is null or m.expires_at > now()')
  })

  it('a role change retires the old membership instead of deleting it', () => {
    const fn = MIGRATION.slice(
      MIGRATION.indexOf('create or replace function public.set_primary_role'),
    )
    expect(fn).toContain('update public.memberships')
    expect(fn).toContain('set revoked_at = now()')
    // The 196 version deleted it, which lost the fact the role was ever held.
    expect(fn).not.toContain('delete from public.memberships')
  })

  it('never revokes anything on its own', () => {
    // The user explicitly ruled out automatic removal. No scheduled sweep, no
    // trigger, no "expire everyone whose term ended" statement — ending access
    // is an administrator's deliberate act. If this test fails, someone added
    // exactly the behaviour that was refused.
    expect(SQL_ONLY).not.toMatch(/create\s+(or replace\s+)?trigger/i)
    expect(SQL_ONLY).not.toMatch(/cron|pg_cron|schedule/i)
    expect(SQL_ONLY).not.toMatch(/update public\.memberships\s+set revoked_at = now\(\)\s+where\s+expires_at/i)
  })

  it('sets no expiry on anybody', () => {
    // expires_at stays opt-in and unused; the column is honoured, not applied.
    expect(SQL_ONLY).not.toMatch(/set\s+expires_at\s*=/i)
  })
})

describe('migration 197 — the CRUD grid', () => {
  it('grants read for any module a role already touches', () => {
    expect(MIGRATION).toContain("split_part(rp.permission, '.', 1) || '.read'")
  })

  it('grants write only where the role holds that module’s manage verb', () => {
    const at = MIGRATION.indexOf("cross join (values ('create'), ('update'), ('delete'))")
    expect(at).toBeGreaterThan(-1)
    const stmt = MIGRATION.slice(at, MIGRATION.indexOf(';', at))
    expect(stmt).toContain("rp.permission like '%.manage'")
  })

  it('keeps the existing named verbs rather than replacing them', () => {
    // library.circulate is not "create a loan row" and event.approve is not an
    // update. Losing them would flatten real distinctions into CRUD.
    expect(SQL_ONLY).not.toMatch(/delete from public\.role_permissions/i)
  })
})
