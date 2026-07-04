'use server'

/**
 * REFERENCE IMPLEMENTATION — not wired into any page.
 * ---------------------------------------------------------------------------
 * Shows the canonical shape of a tenant-safe server action in CampusDex. Copy
 * this pattern for every mutation. The three-line preamble is the whole
 * security contract at the application layer; Postgres RLS backs it up.
 *
 *   1. requirePermission(...)          → authenticated + active + capable
 *   2. assertSameInstitution(...)      → tenant ownership (anti-escalation)
 *   3. do the work with the caller's RLS-scoped client, then audit
 */

import { createClient } from '@/lib/supabase/server'
import {
  requirePermission,
  assertSameInstitution,
  PERMISSIONS,
  withGuard,
} from '@/lib/rbac'

interface CreateClubInput {
  institutionId: string
  /** The institution's org id, resolved server-side (never trust client). */
  institutionOrgId: string
  name: string
  slug: string
  description?: string
  category?: string
  mentorId?: string
}

export async function createClub(input: CreateClubInput) {
  return withGuard(async () => {
    // 1. Capability check (institution admin holds CLUB_CREATE).
    const ctx = await requirePermission(PERMISSIONS.CLUB_CREATE)

    // 2. Tenant ownership — the caller must belong to this institution's tenant.
    assertSameInstitution(ctx, input.institutionId, input.institutionOrgId)

    // 3. Mutation runs through the caller's RLS-scoped client. Even if the
    //    checks above were bypassed, `clubs_insert` RLS would still reject a
    //    cross-tenant write. The org/institution columns are stamped from the
    //    verified context, not from arbitrary client values.
    const supabase = (await createClient()).schema('app')
    const { data, error } = await supabase
      .from('clubs')
      .insert({
        organization_id: ctx.user.organizationId,
        institution_id: input.institutionId,
        name: input.name,
        slug: input.slug,
        description: input.description ?? null,
        category: input.category ?? null,
        mentor_id: input.mentorId ?? null,
        created_by: ctx.user.id,
      })
      .select('id')
      .single()

    if (error) throw error

    // 4. Immutable audit trail.
    await supabase.rpc('write_audit_log', {
      p_action: 'club.create',
      p_resource_type: 'club',
      p_resource_id: data.id,
      p_metadata: { name: input.name },
    })

    return { clubId: data.id as string }
  })
}
