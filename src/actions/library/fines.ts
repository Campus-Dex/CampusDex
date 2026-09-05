'use server'

import { revalidatePath } from 'next/cache'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { istToday } from '@/lib/library/dates'
import {
  fineForLoan, formatPaise, loanBalances, parseSnapshot, unattachedBalance,
  MANUAL_CHARGE_REASONS, type LedgerLike, type ManualChargeReason,
} from '@/lib/library/fines'
import { fetchClosures, findCopy, findMember, memberBalance } from '@/lib/library/member-lookup'

import { logActivity } from '../activity-logs'

async function verifyLibrarian() {
  const user = await getSessionUser()
  if (!user) return null
  return isLibrarian(await getSessionRole()) ? user : null
}

export type LedgerEntry = {
  id: string
  entry_type: 'accrual' | 'payment' | 'waiver' | 'adjustment' | 'reversal'
  amount_paise: number
  reason_code: string
  reason_note: string | null
  receipt_no: string | null
  payment_method: string | null
  created_at: string
  reverses_entry_id: string | null
  /** True when a later reversal cancelled this row; both drop out of the balance. */
  reversed: boolean
  /** The book this entry belongs to. Null for charges that belong to no loan. */
  loan_id: string | null
  loan_title: string | null
  loan_accession: string | null
}

/** What one book still owes: charges on that loan, less what was paid against it. */
export type LoanFine = {
  loanId: string
  title: string
  accessionNumber: string
  issuedAt: string
  dueDate: string
  outstandingPaise: number
}


// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** A member's ledger and their balance. Staff see anyone; a member sees their own. */
export async function fetchMemberLedger(memberId: string) {
  const user = await getSessionUser()
  if (!user) return { entries: [], balancePaise: 0, error: 'Unauthorized' }

  const supabase = await createClient()
  // RLS decides visibility; an unauthorised read comes back empty rather than
  // leaking whether the member exists.
  const { data, error } = await supabase
    .from('library_fine_ledger')
    .select(`
      id, entry_type, amount_paise, reason_code, reason_note, receipt_no,
      payment_method, created_at, reverses_entry_id, loan_id,
      library_loans(library_books(title), library_copies(accession_number))
    `)
    .eq('member_id', memberId)
    .order('created_at', { ascending: false })
  if (error) return { entries: [], balancePaise: 0, error: error.message }

  const rows = (data || []) as any[]
  const reversed = new Set(rows.map(r => r.reverses_entry_id).filter(Boolean))

  return {
    entries: rows.map(r => ({
      ...r,
      reversed: reversed.has(r.id),
      loan_title: r.library_loans?.library_books?.title ?? null,
      loan_accession: r.library_loans?.library_copies?.accession_number ?? null,
    })) as LedgerEntry[],
    balancePaise: await memberBalance(supabase, memberId),
  }
}

/** The signed-in member's own dues. */
export async function fetchMyFines() {
  const user = await getSessionUser()
  if (!user) return { entries: [], balancePaise: 0 }

  const supabase = await createClient()
  const member = await findMember(supabase, { userId: user.id })
  if (!member) return { entries: [], balancePaise: 0 }

  return fetchMemberLedger(member.id)
}

/**
 * What one loan still owes, read fresh from the ledger. Server-side guard, so
 * it never trusts a figure the desk page was showing before someone else
 * collected against the same book.
 */
async function singleLoanBalance(
  supabase: Awaited<ReturnType<typeof createClient>>,
  loanId: string,
): Promise<number> {
  const { data } = await supabase
    .from('library_fine_ledger')
    .select('id, entry_type, amount_paise, loan_id, reverses_entry_id')
    .eq('loan_id', loanId)

  const rows = (data || []) as any[]
  const reversed = new Set(rows.map(r => r.reverses_entry_id).filter(Boolean))
  return loanBalances(rows.map(r => ({ ...r, reversed: reversed.has(r.id) }))).get(loanId) ?? 0
}

/** Every book's outstanding figure for one member, in a single read. */
async function memberLoanBalances(
  supabase: Awaited<ReturnType<typeof createClient>>,
  memberId: string,
): Promise<Map<string, number>> {
  const { data } = await supabase
    .from('library_fine_ledger')
    .select('id, entry_type, amount_paise, loan_id, reverses_entry_id')
    .eq('member_id', memberId)

  const rows = (data || []) as (LedgerLike & { id: string; reverses_entry_id: string | null })[]
  const reversed = new Set(rows.map(r => r.reverses_entry_id).filter(Boolean))
  return loanBalances(rows.map(r => ({ ...r, reversed: reversed.has(r.id) })))
}

/**
 * Refuses money that would push a bucket below zero, and it is the bucket that
 * matters, not just the card.
 *
 * A member owing ₹500 on one book has a card balance of ₹500, so a ₹56 payment
 * against no book passed the card check happily — and landed on the pool of
 * charges that belong to no book, which owed nothing. The card then read ₹444
 * while the book still read ₹500, with an invisible ₹56 credit making up the
 * difference. Money that cannot be spent against anything is money the desk
 * will collect twice.
 *
 * Shared by payments and waivers because both write a negative row; guarding
 * only one of them leaves the same hole open through the other door.
 *
 * @returns the message to refuse with, or null when the amount fits.
 */
async function overpayment(
  supabase: Awaited<ReturnType<typeof createClient>>,
  memberId: string,
  loanId: string | undefined,
  amountPaise: number,
  balancePaise: number,
): Promise<string | null> {
  if (amountPaise > balancePaise) {
    return `That is more than the ${formatPaise(balancePaise)} outstanding.`
  }

  if (loanId) {
    const owed = await singleLoanBalance(supabase, loanId)
    return amountPaise > owed ? `That book only owes ${formatPaise(owed)}.` : null
  }

  const unattached = unattachedBalance(balancePaise, await memberLoanBalances(supabase, memberId))
  if (amountPaise > unattached) {
    return unattached <= 0
      ? 'Everything owed belongs to a book. Take this against the book instead.'
      : `Only ${formatPaise(unattached)} is owed outside the books. Take the rest against the book.`
  }
  return null
}

// ---------------------------------------------------------------------------
// Manual charges
// ---------------------------------------------------------------------------

/**
 * Charges a member by hand — a damaged spine, a replacement card, a photocopy
 * bill. Written as an 'adjustment', which the ledger's own constraint requires
 * to carry a written reason, so an unexplained charge cannot physically exist.
 */
export async function chargeFine(input: {
  memberId: string
  amountPaise: number
  reasonCode: ManualChargeReason
  reasonNote: string
  loanId?: string
}) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const amount = Math.round(input.amountPaise)
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'Enter an amount to charge.' }
  if (!input.reasonNote?.trim()) return { error: 'Say what this charge is for.' }
  if (!MANUAL_CHARGE_REASONS.includes(input.reasonCode)) return { error: 'Pick a reason for the charge.' }

  const supabase = await createClient()
  const { data, error } = await (supabase.from('library_fine_ledger') as any)
    .insert({
      member_id: input.memberId,
      loan_id: input.loanId ?? null,
      entry_type: 'adjustment',
      // Positive: a charge increases what the member owes.
      amount_paise: amount,
      reason_code: input.reasonCode,
      reason_note: input.reasonNote.trim(),
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.fine_charged',
    entityType: 'library_member',
    entityId: input.memberId,
    after: { amount_paise: amount, reason_code: input.reasonCode, reason: input.reasonNote.trim() },
    description: `Charged ${formatPaise(amount)} (${input.reasonCode.replace(/_/g, ' ')}): ${input.reasonNote.trim()}`,
  })

  revalidatePath('/library')
  return {
    entryId: data.id as string,
    balancePaise: await memberBalance(supabase, input.memberId),
    success: `${formatPaise(amount)} charged.`,
  }
}

/**
 * Corrects a manual charge that was written for the wrong amount. The ledger is
 * append-only, so there is no edit: this reverses the original row and writes a
 * fresh one, leaving both visible. The member can see what they were charged,
 * what it was changed to, and who changed it — which is the point.
 *
 * Only a hand-written charge can be corrected this way. An accrual is derived
 * from the loan and would simply be recomputed; a payment is money that
 * physically changed hands and is reversed, never rewritten.
 */
export async function editFine(entryId: string, newAmountPaise: number, reasonNote: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const amount = Math.round(newAmountPaise)
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'Enter the corrected amount.' }
  if (!reasonNote?.trim()) return { error: 'Say why the charge is being corrected.' }

  const supabase = await createClient()
  const { data: entry } = await supabase
    .from('library_fine_ledger')
    .select('id, member_id, loan_id, entry_type, amount_paise, reason_code')
    .eq('id', entryId)
    .maybeSingle()
  if (!entry) return { error: 'Ledger entry not found.' }

  const e = entry as any
  if (e.entry_type !== 'adjustment' || e.amount_paise <= 0) {
    return {
      error: 'Only a manual charge can be edited. Reverse a payment or an accrual instead.',
      code: 'NOT_EDITABLE',
    }
  }

  // Reverse first. If this fails — already reversed, say — nothing has been
  // charged twice, and the existing guards report why.
  const undo = await reverseEntry(entryId, `Corrected: ${reasonNote.trim()}`)
  if (undo.error) return { error: undo.error }

  const recharge = await chargeFine({
    memberId: e.member_id,
    loanId: e.loan_id ?? undefined,
    amountPaise: amount,
    reasonCode: e.reason_code,
    reasonNote: reasonNote.trim(),
  })
  if (recharge.error) return { error: recharge.error }

  return {
    balancePaise: recharge.balancePaise,
    success: `Charge corrected to ${formatPaise(amount)}.`,
  }
}

// ---------------------------------------------------------------------------
// Money in
// ---------------------------------------------------------------------------

const METHOD_REASON: Record<string, string> = {
  cash: 'cash_payment',
  upi: 'upi_payment',
  card: 'online_payment',
  online: 'online_payment',
}

/**
 * Records a payment. Partial payments are normal — a student pays ₹50 of ₹120
 * today. What is NOT allowed is paying more than is owed: the library does not
 * hold credit balances, and a negative balance would quietly become a refund
 * nobody authorised.
 */
export async function recordPayment(input: {
  memberId: string
  amountPaise: number
  method: 'cash' | 'upi' | 'card' | 'online'
  reference?: string
  note?: string
  /** Settle one book's fine. Omitted, the payment goes against the whole card. */
  loanId?: string
}) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const amount = Math.round(input.amountPaise)
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'Enter an amount to collect.' }

  const supabase = await createClient()
  const balance = await memberBalance(supabase, input.memberId)

  // Money cannot overshoot the bucket it is aimed at — the book named, or the
  // pool of charges that belong to no book. Without this the per-book figures
  // and the card total drift apart and neither can be trusted.
  const bad = await overpayment(supabase, input.memberId, input.loanId, amount, balance)
  if (bad) return { error: bad, code: 'OVERPAYMENT' }

  const { data, error } = await (supabase.from('library_fine_ledger') as any)
    .insert({
      member_id: input.memberId,
      loan_id: input.loanId ?? null,
      entry_type: 'payment',
      // Negative: a payment reduces what the member owes.
      amount_paise: -amount,
      reason_code: METHOD_REASON[input.method] ?? 'cash_payment',
      reason_note: input.note?.trim() || null,
      payment_method: input.method,
      payment_reference: input.reference?.trim() || null,
      created_by: user.id,
    })
    // receipt_no is filled by the trigger from the sequence — read it back so
    // the librarian can write it on the slip.
    .select('id, receipt_no')
    .single()
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.fine_payment',
    entityType: 'library_member',
    entityId: input.memberId,
    after: { amount_paise: amount, method: input.method, receipt_no: data.receipt_no },
    description: `Collected ${formatPaise(amount)} by ${input.method} (receipt ${data.receipt_no})`,
  })

  revalidatePath('/library')
  return {
    receiptNo: data.receipt_no as string,
    balancePaise: balance - amount,
    success: `${formatPaise(amount)} collected. Receipt ${data.receipt_no}. ${formatPaise(balance - amount)} outstanding.`,
  }
}

/**
 * Writes off part or all of what a member owes. The most disputed action in
 * any library system, which is why the reason is mandatory, the actor is
 * recorded, and the row can never be edited away afterwards.
 */
export async function waiveFine(input: {
  memberId: string
  loanId?: string
  amountPaise: number
  reasonNote: string
}) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const amount = Math.round(input.amountPaise)
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'Enter an amount to waive.' }
  if (!input.reasonNote?.trim()) return { error: 'Say why this fine is being waived.' }

  const supabase = await createClient()
  const balance = await memberBalance(supabase, input.memberId)

  // A waiver is a negative row like a payment is, so it gets the same guard:
  // writing off ₹500 against a book that owes ₹100 would leave that book ₹400
  // in credit and the other books still reading as unpaid.
  const bad = await overpayment(supabase, input.memberId, input.loanId, amount, balance)
  if (bad) return { error: bad, code: 'OVERPAYMENT' }

  const { error } = await (supabase.from('library_fine_ledger') as any).insert({
    member_id: input.memberId,
    loan_id: input.loanId ?? null,
    entry_type: 'waiver',
    amount_paise: -amount,
    reason_code: 'goodwill_waiver',
    reason_note: input.reasonNote.trim(),
    created_by: user.id,
  })
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.fine_waived',
    entityType: 'library_member',
    entityId: input.memberId,
    after: { amount_paise: amount, reason: input.reasonNote.trim(), loan_id: input.loanId ?? null },
    description: `Waived ${formatPaise(amount)}: ${input.reasonNote.trim()}`,
  })

  revalidatePath('/library')
  return { balancePaise: balance - amount, success: `${formatPaise(amount)} waived.` }
}

/**
 * Undoes a ledger entry. The original row stays exactly as it was written —
 * the correction is a new row pointing at it, and the balance drops both.
 * This is the only way to fix a ledger mistake; there is no edit and no delete.
 */
export async function reverseEntry(entryId: string, reasonNote: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }
  if (!reasonNote?.trim()) return { error: 'Say why this entry is being reversed.' }

  const supabase = await createClient()
  const { data: entry } = await supabase
    .from('library_fine_ledger')
    .select('id, member_id, loan_id, amount_paise, entry_type, reason_code')
    .eq('id', entryId)
    .maybeSingle()
  if (!entry) return { error: 'Ledger entry not found.' }

  const e = entry as any
  if (e.entry_type === 'reversal') return { error: 'A reversal cannot itself be reversed.' }

  const { data: already } = await supabase
    .from('library_fine_ledger')
    .select('id')
    .eq('reverses_entry_id', entryId)
    .maybeSingle()
  if (already) return { error: 'That entry has already been reversed.' }

  const { error } = await (supabase.from('library_fine_ledger') as any).insert({
    member_id: e.member_id,
    loan_id: e.loan_id,
    entry_type: 'reversal',
    // Mirrors the original so the pair nets to zero on inspection, even though
    // the balance function drops both rows outright.
    amount_paise: -e.amount_paise,
    reason_code: 'admin_correction',
    reason_note: reasonNote.trim(),
    reverses_entry_id: entryId,
    created_by: user.id,
  })
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.fine_reversed',
    entityType: 'library_member',
    entityId: e.member_id,
    before: { entry_id: entryId, amount_paise: e.amount_paise, reason_code: e.reason_code },
    after: { reason: reasonNote.trim() },
    description: `Reversed a ${formatPaise(Math.abs(e.amount_paise))} ${e.entry_type}: ${reasonNote.trim()}`,
  })

  revalidatePath('/library')
  return {
    balancePaise: await memberBalance(supabase, e.member_id),
    success: 'Entry reversed.',
  }
}

// ---------------------------------------------------------------------------
// Lost and found
// ---------------------------------------------------------------------------

/**
 * Declares a copy lost. If it was on loan, the borrower is billed: overdue
 * fine finalised to today, plus the replacement cost, plus the processing fee
 * if the library charges one. A copy lost off the shelf bills nobody.
 */
export async function markCopyLost(copyId: string, replacementPaise?: number, note?: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const copy = await findCopy(supabase, { copyId })
  if (!copy) return { error: 'Copy not found.' }

  const today = istToday()

  // Price the overdue days up to the declaration, using the loan's own rule.
  const { data: loan } = await supabase
    .from('library_loans')
    .select('id, due_date, rule_snapshot')
    .eq('copy_id', copyId)
    .eq('status', 'active')
    .maybeSingle()

  let overdueFine = 0
  if (loan) {
    const closures = await fetchClosures(supabase)
    overdueFine = fineForLoan(parseSnapshot((loan as any).rule_snapshot), (loan as any).due_date, today, closures)
  }

  const { data, error } = await supabase.rpc('library_mark_lost' as any, {
    p_copy_id: copyId,
    p_declared_on: today,
    p_overdue_fine_paise: overdueFine,
    p_replacement_paise: replacementPaise ?? copy.price_paise ?? 0,
    p_note: note?.trim() || null,
  })
  if (error?.message?.includes('ALREADY_LOST')) return { error: 'That copy is already marked lost.' }
  if (error) return { error: error.message }

  const result = data as { charged_paise: number; balance_paise: number; member_id: string | null }

  await logActivity({
    userId: user.id,
    action: 'library.copy_lost',
    entityType: 'library_copy',
    entityId: copyId,
    after: {
      accession_number: copy.accession_number,
      charged_paise: result.charged_paise,
      replacement_paise: replacementPaise ?? copy.price_paise ?? 0,
      note: note?.trim() || null,
    },
    description: `Declared ${copy.accession_number} lost${result.charged_paise ? `, charging ${formatPaise(result.charged_paise)}` : ''}`,
  })

  revalidatePath('/library')
  return {
    chargedPaise: result.charged_paise,
    balancePaise: result.balance_paise,
    success: result.charged_paise
      ? `Marked lost. ${formatPaise(result.charged_paise)} charged.`
      : 'Marked lost.',
  }
}

/**
 * The copy turned up. It goes back on the shelf, and an UNPAID replacement
 * charge is reversed. A charge the student already settled is deliberately not
 * refunded automatically — handing money back is a cash decision the librarian
 * makes, not something a status change should trigger.
 */
export async function markCopyFound(copyId: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const copy = await findCopy(supabase, { copyId })
  if (!copy) return { error: 'Copy not found.' }
  if (copy.status !== 'lost') return { error: 'That copy is not marked lost.' }

  // The replacement charge, if this copy was billed to someone when it went
  // missing. A copy lost off the shelf has no loan and no charge to undo.
  const { data: lostLoans } = await supabase
    .from('library_loans').select('id').eq('copy_id', copyId).eq('status', 'lost')
  const loanIds = ((lostLoans || []) as { id: string }[]).map(l => l.id)

  const charge = loanIds.length
    ? (await supabase
        .from('library_fine_ledger')
        .select('id, member_id, amount_paise')
        .eq('reason_code', 'lost_replacement')
        .in('loan_id', loanIds)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()).data
    : null

  let refundNote = ''
  if (charge) {
    const c = charge as any
    const balance = await memberBalance(supabase, c.member_id)
    if (balance >= c.amount_paise) {
      const res = await reverseEntry(c.id, 'Lost copy was found and returned to the shelf')
      refundNote = res.error ? ` (could not reverse the charge: ${res.error})` : ` ${formatPaise(c.amount_paise)} charge reversed.`
    } else {
      refundNote = ` The ${formatPaise(c.amount_paise)} replacement charge looks paid — decide on a refund yourself.`
    }
  }

  const { error } = await (supabase.from('library_copies') as any)
    .update({ status: 'available', updated_at: new Date().toISOString() })
    .eq('id', copyId)
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.copy_found',
    entityType: 'library_copy',
    entityId: copyId,
    after: { accession_number: copy.accession_number },
    description: `Found ${copy.accession_number} and returned it to the shelf`,
  })

  revalidatePath('/library')
  return { success: `Back on the shelf.${refundNote}` }
}
