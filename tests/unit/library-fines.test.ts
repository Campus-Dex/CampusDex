import { describe, it, expect } from 'vitest'
import {
  fineForLoan, parseSnapshot, snapshotOf, formatPaise, ledgerTotals, loanBalances,
  unattachedBalance, type LedgerLike,
} from '@/lib/library/fines'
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

// ---------------------------------------------------------------------------
// Per-book fines
// ---------------------------------------------------------------------------

// A student with three overdue books owes three separate debts. If these
// figures do not add up to the member's total, the desk collects the wrong
// amount, so this mirrors library_member_balance's rule exactly.
describe('loanBalances', () => {
  const row = (over: Partial<LedgerLike> = {}): LedgerLike => ({
    entry_type: 'accrual', amount_paise: 10000, loan_id: 'loan-a', reversed: false, ...over,
  })

  it('keeps each book’s fine separate', () => {
    const b = loanBalances([row(), row({ loan_id: 'loan-b' }), row({ loan_id: 'loan-c' })])
    expect(b.get('loan-a')).toBe(10000)
    expect(b.get('loan-b')).toBe(10000)
    expect(b.get('loan-c')).toBe(10000)
  })

  it('applies a payment only to the book it was made against', () => {
    // Pays off book A of three. B and C must be untouched.
    const b = loanBalances([
      row(), row({ loan_id: 'loan-b' }), row({ loan_id: 'loan-c' }),
      row({ entry_type: 'payment', amount_paise: -10000, loan_id: 'loan-a' }),
    ])
    expect(b.get('loan-a')).toBe(0)
    expect(b.get('loan-b')).toBe(10000)
    expect(b.get('loan-c')).toBe(10000)
  })

  it('handles a part payment', () => {
    const b = loanBalances([
      row(), row({ entry_type: 'payment', amount_paise: -4000, loan_id: 'loan-a' }),
    ])
    expect(b.get('loan-a')).toBe(6000)
  })

  it('drops a deleted charge and the row that cancelled it', () => {
    const b = loanBalances([
      row({ reversed: true }),
      row({ entry_type: 'reversal', amount_paise: -10000 }),
      row({ amount_paise: 2500 }),
    ])
    expect(b.get('loan-a')).toBe(2500)
  })

  it('ignores charges that belong to no book', () => {
    // A replacement card fee is owed to the library, not against a loan; it
    // belongs in the member total but must not inflate any book's figure.
    const b = loanBalances([row(), row({ loan_id: null, amount_paise: 5000 })])
    expect(b.get('loan-a')).toBe(10000)
    expect([...b.keys()]).toEqual(['loan-a'])
  })

  it('per-book figures sum to the member total', () => {
    const entries = [
      row(), row({ loan_id: 'loan-b', amount_paise: 7500 }),
      row({ entry_type: 'payment', amount_paise: -2500, loan_id: 'loan-b' }),
    ]
    const total = [...loanBalances(entries).values()].reduce((a, b) => a + b, 0)
    expect(total).toBe(10000 + 7500 - 2500)
  })
})

// ---------------------------------------------------------------------------
// The card bucket
// ---------------------------------------------------------------------------

// Harshit's card, 03 Sept 2026: ₹100 charged with no book and settled by
// LIB-000001, ₹500 charged against "No longer human", then ₹56 collected
// against the card. The card reads ₹444 while the book still owes ₹500 — both
// correct, and the ₹56 difference has to be visible somewhere.
describe('unattachedBalance', () => {
  const row = (over: Partial<LedgerLike> = {}): LedgerLike => ({
    entry_type: 'accrual', amount_paise: 10000, loan_id: 'loan-a', reversed: false, ...over,
  })

  it('is what is owed against no book', () => {
    const entries = [row(), row({ loan_id: null, amount_paise: 5000 })]
    expect(unattachedBalance(15000, loanBalances(entries))).toBe(5000)
  })

  it('is zero when every charge belongs to a book', () => {
    const entries = [row(), row({ loan_id: 'loan-b', amount_paise: 7500 })]
    expect(unattachedBalance(17500, loanBalances(entries))).toBe(0)
  })

  it('goes negative for money taken against the card, not clamped to zero', () => {
    const entries = [
      row({ entry_type: 'adjustment', amount_paise: 10000, loan_id: null }),
      row({ entry_type: 'payment', amount_paise: -10000, loan_id: null }),
      row({ entry_type: 'adjustment', amount_paise: 50000, loan_id: 'no-longer-human' }),
      row({ entry_type: 'payment', amount_paise: -5600, loan_id: null }),
    ]
    const owed = loanBalances(entries)
    expect(owed.get('no-longer-human')).toBe(50000)
    // ₹444 card total, ₹500 against the book, so ₹56 sits unapplied.
    expect(unattachedBalance(44400, owed)).toBe(-5600)
  })

  it('card total always equals the books plus the unattached bucket', () => {
    const entries = [
      row({ amount_paise: 30000 }),
      row({ loan_id: 'loan-b', amount_paise: 7500 }),
      row({ entry_type: 'payment', amount_paise: -5600, loan_id: null }),
    ]
    const balance = 30000 + 7500 - 5600
    const owed = loanBalances(entries)
    const attached = [...owed.values()].reduce((a, b) => a + b, 0)
    expect(attached + unattachedBalance(balance, owed)).toBe(balance)
  })
})

// ---------------------------------------------------------------------------
// The subtraction the desk reads
// ---------------------------------------------------------------------------

// "₹600 charged − ₹156 paid = ₹444 outstanding" is printed above the ledger.
// It has to match library_member_balance, which drops a reversal and the row
// it cancelled, or the desk is being shown arithmetic that does not work.
describe('ledgerTotals', () => {
  const row = (over: Partial<LedgerLike> = {}): LedgerLike => ({
    entry_type: 'accrual', amount_paise: 10000, loan_id: 'loan-a', reversed: false, ...over,
  })

  it('adds up Harshit’s card', () => {
    const t = ledgerTotals([
      row({ entry_type: 'adjustment', amount_paise: 10000, loan_id: null }),
      row({ entry_type: 'payment', amount_paise: -10000, loan_id: null }),
      row({ entry_type: 'adjustment', amount_paise: 50000, loan_id: 'no-longer-human' }),
      row({ entry_type: 'payment', amount_paise: -5600, loan_id: null }),
    ])
    expect(t.chargedPaise).toBe(60000)
    expect(t.paidPaise).toBe(15600)
    expect(t.outstandingPaise).toBe(44400)
  })

  it('drops a deleted charge and the row that cancelled it, like the database does', () => {
    const t = ledgerTotals([
      row({ amount_paise: 30000 }),
      row({ amount_paise: 10000, reversed: true }),
      row({ entry_type: 'reversal', amount_paise: -10000 }),
    ])
    expect(t.chargedPaise).toBe(30000)
    expect(t.paidPaise).toBe(0)
    expect(t.outstandingPaise).toBe(30000)
  })

  it('charged minus paid is always the outstanding figure', () => {
    const entries = [
      row({ amount_paise: 12500 }),
      row({ loan_id: 'loan-b', amount_paise: 7500 }),
      row({ entry_type: 'payment', amount_paise: -5600, loan_id: 'loan-b' }),
      row({ entry_type: 'payment', amount_paise: -1000, loan_id: null }),
    ]
    const t = ledgerTotals(entries)
    expect(t.chargedPaise - t.paidPaise).toBe(t.outstandingPaise)
    expect(t.outstandingPaise).toBe(12500 + 7500 - 5600 - 1000)
  })

  it('books plus the unattached bucket equal the outstanding figure', () => {
    // The three numbers on screen — per-book, unapplied credit, card total —
    // have to close. This is the identity that was broken.
    const entries = [
      row({ entry_type: 'adjustment', amount_paise: 10000, loan_id: null }),
      row({ entry_type: 'payment', amount_paise: -10000, loan_id: null }),
      row({ entry_type: 'adjustment', amount_paise: 50000, loan_id: 'no-longer-human' }),
      row({ entry_type: 'payment', amount_paise: -5600, loan_id: null }),
    ]
    const { outstandingPaise } = ledgerTotals(entries)
    const owed = loanBalances(entries)
    const attached = [...owed.values()].reduce((a, b) => a + b, 0)
    expect(attached).toBe(50000)
    expect(unattachedBalance(outstandingPaise, owed)).toBe(-5600)
    expect(attached + unattachedBalance(outstandingPaise, owed)).toBe(outstandingPaise)
  })
})
