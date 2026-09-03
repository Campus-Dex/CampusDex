'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { istToday } from '@/lib/library/dates'
import { checkReservation } from '@/lib/library/preconditions'
import { ensureMemberForUser, fetchRule, findMember, memberBalance } from '@/lib/library/member-lookup'
import type { ReservationView } from '@/types/library'

import { logActivity } from '../activity-logs'

/**
 * Holds are placed at the BOOK level. Queue position is derived on every read —
 * counting the earlier live holds on the same title — and never stored, because
 * a stored position has to be renumbered on every cancellation and that
 * renumbering is where the bugs live (migration 191).
 */

// Copies that could still come back and satisfy a hold. A withdrawn or lost
// copy never will, so a title with none of these is not queueable.
const CIRCULATING = ['available', 'issued', 'reserved_hold', 'in_transit']

// ---------------------------------------------------------------------------
// Place / cancel
// ---------------------------------------------------------------------------

/**
 * Places a hold. Students do not browse the catalogue in CampusDex — they see
 * only what they have been issued — so in practice this is the librarian
 * queueing a title for someone standing at the desk. `memberCode` is honoured
 * for staff only; for anyone else the hold is always their own, whatever they
 * pass.
 */
export async function placeHold(bookId: string, memberCode?: string) {
  const user = await getSessionUser()
  if (!user) return { error: 'Unauthorized' }
  if (!bookId) return { error: 'Pick a book first.' }

  const supabase = await createClient()
  const staff = isLibrarian(await getSessionRole())

  const member = staff && memberCode?.trim()
    ? await findMember(supabase, { memberCode })
    // The card is created on first use here too, so a hold can be placed for
    // someone who has never borrowed anything.
    : await ensureMemberForUser(supabase, user.id)
  if (!member) {
    return staff && memberCode?.trim()
      ? { error: `No member with code "${memberCode.trim()}".` }
      : { error: 'No library membership found for you.' }
  }

  const rule = await fetchRule(supabase, member.member_category)
  if (!rule) return { error: `No circulation rule for ${member.member_category} members.` }

  const [{ data: liveHolds }, { data: onLoan }, { count: copies }, balancePaise] = await Promise.all([
    supabase
      .from('library_reservations')
      .select('id, book_id')
      .eq('member_id', member.id)
      .in('status', ['pending', 'ready']),
    supabase
      .from('library_loans')
      .select('id')
      .eq('member_id', member.id)
      .eq('book_id', bookId)
      .eq('status', 'active'),
    supabase
      .from('library_copies')
      .select('id', { count: 'exact', head: true })
      .eq('book_id', bookId)
      .in('status', CIRCULATING)
      .is('deleted_at', null),
    memberBalance(supabase, member.id),
  ])

  const holds = (liveHolds || []) as { id: string; book_id: string }[]

  const block = checkReservation({
    member,
    rule,
    activeReservationCount: holds.length,
    alreadyQueued: holds.some(h => h.book_id === bookId),
    alreadyOnLoan: ((onLoan || []) as unknown[]).length > 0,
    circulatingCopies: copies ?? 0,
    balancePaise,
    today: istToday(),
  })
  if (block) return { error: block.message, code: block.code }

  const { data, error } = await (supabase.from('library_reservations') as any)
    .insert({ book_id: bookId, member_id: member.id })
    .select('id')
    .single()
  // 23505 is library_reservations_one_live_idx: a double-tapped reserve button.
  // Already being in the queue is what they wanted, so say so rather than fail.
  if (error?.code === '23505') return { error: 'You are already in the queue for this book.', code: 'ALREADY_QUEUED' }
  if (error) return { error: error.message }

  const position = await queuePosition(supabase, bookId, data.id)

  await logActivity({
    userId: user.id,
    action: 'library.hold_place',
    entityType: 'library_reservation',
    entityId: data.id,
    after: { book_id: bookId, member_code: member.member_code, position },
    description: `Placed a hold for ${member.member_code}, position ${position}`,
  })

  revalidatePath('/library')
  return {
    reservationId: data.id as string,
    position,
    success: position === 1
      ? `Hold placed for ${member.member_code} — first in line.`
      : `Hold placed for ${member.member_code} — number ${position} in the queue.`,
  }
}

/**
 * Cancels a hold. A member cancels their own; the librarian cancels anyone's.
 * A 'ready' hold being cancelled frees the copy it was holding — otherwise the
 * book sits on the hold shelf until the expiry sweep notices, which is up to
 * the whole hold window of nobody being able to borrow it.
 */
export async function cancelHold(reservationId: string, reason?: string) {
  const user = await getSessionUser()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: res } = await supabase
    .from('library_reservations')
    .select('id, book_id, member_id, status, held_copy_id')
    .eq('id', reservationId)
    .maybeSingle()
  if (!res) return { error: 'Hold not found.' }

  const r = res as any
  if (!['pending', 'ready'].includes(r.status)) return { error: 'That hold is no longer active.' }

  const staff = isLibrarian(await getSessionRole())

  // Ownership is checked inside the RPC, not here: cancelling a 'ready' hold
  // must also release the copy it is sitting on, and that release is
  // service_role-only. The function does both in one transaction (193).
  const { error } = await supabase.rpc('library_cancel_reservation' as any, {
    p_reservation_id: reservationId,
    p_reason: reason?.trim() || (staff ? 'Cancelled at the desk' : 'Cancelled by the member'),
  })
  if (error?.message?.includes('FORBIDDEN')) return { error: 'Unauthorized' }
  if (error?.message?.includes('RESERVATION_NOT_ACTIVE')) return { error: 'That hold is no longer active.' }
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.hold_cancel',
    entityType: 'library_reservation',
    entityId: reservationId,
    before: { status: r.status },
    after: { reason: reason?.trim() ?? null, freed_copy: r.held_copy_id },
    description: `Cancelled a hold${r.held_copy_id ? ' and released the held copy' : ''}`,
  })

  revalidatePath('/library')
  return { success: 'Hold cancelled.' }
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** Where `reservationId` sits in its book's queue. 1-based. */
async function queuePosition(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bookId: string,
  reservationId: string,
): Promise<number> {
  const { data } = await supabase
    .from('library_reservations')
    .select('id')
    .eq('book_id', bookId)
    .in('status', ['pending', 'ready'])
    .order('reserved_at', { ascending: true })

  const idx = ((data || []) as { id: string }[]).findIndex(r => r.id === reservationId)
  return idx < 0 ? 1 : idx + 1
}

/**
 * Positions for a set of holds in ONE query rather than one per hold: the
 * member's page shows several, and the desk queue shows every live hold in the
 * library.
 */
async function positionsFor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bookIds: string[],
): Promise<Map<string, number>> {
  const positions = new Map<string, number>()
  if (bookIds.length === 0) return positions

  const { data } = await supabase
    .from('library_reservations')
    .select('id, book_id')
    .in('book_id', bookIds)
    .in('status', ['pending', 'ready'])
    .order('reserved_at', { ascending: true })

  const seen = new Map<string, number>()
  for (const row of (data || []) as { id: string; book_id: string }[]) {
    const next = (seen.get(row.book_id) ?? 0) + 1
    seen.set(row.book_id, next)
    positions.set(row.id, next)
  }
  return positions
}

const HOLD_COLUMNS =
  'id, book_id, member_id, status, reserved_at, held_copy_id, ready_at, expires_at'

/** Every live hold in the library, for the desk's queue tab. */
export async function fetchHoldQueue(): Promise<{ holds: ReservationView[]; error?: string }> {
  const user = await getSessionUser()
  if (!user) return { holds: [], error: 'Unauthorized' }
  if (!isLibrarian(await getSessionRole())) return { holds: [], error: 'Unauthorized' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('library_reservations')
    .select(`
      ${HOLD_COLUMNS},
      library_books(title, authors),
      library_member_profiles(member_code, profiles(full_name))
    `)
    // Ready first: those are the books physically sitting on the hold shelf,
    // which is what the desk is looking at when it opens this tab.
    .in('status', ['pending', 'ready'])
    .order('status', { ascending: false })
    .order('reserved_at', { ascending: true })
    .limit(200)
  if (error) return { holds: [], error: error.message }

  const rows = (data || []) as any[]
  const positions = await positionsFor(supabase, [...new Set(rows.map(r => r.book_id))])

  return {
    holds: rows.map(r => ({
      ...r,
      title: r.library_books?.title ?? 'Unknown title',
      authors: (r.library_books?.authors ?? []) as string[],
      member_code: r.library_member_profiles?.member_code ?? '—',
      member_name: r.library_member_profiles?.profiles?.full_name ?? 'Unknown',
      position: positions.get(r.id) ?? 1,
    })),
  }
}
