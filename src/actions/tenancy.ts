'use server'

/**
 * CampusDex — Tenant-aware server actions (Clubs & Events)
 * ---------------------------------------------------------------------------
 * Every mutation follows the same contract: guard (authn + active + capable),
 * assert tenant ownership, mutate through the RLS-scoped client stamping tenant
 * ids from the verified session, then write an audit log. RLS is the backstop.
 */

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  requireActiveSession,
  requirePermission,
  assertSameInstitution,
  PERMISSIONS,
  EVENT_STATUS,
  withGuard,
} from '@/lib/rbac'
import { logActivity } from './activity-logs'

// --- Clubs -----------------------------------------------------------------

export async function createClubAction(input: {
  institutionId: string
  institutionOrgId: string
  name: string
  slug: string
  description?: string
  category?: string
  mentorId?: string
}) {
  return withGuard(async () => {
    const ctx = await requirePermission(PERMISSIONS.CLUB_CREATE)
    assertSameInstitution(ctx, input.institutionId, input.institutionOrgId)

    const db = (await createClient()).schema('app')
    const { data, error } = await db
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

    await db.rpc('write_audit_log', {
      p_action: 'club.create',
      p_resource_type: 'club',
      p_resource_id: data.id,
      p_metadata: { name: input.name },
    })
    // Mirrored into activity_logs: write_audit_log feeds app.audit_log, which
    // the admin activity dashboard does not read.
    await logActivity({
      userId: ctx.user.id,
      action: 'club.create',
      entityType: 'club',
      entityId: data.id,
      metadata: { ...input },
      description: `Created club "${input.name}"`,
    })
    revalidatePath('/clubs')
    return { clubId: data.id as string }
  })
}

/** A student requests to join a club (RLS: student_id must be self). */
export async function requestJoinClubAction(input: { clubId: string; institutionId: string; message?: string }) {
  return withGuard(async () => {
    const ctx = await requireActiveSession()
    const db = (await createClient()).schema('app')
    const { error } = await db.from('club_join_requests').insert({
      club_id: input.clubId,
      institution_id: input.institutionId,
      student_id: ctx.user.id,
      message: input.message ?? null,
    })
    if (error) throw error
    await logActivity({
      userId: ctx.user.id,
      action: 'club.apply',
      entityType: 'club',
      entityId: input.clubId,
      metadata: { institutionId: input.institutionId, message: input.message ?? null },
      description: 'Requested to join a club',
    })
    revalidatePath('/clubs')
    return { ok: true }
  })
}

/** A club manager approves a join request → creates a member row. */
export async function approveJoinRequestAction(input: {
  requestId: string
  clubId: string
  institutionId: string
  studentId: string
}) {
  return withGuard(async () => {
    // Capability is contextual (club exec / mentor / admin) → RLS enforces it;
    // we still require an active session and let the DB reject non-managers.
    const ctx = await requireActiveSession()
    const db = (await createClient()).schema('app')

    const { error: mErr } = await db.from('club_members').insert({
      club_id: input.clubId,
      institution_id: input.institutionId,
      student_id: input.studentId,
      role: 'member',
    })
    if (mErr) throw mErr

    const { error: rErr } = await db
      .from('club_join_requests')
      .update({ status: 'approved', reviewed_at: new Date().toISOString() })
      .eq('id', input.requestId)
    if (rErr) throw rErr

    await db.rpc('write_audit_log', {
      p_action: 'club.join_request.approve',
      p_resource_type: 'club_member',
      p_resource_id: input.clubId,
      p_metadata: { student_id: input.studentId },
    })
    await logActivity({
      userId: ctx.user.id,
      action: 'club.approve',
      entityType: 'club',
      entityId: input.clubId,
      metadata: { requestId: input.requestId, targetUserId: input.studentId },
      before: { status: 'pending' },
      after: { status: 'approved' },
      description: 'Approved a club join request',
    })
    revalidatePath('/clubs')
    return { ok: true }
  })
}

// --- Events ----------------------------------------------------------------

export async function registerForEventAction(input: { eventId: string; institutionId: string }) {
  return withGuard(async () => {
    const ctx = await requirePermission(PERMISSIONS.EVENT_REGISTER)
    const db = (await createClient()).schema('app')
    const { data, error } = await db
      .from('event_registrations')
      .insert({
        event_id: input.eventId,
        institution_id: input.institutionId,
        student_id: ctx.user.id,
      })
      .select('id, qr_token')
      .single()
    if (error) throw error
    await logActivity({
      userId: ctx.user.id,
      action: 'event.register',
      entityType: 'event',
      entityId: input.eventId,
      metadata: { registrationId: data.id, institutionId: input.institutionId },
      description: 'Registered for an event',
    })
    revalidatePath('/events')
    return { registrationId: data.id as string, qrToken: data.qr_token as string }
  })
}

/** Move an event draft into the approval queue. */
export async function submitEventAction(input: { eventId: string }) {
  return withGuard(async () => {
    const ctx = await requirePermission(PERMISSIONS.EVENT_SUBMIT)
    const db = (await createClient()).schema('app')
    const { error } = await db
      .from('events')
      .update({ status: EVENT_STATUS.PENDING_APPROVAL })
      .eq('id', input.eventId)
    if (error) throw error
    await logActivity({
      userId: ctx.user.id,
      action: 'event.submit',
      entityType: 'event',
      entityId: input.eventId,
      after: { status: EVENT_STATUS.PENDING_APPROVAL },
      description: 'Submitted an event for approval',
    })
    revalidatePath('/admin/approvals')
    return { ok: true }
  })
}

/**
 * Approve or reject an event. Capability check here; the DB trigger
 * `guard_event_approval` independently enforces that only an institution admin
 * or the club mentor may perform the transition, and stamps approver + time.
 */
export async function decideEventAction(input: {
  eventId: string
  decision: 'approved' | 'rejected'
  reason?: string
}) {
  return withGuard(async () => {
    const ctx = await requirePermission(PERMISSIONS.EVENT_APPROVE)
    const db = (await createClient()).schema('app')
    const { error } = await db
      .from('events')
      .update({
        status: input.decision,
        rejection_reason: input.decision === 'rejected' ? (input.reason ?? null) : null,
      })
      .eq('id', input.eventId)
    if (error) throw error

    await db.rpc('write_audit_log', {
      p_action: `event.${input.decision}`,
      p_resource_type: 'event',
      p_resource_id: input.eventId,
      p_metadata: { reason: input.reason ?? null },
    })
    await logActivity({
      userId: ctx.user.id,
      action: `event.${input.decision}`,
      entityType: 'event',
      entityId: input.eventId,
      metadata: { reason: input.reason ?? null },
      after: { status: input.decision },
      description: input.decision === 'approved'
        ? 'Approved an event'
        : `Rejected an event${input.reason ? ` — ${input.reason}` : ''}`,
    })
    revalidatePath('/admin/approvals')
    return { ok: true }
  })
}

/**
 * QR check-in: resolve a registration by its opaque token and mark attendance.
 * RLS on event_registrations (reg_update → can_scan_event) guarantees only a
 * manager or an assigned scanner for THAT event can flip checked_in.
 */
export async function checkInByTokenAction(input: { qrToken: string }) {
  return withGuard(async () => {
    const ctx = await requireActiveSession()
    const db = (await createClient()).schema('app')

    const { data: reg, error: findErr } = await db
      .from('event_registrations')
      .select('id, event_id, student_id, checked_in')
      .eq('qr_token', input.qrToken)
      .maybeSingle()
    if (findErr) throw findErr
    if (!reg) throw new Error('Invalid or unknown QR pass')
    if (reg.checked_in) return { alreadyCheckedIn: true, registrationId: reg.id as string }

    const { error: upErr } = await db
      .from('event_registrations')
      .update({ checked_in: true, checked_in_by: ctx.user.id })
      .eq('id', reg.id)
    if (upErr) throw upErr // RLS rejects non-scanners here

    await db.rpc('write_audit_log', {
      p_action: 'event.checkin',
      p_resource_type: 'event_registration',
      p_resource_id: reg.id,
      p_metadata: { event_id: reg.event_id },
    })
    await logActivity({
      userId: ctx.user.id,
      action: 'event.attendance',
      entityType: 'event',
      entityId: reg.event_id,
      metadata: { registrationId: reg.id, targetUserId: reg.student_id, via: 'qr_token' },
      before: { checked_in: false },
      after: { checked_in: true },
      description: 'Checked in an attendee by QR pass',
    })
    return { alreadyCheckedIn: false, registrationId: reg.id as string }
  })
}
