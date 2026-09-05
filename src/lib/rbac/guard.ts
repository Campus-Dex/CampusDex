/**
 * CampusDex — RBAC Guards (server-only)
 * ---------------------------------------------------------------------------
 * Composable, throwing authorization primitives for server actions & route
 * handlers. Each guard validates one dimension of the request and RETURNS the
 * hydrated session so callers chain naturally:
 *
 *   const ctx = await requirePermission(PERMISSIONS.CLUB_CREATE)
 *   await requireSameInstitution(ctx, institutionId)
 *
 * Guards throw `AuthorizationError` (mapped to 401/403 at the edge). They are
 * the SECOND line of defence — Postgres RLS is the first and final one. We
 * enforce in both places on purpose: RLS makes leaks impossible; guards give
 * fast, friendly failures and clear audit trails before a query runs.
 *
 * Golden rules encoded here:
 *   - Authentication before anything.
 *   - Active status required for all mutations.
 *   - Tenant ownership (org + institution) checked explicitly, never trusted
 *     from client input.
 *   - Super admin bypasses tenant checks (platform authority) but is still
 *     subject to permission checks.
 */

import 'server-only'
import {
  getSessionContext,
  type SessionContext,
} from './context'
import type { Permission } from './permissions'
import { SYSTEM_ROLES, type SystemRole } from './roles'

export class AuthorizationError extends Error {
  constructor(
    message: string,
    /** 401 = not authenticated, 403 = authenticated but forbidden. */
    public readonly status: 401 | 403 = 403,
    public readonly code: string = 'forbidden',
  ) {
    super(message)
    this.name = 'AuthorizationError'
  }
}

/** Require an authenticated user. Does NOT require active status. */
export async function requireSession(): Promise<SessionContext> {
  const ctx = await getSessionContext()
  if (!ctx) throw new AuthorizationError('Not authenticated', 401, 'unauthenticated')
  return ctx
}

/** Require an authenticated AND active user (needed for any mutation). */
export async function requireActiveSession(): Promise<SessionContext> {
  const ctx = await requireSession()
  if (!ctx.isActive) {
    throw new AuthorizationError('Account is not active', 403, 'account_inactive')
  }
  return ctx
}

/** Require a specific system permission. */
export async function requirePermission(permission: Permission): Promise<SessionContext> {
  const ctx = await requireActiveSession()
  if (!ctx.can(permission)) {
    throw new AuthorizationError(`Missing permission: ${permission}`, 403, 'missing_permission')
  }
  return ctx
}

/**
 * Require a permission OVER A SPECIFIC ORG UNIT.
 *
 * `requirePermission` asks "may they do this at all", which is the wrong
 * question for anything scoped: an HOD of DCS holds `student.view_scoped`, but
 * not over a DMS section. Reach for this whenever the row being touched belongs
 * to a department, program or section.
 */
export async function requirePermissionAt(
  permission: Permission,
  orgUnitId: string | null,
): Promise<SessionContext> {
  const ctx = await requireActiveSession()
  if (!ctx.canAt(permission, orgUnitId)) {
    throw new AuthorizationError(
      `Missing permission ${permission} for this org unit`,
      403,
      'out_of_scope',
    )
  }
  return ctx
}

/** Require ALL of the given permissions. */
export async function requireAllPermissions(
  ...permissions: Permission[]
): Promise<SessionContext> {
  const ctx = await requireActiveSession()
  const missing = permissions.filter((p) => !ctx.can(p))
  if (missing.length) {
    throw new AuthorizationError(`Missing permissions: ${missing.join(', ')}`, 403, 'missing_permission')
  }
  return ctx
}

/** Require ANY of the given permissions. */
export async function requireAnyPermission(
  ...permissions: Permission[]
): Promise<SessionContext> {
  const ctx = await requireActiveSession()
  if (!permissions.some((p) => ctx.can(p))) {
    throw new AuthorizationError(`Missing any of: ${permissions.join(', ')}`, 403, 'missing_permission')
  }
  return ctx
}

/** Require one of the given system roles. */
export async function requireRole(...roles: SystemRole[]): Promise<SessionContext> {
  const ctx = await requireActiveSession()
  if (!roles.includes(ctx.user.role)) {
    throw new AuthorizationError(`Requires role: ${roles.join(' | ')}`, 403, 'wrong_role')
  }
  return ctx
}

// ---------------------------------------------------------------------------
// Tenant ownership assertions — the anti-horizontal-escalation layer.
// ---------------------------------------------------------------------------

/**
 * Assert the caller may act within `organizationId`.
 * Super admin passes; an org admin must match; institution-scoped users must
 * belong to that org.
 */
export function assertSameOrganization(ctx: SessionContext, organizationId: string): void {
  if (ctx.isSuperAdmin) return
  if (ctx.user.organizationId !== organizationId) {
    throw new AuthorizationError('Cross-organization access denied', 403, 'org_mismatch')
  }
}

/**
 * Assert the caller may act within `institutionId`.
 * Super admin passes; org admins pass IF the institution is in their org —
 * that cross-check requires the institution's org, so pass it when known.
 */
export function assertSameInstitution(
  ctx: SessionContext,
  institutionId: string,
  institutionOrgId?: string,
): void {
  if (ctx.isSuperAdmin) return
  if (ctx.user.role === SYSTEM_ROLES.ORGANIZATION_ADMIN) {
    if (institutionOrgId && institutionOrgId === ctx.user.organizationId) return
    throw new AuthorizationError('Institution not in your organization', 403, 'institution_mismatch')
  }
  if (ctx.user.institutionId !== institutionId) {
    throw new AuthorizationError('Cross-institution access denied', 403, 'institution_mismatch')
  }
}

/** Convenience: require a permission AND institution ownership in one call. */
export async function requirePermissionInInstitution(
  permission: Permission,
  institutionId: string,
  institutionOrgId?: string,
): Promise<SessionContext> {
  const ctx = await requirePermission(permission)
  assertSameInstitution(ctx, institutionId, institutionOrgId)
  return ctx
}

/**
 * Wrap a server action so any AuthorizationError becomes a typed result
 * instead of an unhandled throw — handy for form actions.
 */
export async function withGuard<T>(
  fn: () => Promise<T>,
): Promise<{ ok: true; data: T } | { ok: false; error: string; status: number; code: string }> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    if (e instanceof AuthorizationError) {
      return { ok: false, error: e.message, status: e.status, code: e.code }
    }
    throw e
  }
}
