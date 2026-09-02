import { describe, it, expect } from 'vitest'
import { fineForLoan, parseSnapshot, snapshotOf, formatPaise } from '@/lib/library/fines'
import type { CirculationRule, RuleSnapshot } from '@/types/library'

// The student rule as seeded by migration 187: 14 days, ₹5/day, no grace,
// capped at ₹500.
const STUDENT: RuleSnapshot = {
  loan_period_days: 14,
  renewal_period_days: 14,
  max_renewals: 1,
  fine_per_day_paise: 500,
  grace_days: 0,
  max_fine_per_loan_paise: 50000,
}

const none = new Set<string>()

describe('fineForLoan', () => {
  // AT-01
  it('charges nothing when the book comes back on the due date', () => {
    expect(fineForLoan(STUDENT, '2026-09-15', '2026-09-15', none)).toBe(0)
  })

  // AT-02: five days late at ₹5/day.
  it('charges every day past due', () => {
    expect(fineForLoan(STUDENT, '2026-09-15', '2026-09-20', none)).toBe(2500)
  })

  // AT-03: the library was shut on the 17th and 18th.
  it('does not charge for days the library was closed', () => {
    const closures = new Set(['2026-09-17', '2026-09-18'])
    expect(fineForLoan(STUDENT, '2026-09-15', '2026-09-20', closures)).toBe(1500)
  })

  // AT-04: 600 days overdue against a ₹500 cap.
  it('stops at the cap however long the book is out', () => {
    expect(fineForLoan(STUDENT, '2026-01-01', '2027-08-24', none)).toBe(50000)
  })

  it('is uncapped when the rule sets no cap', () => {
    const faculty: RuleSnapshot = { ...STUDENT, grace_days: 7, max_fine_per_loan_paise: null }
    expect(fineForLoan(faculty, '2026-09-15', '2026-10-15', none)).toBe(23 * 500)
  })

  it('charges nothing at all when the rate is zero', () => {
    const faculty: RuleSnapshot = { ...STUDENT, fine_per_day_paise: 0, max_fine_per_loan_paise: null }
    expect(fineForLoan(faculty, '2026-09-15', '2026-12-15', none)).toBe(0)
  })

  // AT-06. The librarian raises the rate to ₹20/day mid-year; a book issued
  // under the old rule is still priced at the old rule, because the caller
  // hands us the loan's snapshot and never the live rule.
  it('prices from the snapshot, not from a rate changed later', () => {
    const issuedUnder: RuleSnapshot = { ...STUDENT, fine_per_day_paise: 100 }
    const raisedTo: RuleSnapshot = { ...STUDENT, fine_per_day_paise: 2000 }
    expect(fineForLoan(issuedUnder, '2026-09-15', '2026-09-19', none)).toBe(400)
    expect(fineForLoan(raisedTo, '2026-09-15', '2026-09-19', none)).toBe(8000)
  })

  it('starts only after the grace period', () => {
    const staff: RuleSnapshot = { ...STUDENT, grace_days: 3 }
    expect(fineForLoan(staff, '2026-09-15', '2026-09-18', none)).toBe(0)
    expect(fineForLoan(staff, '2026-09-15', '2026-09-20', none)).toBe(1000)
  })
})

describe('snapshotOf', () => {
  it('freezes exactly the six fields a fine depends on', () => {
    const rule = {
      id: 'r1', member_category: 'student', loan_period_days: 14, max_copies: 3,
      max_renewals: 1, renewal_period_days: 14, fine_per_day_paise: 500, grace_days: 0,
      max_fine_per_loan_paise: 50000, block_threshold_paise: 10000, block_on_overdue: true,
      reservations_allowed: true, max_active_reservations: 2, reservation_hold_hours: 48,
    } as CirculationRule

    expect(snapshotOf(rule)).toEqual(STUDENT)
  })
})

describe('parseSnapshot', () => {
  it('survives a loan row missing fields, without forgiving real money', () => {
    const s = parseSnapshot({ fine_per_day_paise: 500, loan_period_days: 21 })
    expect(s.fine_per_day_paise).toBe(500)
    expect(s.renewal_period_days).toBe(21)
    expect(s.max_renewals).toBe(0)
    expect(s.max_fine_per_loan_paise).toBeNull()
  })
})

describe('formatPaise', () => {
  it('writes whole rupees plainly and part-rupees to two places', () => {
    expect(formatPaise(50000)).toBe('₹500')
    expect(formatPaise(2550)).toBe('₹25.50')
    expect(formatPaise(0)).toBe('₹0')
  })
})
