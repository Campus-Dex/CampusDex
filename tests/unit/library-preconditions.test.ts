import { describe, it, expect } from 'vitest'
import {
  checkIssue, checkRenewal, OVERRIDABLE_ISSUE_BLOCKS,
} from '@/lib/library/preconditions'
import type { CirculationRule } from '@/types/library'

const RULE = {
  id: 'r1', member_category: 'student', loan_period_days: 14, max_copies: 3,
  max_renewals: 1, renewal_period_days: 14, fine_per_day_paise: 500, grace_days: 0,
  max_fine_per_loan_paise: 50000, block_threshold_paise: 10000, block_on_overdue: true,
  reservations_allowed: true, max_active_reservations: 2, reservation_hold_hours: 48,
} as CirculationRule

const ok = {
  member: { status: 'active' as const, valid_until: null },
  copy: { status: 'available' as const },
  rule: RULE,
  activeLoanCount: 0,
  overdueLoanCount: 0,
  balancePaise: 0,
  today: '2026-09-15',
}

describe('checkIssue', () => {
  it('lets a member in good standing borrow an available copy', () => {
    expect(checkIssue(ok)).toBeNull()
  })

  it('reports the first failure only, in the documented order', () => {
    // Suspended AND over the limit AND in dues — the desk sees the suspension,
    // because that is the one the librarian cannot wave through.
    const block = checkIssue({
      ...ok,
      member: { status: 'suspended', valid_until: null },
      activeLoanCount: 9,
      balancePaise: 99999,
    })
    expect(block?.code).toBe('MEMBER_SUSPENDED')
  })

  it('blocks a membership that has expired, by IST date', () => {
    expect(checkIssue({ ...ok, member: { status: 'active', valid_until: '2026-09-14' } })?.code)
      .toBe('MEMBER_EXPIRED')
    // Valid through the last day itself.
    expect(checkIssue({ ...ok, member: { status: 'active', valid_until: '2026-09-15' } }))
      .toBeNull()
  })

  it('blocks a copy that is not on the shelf', () => {
    expect(checkIssue({ ...ok, copy: { status: 'issued' } })?.code).toBe('COPY_NOT_AVAILABLE')
    expect(checkIssue({ ...ok, copy: { status: 'lost' } })?.code).toBe('COPY_NOT_AVAILABLE')
    expect(checkIssue({ ...ok, copy: null })?.code).toBe('COPY_NOT_FOUND')
  })

  // AT-07: three books out against max_copies = 3.
  it('blocks a fourth book when the category allows three', () => {
    const block = checkIssue({ ...ok, activeLoanCount: 3 })
    expect(block?.code).toBe('LIMIT_EXCEEDED')
    // ...and it is one the librarian may override with a typed reason.
    expect(OVERRIDABLE_ISSUE_BLOCKS).toContain(block!.code)
  })

  it('blocks while a book is overdue, unless the category says otherwise', () => {
    expect(checkIssue({ ...ok, overdueLoanCount: 1 })?.code).toBe('HAS_OVERDUE')

    const faculty = { ...RULE, block_on_overdue: false } as CirculationRule
    expect(checkIssue({ ...ok, rule: faculty, overdueLoanCount: 2 })).toBeNull()
  })

  it('blocks on dues above the threshold, and only above it', () => {
    expect(checkIssue({ ...ok, balancePaise: 10000 })).toBeNull()
    expect(checkIssue({ ...ok, balancePaise: 10001 })?.code).toBe('DUES_EXCEEDED')

    const uncapped = { ...RULE, block_threshold_paise: null } as CirculationRule
    expect(checkIssue({ ...ok, rule: uncapped, balancePaise: 999999 })).toBeNull()
  })

  it('never offers an override for a suspension or an unavailable copy', () => {
    expect(OVERRIDABLE_ISSUE_BLOCKS).not.toContain('MEMBER_SUSPENDED')
    expect(OVERRIDABLE_ISSUE_BLOCKS).not.toContain('COPY_NOT_AVAILABLE')
  })
})

describe('checkRenewal', () => {
  const base = {
    renewalCount: 0,
    maxRenewals: 1,
    dueDate: '2026-09-20',
    balancePaise: 0,
    blockThresholdPaise: 10000,
    today: '2026-09-15',
  }

  it('allows a first renewal on a book that is not yet due', () => {
    expect(checkRenewal(base)).toBeNull()
  })

  it('blocks once the renewal allowance is used up', () => {
    expect(checkRenewal({ ...base, renewalCount: 1 })?.code).toBe('MAX_RENEWALS_REACHED')
    expect(checkRenewal({ ...base, maxRenewals: 0 })?.code).toBe('MAX_RENEWALS_REACHED')
  })

  it('blocks an already-overdue book', () => {
    expect(checkRenewal({ ...base, dueDate: '2026-09-14' })?.code).toBe('ALREADY_OVERDUE')
  })

  it('blocks on dues above the threshold', () => {
    expect(checkRenewal({ ...base, balancePaise: 20000 })?.code).toBe('DUES_EXCEEDED')
    expect(checkRenewal({ ...base, balancePaise: 20000, blockThresholdPaise: null })).toBeNull()
  })
})
