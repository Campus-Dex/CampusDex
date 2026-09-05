'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { addDays, istToday, nextOpenDay } from '@/lib/library/dates'
import { fineForLoan, formatPaise, parseSnapshot, snapshotOf } from '@/lib/library/fines'
import {
  checkIssue, checkRenewal, OVERRIDABLE_ISSUE_BLOCKS, type IssueBlockCode,
} from '@/lib/library/preconditions'
import {
  ensureMemberForUser, fetchClosures, fetchRule, findCopy, findMember,
  loanCounts, memberBalance,
} from '@/lib/library/member-lookup'
import type { LibraryMember } from '@/types/library'

import { logActivity } from '../activity-logs'

async function verifyLibrarian() {
  const user = await getSessionUser()
  if (!user) return null
  return isLibrarian(await getSessionRole()) ? user : null
}

export type CopyRef = { copyId?: string; accessionNumber?: string; barcode?: string }
export type MemberRef = { memberId?: string; memberCode?: string; userId?: string }

// ---------------------------------------------------------------------------
// Pre-flight
// ---------------------------------------------------------------------------

/**
 * Everything the decision needs, gathered once. `issueBook` and the desk's
 * dry-run both go through here, so the banner shown before the scan and the
 * refusal after it are the same verdict.
 */
async function gatherIssueContext(member: MemberRef, copy: CopyRef) {
  const supabase = await createClient()
  const today = istToday()

  const memberRow = member.userId
    ? await ensureMemberForUser(supabase, member.userId)
    : await findMember(supabase, member)
  const copyRow = await findCopy(supabase, copy)

  if (!memberRow) {
    return { block: { code: 'MEMBER_NOT_FOUND' as IssueBlockCode, message: 'No library membership found for that person.' } }
  }

  const rule = await fetchRule(supabase, memberRow.member_category)
  if (!rule) {
    return { block: { code: 'MEMBER_NOT_FOUND' as IssueBlockCode, message: `No circulation rule for ${memberRow.member_category} members.` } }
  }

  const [counts, balancePaise] = await Promise.all([
    loanCounts(supabase, memberRow.id, today),
    memberBalance(supabase, memberRow.id),
  ])

  const block = checkIssue({
    member: memberRow,
    copy: copyRow,
    rule,
    activeLoanCount: counts.active,
    overdueLoanCount: counts.overdue,
    balancePaise,
    today,
  })

  return { block, member: memberRow, copy: copyRow, rule, balancePaise, counts, today }
}

/**
 * Dry run for the desk: shows the block before the librarian commits, and says
 * whether it is one they may override.
 */
export async function checkIssueAllowed(member: MemberRef, copy: CopyRef) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const ctx = await gatherIssueContext(member, copy)
  return {
    allowed: !ctx.block,
    block: ctx.block ?? null,
    overridable: ctx.block ? OVERRIDABLE_ISSUE_BLOCKS.includes(ctx.block.code) : false,
    member: ctx.member ?? null,
    balancePaise: ctx.balancePaise ?? 0,
    activeLoans: ctx.counts?.active ?? 0,
  }
}

// ---------------------------------------------------------------------------
// Issue
// ---------------------------------------------------------------------------

export async function issueBook(
  member: MemberRef,
  copy: CopyRef,
  overrideReason?: string,
) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const ctx = await gatherIssueContext(member, copy)

  if (ctx.block) {
    const overridable = OVERRIDABLE_ISSUE_BLOCKS.includes(ctx.block.code)
    if (!overridable || !overrideReason?.trim()) {
      return { error: ctx.block.message, code: ctx.block.code, overridable }
    }
  }

  const { member: memberRow, copy: copyRow, rule } = ctx
  if (!memberRow || !copyRow || !rule) return { error: 'Could not read the loan details.' }

  const supabase = await createClient()
  const closures = await fetchClosures(supabase)
  const snapshot = snapshotOf(rule)

  // Due date lands on the first day the library is actually open, so a book due
  // on a day nobody could return it never accrues a fine.
  const dueDate = nextOpenDay(addDays(ctx.today, snapshot.loan_period_days), closures)

  const { data: loanId, error } = await supabase.rpc('library_issue' as any, {
    p_member_id: memberRow.id,
    p_copy_id: copyRow.id,
    p_due_date: dueDate,
    p_snapshot: snapshot,
  })

  // 23505 is library_loans_active_copy_idx: another desk got this copy first.
  if (error?.code === '23505' || error?.message?.includes('COPY_NOT_AVAILABLE')) {
    return { error: 'That copy is already out on loan.', code: 'COPY_NOT_AVAILABLE' as IssueBlockCode }
  }
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: ctx.block ? 'library.issue_override' : 'library.issue',
    entityType: 'library_loan',
    entityId: loanId as string,
    after: {
      member_code: memberRow.member_code,
      accession_number: copyRow.accession_number,
      due_date: dueDate,
      override_code: ctx.block?.code ?? null,
      override_reason: ctx.block ? overrideReason?.trim() : null,
    },
    description: ctx.block
      ? `Issued ${copyRow.accession_number} to ${memberRow.member_code} overriding ${ctx.block.code}: ${overrideReason?.trim()}`
      : `Issued ${copyRow.accession_number} to ${memberRow.member_code}, due ${dueDate}`,
  })

  revalidatePath('/library')
  return { loanId: loanId as string, dueDate, success: `Issued. Due ${dueDate}.` }
}

// ---------------------------------------------------------------------------
// Return
// ---------------------------------------------------------------------------

/**
 * Takes a book back from the copy alone — the librarian scans what is handed
 * over without knowing who has it. The fine is computed here from the loan's
 * own snapshot and handed to the RPC, which records it and flips the statuses
 * in one transaction.
 */
export async function returnBook(copy: CopyRef) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const copyRow = await findCopy(supabase, copy)
  if (!copyRow) return { error: 'No copy with that accession number.', code: 'COPY_NOT_FOUND' }

  const { data: loan } = await supabase
    .from('library_loans')
    .select('id, member_id, due_date, rule_snapshot')
    .eq('copy_id', copyRow.id)
    .eq('status', 'active')
    .maybeSingle()
  if (!loan) return { error: 'That copy is not out on loan.', code: 'LOAN_NOT_FOUND' }

  const today = istToday()
  const closures = await fetchClosures(supabase)
  const finePaise = fineForLoan(parseSnapshot((loan as any).rule_snapshot), (loan as any).due_date, today, closures)

  const { data, error } = await supabase.rpc('library_return' as any, {
    p_copy_id: copyRow.id,
    p_return_date: today,
    p_fine_paise: finePaise,
  })
  if (error?.message?.includes('LOAN_NOT_FOUND')) {
    return { error: 'That copy is not out on loan.', code: 'LOAN_NOT_FOUND' }
  }
  if (error) return { error: error.message }

  const result = data as { fine_paise: number; balance_paise: number; loan_id: string }

  await logActivity({
    userId: user.id,
    action: 'library.return',
    entityType: 'library_loan',
    entityId: result.loan_id,
    after: {
      accession_number: copyRow.accession_number,
      returned_on: today,
      fine_paise: result.fine_paise,
    },
    description: `Returned ${copyRow.accession_number}${result.fine_paise ? ` with a ${formatPaise(result.fine_paise)} fine` : ''}`,
  })

  revalidatePath('/library')
  return {
    finePaise: result.fine_paise,
    balancePaise: result.balance_paise,
    success: result.fine_paise
      ? `Returned. ${formatPaise(result.fine_paise)} fine — ${formatPaise(result.balance_paise)} outstanding.`
      : 'Returned.',
  }
}

// ---------------------------------------------------------------------------
// Renew
// ---------------------------------------------------------------------------

/**
 * Extends an existing loan; never creates a second row. Both the desk and the
 * borrower's own app call this — a student renewing from their phone passes
 * the same checks, and the log records who actually did it.
 */
export async function renewLoan(loanId: string) {
  const user = await getSessionUser()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: loan } = await supabase
    .from('library_loans')
    .select('id, member_id, due_date, renewal_count, rule_snapshot, library_copies(accession_number)')
    .eq('id', loanId)
    .eq('status', 'active')
    .maybeSingle()
  if (!loan) return { error: 'That loan is not active.' }

  const l = loan as any
  const staff = isLibrarian(await getSessionRole())
  const member = await findMember(supabase, { memberId: l.member_id })
  if (!member) return { error: 'Member not found.' }
  // Renewals are a desk action. Hiding the button from the borrower is not a
  // permission — RLS lets a member read their own loan, so without this check
  // they can still renew by calling the action directly.
  if (!staff) return { error: 'Renewals are done at the library desk.' }

  const rule = await fetchRule(supabase, member.member_category)
  const snapshot = parseSnapshot(l.rule_snapshot)
  const today = istToday()

  const block = checkRenewal({
    renewalCount: l.renewal_count,
    maxRenewals: snapshot.max_renewals,
    dueDate: l.due_date,
    balancePaise: await memberBalance(supabase, member.id),
    blockThresholdPaise: rule?.block_threshold_paise ?? null,
    today,
  })
  if (block) return { error: block.message, code: block.code }

  const closures = await fetchClosures(supabase)
  // From the later of today and the current due date, so renewing early does
  // not quietly shorten the loan.
  const base = l.due_date > today ? l.due_date : today
  const dueDate = nextOpenDay(addDays(base, snapshot.renewal_period_days), closures)

  const { error } = await (supabase.from('library_loans') as any)
    .update({
      due_date: dueDate,
      renewal_count: l.renewal_count + 1,
      last_renewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', loanId)
    .eq('status', 'active')
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.renew',
    entityType: 'library_loan',
    entityId: loanId,
    before: { due_date: l.due_date, renewal_count: l.renewal_count },
    after: { due_date: dueDate, renewal_count: l.renewal_count + 1 },
    description: `Renewed ${l.library_copies?.accession_number ?? 'a loan'} to ${dueDate}`,
  })

  revalidatePath('/library')
  return { dueDate, success: `Renewed. Now due ${dueDate}.` }
}

// ---------------------------------------------------------------------------
// Desk reads
// ---------------------------------------------------------------------------

export type DeskLoan = {
  id: string
  status: string
  due_date: string
  issued_at: string
  returned_at: string | null
  renewal_count: number
  accession_number: string
  title: string
  member_name: string
  member_code: string
  member_id: string
  finePaise: number
}

/** Loans for the desk list. One query plus the closure set, then priced in TS. */
export async function fetchLoans(opts: {
  status?: 'active' | 'returned' | 'all'
  memberId?: string
  overdueOnly?: boolean
  limit?: number
} = {}): Promise<{ loans: DeskLoan[]; error?: string }> {
  const user = await verifyLibrarian()
  if (!user) return { loans: [], error: 'Unauthorized' }

  const supabase = await createClient()
  const today = istToday()

  let query = supabase
    .from('library_loans')
    .select(`
      id, status, due_date, issued_at, returned_at, renewal_count, member_id, rule_snapshot,
      library_copies(accession_number),
      library_books(title),
      library_member_profiles(member_code, profiles(full_name))
    `)
    .order('due_date', { ascending: true })
    .limit(opts.limit ?? 200)

  if (opts.status && opts.status !== 'all') query = query.eq('status', opts.status)
  else if (!opts.status) query = query.eq('status', 'active')
  if (opts.memberId) query = query.eq('member_id', opts.memberId)
  if (opts.overdueOnly) query = query.lt('due_date', today)

  const { data, error } = await query
  if (error) return { loans: [], error: error.message }

  const closures = await fetchClosures(supabase)

  return {
    loans: ((data || []) as any[]).map(r => ({
      id: r.id,
      status: r.status,
      due_date: r.due_date,
      issued_at: r.issued_at,
      returned_at: r.returned_at,
      renewal_count: r.renewal_count,
      member_id: r.member_id,
      accession_number: r.library_copies?.accession_number ?? '—',
      title: r.library_books?.title ?? 'Unknown title',
      member_code: r.library_member_profiles?.member_code ?? '—',
      member_name: r.library_member_profiles?.profiles?.full_name ?? 'Unknown',
      // Priced against today while the book is out, and frozen at the return
      // date once it is back.
      finePaise: fineForLoan(
        parseSnapshot(r.rule_snapshot),
        r.due_date,
        r.returned_at ? r.returned_at.slice(0, 10) : today,
        closures,
      ),
    })),
  }
}

/** Books the signed-in member is holding, for their own page. */
export async function fetchMyLoans() {
  const user = await getSessionUser()
  if (!user) return { loans: [], balancePaise: 0 }

  const supabase = await createClient()
  const member = await findMember(supabase, { userId: user.id })
  if (!member) return { loans: [], balancePaise: 0 }

  const [{ data }, closures, balancePaise] = await Promise.all([
    supabase
      .from('library_loans')
      .select('id, due_date, issued_at, renewal_count, rule_snapshot, library_copies(accession_number), library_books(title, authors)')
      .eq('member_id', member.id)
      .eq('status', 'active')
      .order('due_date', { ascending: true }),
    fetchClosures(supabase),
    memberBalance(supabase, member.id),
  ])

  const today = istToday()
  return {
    balancePaise,
    member: member as LibraryMember,
    loans: ((data || []) as any[]).map(r => ({
      id: r.id,
      due_date: r.due_date,
      issued_at: r.issued_at,
      renewal_count: r.renewal_count,
      accession_number: r.library_copies?.accession_number ?? '—',
      title: r.library_books?.title ?? 'Unknown title',
      authors: (r.library_books?.authors ?? []) as string[],
      maxRenewals: parseSnapshot(r.rule_snapshot).max_renewals,
      finePaise: fineForLoan(parseSnapshot(r.rule_snapshot), r.due_date, today, closures),
    })),
  }
}
