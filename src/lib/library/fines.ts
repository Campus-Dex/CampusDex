/**
 * CampusDex — Library fine arithmetic
 * ---------------------------------------------------------------------------
 * The ONE implementation of what a late book costs. The desk, the student's
 * own page and the nightly accrual sweep in api-worker all call this, so a
 * fine quoted at the counter and a fine charged by the cron cannot disagree.
 *
 * Pure — no Next.js, no Supabase imports. Amounts are integer paise.
 *
 * The rule values arrive as the loan's `rule_snapshot`, never from
 * library_circulation_rules. A book borrowed at ₹1/day stays at ₹1/day after
 * the librarian raises the rate; re-reading the live rule would silently
 * re-price every book already in a student's bag.
 */

// Relative, not the '@/' alias: this module is also bundled into the
// api-worker cron, which does not carry the Next.js path mapping.
import type { CirculationRule, RuleSnapshot } from '../../types/library'

import { chargeableDays } from './dates'

/** What a loan owes if it comes back on `endDate`. */
export function fineForLoan(
  snapshot: RuleSnapshot,
  dueDate: string,
  endDate: string,
  closures: Set<string>,
): number {
  const days = chargeableDays(dueDate, snapshot.grace_days, endDate, closures)
  const raw = days * snapshot.fine_per_day_paise
  const cap = snapshot.max_fine_per_loan_paise
  return cap === null || cap === undefined ? raw : Math.min(raw, cap)
}

/** The rule values frozen onto a loan at issue time. */
export function snapshotOf(rule: CirculationRule): RuleSnapshot {
  return {
    loan_period_days: rule.loan_period_days,
    renewal_period_days: rule.renewal_period_days,
    max_renewals: rule.max_renewals,
    fine_per_day_paise: rule.fine_per_day_paise,
    grace_days: rule.grace_days,
    max_fine_per_loan_paise: rule.max_fine_per_loan_paise,
  }
}

/**
 * Read a snapshot back off a loan row. Defensive because it is jsonb: a loan
 * written before a field existed must still price, and defaulting to "no fine"
 * would quietly forgive real money, so the fallbacks are conservative only
 * where they cannot cost the student.
 */
export function parseSnapshot(raw: unknown): RuleSnapshot {
  const s = (raw || {}) as Partial<RuleSnapshot>
  return {
    loan_period_days: s.loan_period_days ?? 14,
    renewal_period_days: s.renewal_period_days ?? s.loan_period_days ?? 14,
    max_renewals: s.max_renewals ?? 0,
    fine_per_day_paise: s.fine_per_day_paise ?? 0,
    grace_days: s.grace_days ?? 0,
    max_fine_per_loan_paise: s.max_fine_per_loan_paise ?? null,
  }
}

/**
 * The reasons a librarian may charge by hand. Overdue fines are deliberately
 * NOT on this list: those are derived from the loan's own frozen rule by the
 * accrual sweep, and letting the desk type one in by hand would mean two
 * sources of truth for the same number — the exact disagreement the snapshot
 * design exists to prevent. To change what an overdue book costs, waive it and
 * charge a correction, so both halves stay on the record.
 *
 * Lives here rather than beside the action that uses it: a 'use server' module
 * may only export async functions, so a runtime constant cannot sit there.
 */
export const MANUAL_CHARGE_REASONS = [
  'damage_charge', 'lost_replacement', 'processing_fee', 'admin_correction',
] as const

export type ManualChargeReason = (typeof MANUAL_CHARGE_REASONS)[number]

/**
 * A ledger row, reduced to what the balance arithmetic actually needs. Declared
 * structurally so this pure module never has to import from the server actions.
 */
export interface LedgerLike {
  entry_type: string
  amount_paise: number
  loan_id: string | null
  /** True when a later reversal cancelled this row. */
  reversed: boolean
}

/**
 * What each book still owes, keyed by loan. Uses exactly the rule
 * library_member_balance uses — reversals and the rows they cancel drop out
 * entirely — so the per-book figures always add up to the member's total.
 *
 * Fines are tracked per loan so three overdue books are three separate debts a
 * student can clear one at a time, rather than one lump they must pay in full.
 */
export function loanBalances(entries: LedgerLike[]): Map<string, number> {
  const byLoan = new Map<string, number>()
  for (const e of entries) {
    if (!e.loan_id || e.reversed || e.entry_type === 'reversal') continue
    byLoan.set(e.loan_id, (byLoan.get(e.loan_id) ?? 0) + e.amount_paise)
  }
  return byLoan
}

/**
 * The desk's reconciliation: what was charged, what came in, what is left.
 *
 * Mirrors library_member_balance exactly — a reversal and the row it cancelled
 * are both dropped — so `chargedPaise - paidPaise` is always the member balance
 * the database reports. If these two ever disagree, one of them is wrong, and
 * the whole point of showing the subtraction is that the desk can see it.
 */
export function ledgerTotals(entries: LedgerLike[]) {
  const live = entries.filter(e => !e.reversed && e.entry_type !== 'reversal')
  const chargedPaise = live.reduce((t, e) => t + Math.max(0, e.amount_paise), 0)
  const paidPaise = live.reduce((t, e) => t + Math.max(0, -e.amount_paise), 0)
  return { chargedPaise, paidPaise, outstandingPaise: chargedPaise - paidPaise }
}

/**
 * What a member owes that is against no book — a replacement card, a photocopy
 * bill — as the card total less everything the books account for.
 *
 * Goes NEGATIVE when money was taken against the card while every live charge
 * belonged to a book. That is an unapplied credit, and it must not be clamped
 * to zero: the negative IS the gap between the card total and the sum of the
 * per-book figures, and swallowing it makes the two look like they contradict
 * each other with nothing on screen to explain the difference.
 */
export function unattachedBalance(balancePaise: number, owedByLoan: Map<string, number>): number {
  const attached = [...owedByLoan.values()].reduce((a, b) => a + b, 0)
  return balancePaise - attached
}

/** Paise as the librarian writes it on a receipt: ₹5, ₹5.50. */
export function formatPaise(paise: number): string {
  const rupees = paise / 100
  return `₹${Number.isInteger(rupees) ? rupees : rupees.toFixed(2)}`
}
