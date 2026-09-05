/**
 * CampusDex — Scope resolution (pure)
 * ---------------------------------------------------------------------------
 * The TypeScript half of `public.has_permission()`. Same rule, evaluated in the
 * session context so a guard can answer without a round trip:
 *
 *   a membership grants a permission at a target unit when the membership is
 *   unscoped, or when the target lies inside the membership's subtree.
 *
 * Kept free of `server-only` and of any database import on purpose — this is
 * the part worth testing, and it tests without a Postgres.
 */

/** One row of `public.memberships`. `orgUnitId` null means unscoped. */
export interface ScopedMembership {
  role: string
  orgUnitId: string | null
}

/** `org_unit_id -> parent_id`, the whole tree flattened. */
export type ParentMap = ReadonlyMap<string, string | null>

/**
 * Walks from `unitId` up to its root. Includes `unitId` itself, so "is X inside
 * X" is true — a coordinator scoped to a section can act on that section.
 *
 * Defends against a cycle: a re-parent that made the tree circular would
 * otherwise hang the request rather than fail it.
 */
export function ancestorsOf(unitId: string, parentOf: ParentMap): string[] {
  const chain: string[] = []
  const seen = new Set<string>()
  let current: string | null | undefined = unitId

  while (current && !seen.has(current)) {
    seen.add(current)
    chain.push(current)
    current = parentOf.get(current) ?? null
  }
  return chain
}

/**
 * Is `target` within `scope`?
 *
 * A null `scope` is unscoped authority and covers everything. A null `target`
 * asks "anywhere at all?", which any membership satisfies — mirrors the
 * `p_target is null` branch of has_permission(), and is why a guard that cares
 * about a specific unit must pass one.
 */
export function isWithinScope(
  target: string | null,
  scope: string | null,
  parentOf: ParentMap,
): boolean {
  if (scope === null) return true
  if (target === null) return true
  return ancestorsOf(target, parentOf).includes(scope)
}

/**
 * The effective check: do any of these memberships grant `permission` at
 * `target`?
 *
 * `rolePermissions` is the role -> permissions map loaded from
 * `public.role_permissions` — the mapping is data, so a new persona changes
 * rows and never this function.
 */
export function grantsPermission(
  memberships: readonly ScopedMembership[],
  rolePermissions: ReadonlyMap<string, ReadonlySet<string>>,
  permission: string,
  target: string | null,
  parentOf: ParentMap,
): boolean {
  return memberships.some(m =>
    rolePermissions.get(m.role)?.has(permission) === true &&
    isWithinScope(target, m.orgUnitId, parentOf),
  )
}

/** Every permission these memberships confer, ignoring scope. */
export function effectivePermissions(
  memberships: readonly ScopedMembership[],
  rolePermissions: ReadonlyMap<string, ReadonlySet<string>>,
): Set<string> {
  const all = new Set<string>()
  for (const m of memberships) {
    for (const p of rolePermissions.get(m.role) ?? []) all.add(p)
  }
  return all
}
