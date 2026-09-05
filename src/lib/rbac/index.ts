/**
 * CampusDex — RBAC public surface.
 *
 * Import authorization primitives from '@/lib/rbac' everywhere:
 *
 *   import { requirePermission, PERMISSIONS, assertSameInstitution } from '@/lib/rbac'
 */
export * from './roles'
export * from './permissions'
export * from './context'
export * from './guard'
export * from './navigation'
export * from './scope'
