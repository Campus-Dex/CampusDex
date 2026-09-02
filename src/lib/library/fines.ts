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

/** Paise as the librarian writes it on a receipt: ₹5, ₹5.50. */
export function formatPaise(paise: number): string {
  const rupees = paise / 100
  return `₹${Number.isInteger(rupees) ? rupees : rupees.toFixed(2)}`
}
