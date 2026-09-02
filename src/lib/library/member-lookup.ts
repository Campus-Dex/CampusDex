/**
 * CampusDex — Library member lookup and circulation context
 * ---------------------------------------------------------------------------
 * Server-only helpers shared by the circulation and fines actions. Not a
 * 'use server' module: these are plain functions, not server actions, and one
 * copy of them is what keeps the dry-run check and the real issue in agreement.
 *
 * Members are never registered by hand. A library card is created lazily the
 * first time someone borrows, from the CampusDex profile that already exists —
 * department, semester, batch and photo stay on `profiles` and are joined when
 * needed, never copied here.
 */

import type { createClient } from '@/lib/supabase/server'
import type { CirculationRule, CopyStatus, LibraryMember, MemberCategory } from '@/types/library'

import { istToday } from './dates'

type Db = Awaited<ReturnType<typeof createClient>>

const MEMBER_COLUMNS = 'id, user_id, member_code, member_category, status, suspension_reason, valid_until'

/** Which circulation rule a CampusDex role borrows under. */
export function memberCategoryFor(role?: string | null): MemberCategory {
  if (role === 'faculty') return 'faculty'
  if (role === 'admin' || role === 'superadmin' || role === 'librarian' || role === 'club_leader') return 'staff'
  return 'student'
}

/** An existing card, by any of the three things the desk might have. */
export async function findMember(
  db: Db,
  opts: { memberId?: string; memberCode?: string; userId?: string },
): Promise<LibraryMember | null> {
  let query = db.from('library_member_profiles').select(MEMBER_COLUMNS)

  if (opts.memberId) query = query.eq('id', opts.memberId)
  else if (opts.memberCode) query = query.eq('member_code', opts.memberCode.trim())
  else if (opts.userId) query = query.eq('user_id', opts.userId)
  else return null

  const { data } = await query.maybeSingle()
  return (data as LibraryMember | null) ?? null
}

/**
 * The card for a CampusDex user, created on the spot if this is their first
 * visit to the desk. The member code defaults to the roll number they already
 * carry, so an existing ID card works as a library card.
 */
export async function ensureMemberForUser(db: Db, userId: string): Promise<LibraryMember | null> {
  const existing = await findMember(db, { userId })
  if (existing) return existing

  const { data: profile } = await db
    .from('profiles')
    .select('id, roll_no, role')
    .eq('id', userId)
    .maybeSingle()
  if (!profile) return null

  const p = profile as any
  const { data, error } = await (db.from('library_member_profiles') as any)
    .insert({
      user_id: userId,
      // Roll numbers are unique in practice but not enforced to be; the UUID
      // tail keeps the insert from failing on a blank or duplicated one.
      member_code: p.roll_no?.trim() || `LIB-${userId.slice(0, 8)}`,
      member_category: memberCategoryFor(p.role),
    })
    .select(MEMBER_COLUMNS)
    .single()

  // Lost the race with a concurrent first issue — read back the winner's row.
  if (error?.code === '23505') return findMember(db, { userId })
  if (error) return null
  return data as LibraryMember
}

export async function fetchRule(db: Db, category: MemberCategory): Promise<CirculationRule | null> {
  const { data } = await db
    .from('library_circulation_rules')
    .select('*')
    .eq('member_category', category)
    .maybeSingle()
  return (data as CirculationRule | null) ?? null
}

/** Every day the library is shut. A few hundred rows at most — read in one go. */
export async function fetchClosures(db: Db): Promise<Set<string>> {
  const { data } = await db.from('library_closures').select('closure_date')
  return new Set(((data || []) as { closure_date: string }[]).map(r => r.closure_date))
}

/** Outstanding dues in paise, summed from the ledger by the database. */
export async function memberBalance(db: Db, memberId: string): Promise<number> {
  const { data } = await db.rpc('library_member_balance' as any, { p_member_id: memberId })
  return Number(data ?? 0)
}

/** How many books this member is holding, and how many are late. */
export async function loanCounts(db: Db, memberId: string, today = istToday()) {
  const { data } = await db
    .from('library_loans')
    .select('due_date')
    .eq('member_id', memberId)
    .eq('status', 'active')

  const rows = (data || []) as { due_date: string }[]
  return {
    active: rows.length,
    overdue: rows.filter(r => r.due_date < today).length,
  }
}

/** A copy, by whichever identifier came off the scanner. */
export async function findCopy(
  db: Db,
  opts: { copyId?: string; accessionNumber?: string; barcode?: string },
) {
  let query = db
    .from('library_copies')
    .select('id, book_id, accession_number, barcode, status, price_paise')
    .is('deleted_at', null)

  if (opts.copyId) query = query.eq('id', opts.copyId)
  else if (opts.accessionNumber) query = query.eq('accession_number', opts.accessionNumber.trim())
  else if (opts.barcode) query = query.eq('barcode', opts.barcode.trim())
  else return null

  const { data } = await query.maybeSingle()
  return (data as {
    id: string; book_id: string; accession_number: string
    barcode: string | null; status: CopyStatus; price_paise: number | null
  } | null) ?? null
}

/**
 * A scanned string is either a copy or a person. Accession numbers and roll
 * numbers are both alphanumeric, so the desk tries the copy first and falls
 * back to the member — the same string cannot sensibly be both.
 */
export async function findCopyByAnyCode(db: Db, code: string) {
  const trimmed = code.trim()
  return (await findCopy(db, { accessionNumber: trimmed })) ?? (await findCopy(db, { barcode: trimmed }))
}
