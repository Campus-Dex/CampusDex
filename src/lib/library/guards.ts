import 'server-only'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { PERMISSIONS } from '@/lib/rbac/permissions'

/**
 * The library desk gate — one definition, ~30 call sites.
 *
 * Was five identical private copies of `isLibrarian(await getSessionRole())`,
 * one per action file. That is a hardcoded role string in five places, and the
 * reason a Librarian could not be granted per-branch or per-institution.
 *
 * Now asks the permission model instead: whoever holds `library.manage` runs
 * the desk. Which roles those are is a row in `public.role_permissions`
 * (librarian, institution_admin, super_admin today) rather than a literal in
 * this file, so changing it is an INSERT and not a deploy.
 *
 * Deliberately unscoped. Every library table is institution-wide today — there
 * is no per-branch catalogue — so asking "may they run A desk" is the honest
 * question. When branches exist, this takes an org unit and calls
 * `has_permission(permission, unit)` with it.
 *
 * Returns the user so callers keep using it as an identity, not just a
 * yes/no — that is what the existing `const user = await verifyLibrarian()`
 * lines expect, and what the audit log records.
 */
export async function verifyLibrarian() {
  const user = await getSessionUser()
  if (!user) return null

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('has_permission' as never, {
    p_permission: PERMISSIONS.LIBRARY_MANAGE,
  } as never)

  // Fail closed. A permission check that errored is not a permission granted.
  if (error) return null
  return data === true ? user : null
}
