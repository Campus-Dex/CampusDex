import { describe, it, expect } from 'vitest'
import { reminderFor, reminderText, daysBetween } from '@/lib/library/reminders'
import { checkReservation } from '@/lib/library/preconditions'
import type { CirculationRule } from '@/types/library'

// The reminder cadence is the whole feature: the hourly cron asks this question
// 24 times a day and the answer has to be the same every time, and a nag that
// arrives daily forever gets the channel muted before the message that matters.
describe('reminderFor', () => {
  const today = '2026-09-15'

  it('warns the day before a book is due', () => {
    expect(reminderFor('2026-09-16', today)).toBe('due_soon')
  })

  it('warns on the due date itself', () => {
    expect(reminderFor('2026-09-15', today)).toBe('due_today')
  })

  it('stays silent on a book due next week', () => {
    expect(reminderFor('2026-09-22', today)).toBeNull()
  })

  it('nags on days 1, 3 and 7 of being late, then weekly', () => {
    expect(reminderFor('2026-09-14', today)).toBe('overdue') // 1 day
    expect(reminderFor('2026-09-12', today)).toBe('overdue') // 3 days
    expect(reminderFor('2026-09-08', today)).toBe('overdue') // 7 days
    expect(reminderFor('2026-09-01', today)).toBe('overdue') // 14 days
  })

  it('stays silent on the days in between', () => {
    expect(reminderFor('2026-09-13', today)).toBeNull() // 2 days
    expect(reminderFor('2026-09-11', today)).toBeNull() // 4 days
    expect(reminderFor('2026-09-06', today)).toBeNull() // 9 days
  })

  it('gives one answer per day, so the hourly cron cannot drift', () => {
    // Same inputs, same verdict — the dedupe in migration 192 relies on this.
    expect(reminderFor('2026-09-14', today)).toBe(reminderFor('2026-09-14', today))
  })
})

describe('daysBetween', () => {
  it('counts whole days across a month boundary', () => {
    expect(daysBetween('2026-08-30', '2026-09-02')).toBe(3)
  })
})

describe('reminderText', () => {
  it('quotes the fine only when there is one', () => {
    // A faculty member borrows at a 0 fine rate. Telling them they owe ₹0 is
    // noise; telling them they owe money would be wrong.
    expect(reminderText('overdue', 'Dune', '2026-09-01', 0).message).not.toMatch(/₹/)
    expect(reminderText('overdue', 'Dune', '2026-09-01', 1500).message).toContain('₹15')
  })

  it('never quotes a fine on a book that is not yet late', () => {
    expect(reminderText('due_soon', 'Dune', '2026-09-16', 0).message).not.toMatch(/₹/)
  })
})

// ---------------------------------------------------------------------------

const RULE: CirculationRule = {
  id: 'r1',
  member_category: 'student',
  loan_period_days: 14,
  max_copies: 3,
  max_renewals: 1,
  renewal_period_days: 14,
  fine_per_day_paise: 500,
  grace_days: 0,
  max_fine_per_loan_paise: 50000,
  block_threshold_paise: 10000,
  block_on_overdue: true,
  reservations_allowed: true,
  max_active_reservations: 2,
  reservation_hold_hours: 48,
}

const CTX = {
  member: { status: 'active' as const, valid_until: null },
  rule: RULE,
  activeReservationCount: 0,
  alreadyQueued: false,
  alreadyOnLoan: false,
  circulatingCopies: 4,
  balancePaise: 0,
  today: '2026-09-15',
}

describe('checkReservation', () => {
  it('lets an active member in good standing queue', () => {
    expect(checkReservation(CTX)).toBeNull()
  })

  it('refuses someone already holding the book', () => {
    // Otherwise one person holds a copy and blocks the next one at once.
    expect(checkReservation({ ...CTX, alreadyOnLoan: true })?.code).toBe('ALREADY_HOLDING')
  })

  it('refuses a second place in the same queue', () => {
    expect(checkReservation({ ...CTX, alreadyQueued: true })?.code).toBe('ALREADY_QUEUED')
  })

  it('refuses a title with no circulating copies', () => {
    // Every copy lost or withdrawn: the queue would be a promise nobody can keep.
    expect(checkReservation({ ...CTX, circulatingCopies: 0 })?.code).toBe('NOTHING_TO_QUEUE_FOR')
  })

  it('enforces the per-category hold limit', () => {
    expect(checkReservation({ ...CTX, activeReservationCount: 2 })?.code).toBe('RESERVATION_LIMIT')
  })

  it('refuses a category that cannot reserve at all', () => {
    expect(
      checkReservation({ ...CTX, rule: { ...RULE, reservations_allowed: false } })?.code,
    ).toBe('RESERVATIONS_DISABLED')
  })

  it('blocks on dues over the threshold, but not at it', () => {
    expect(checkReservation({ ...CTX, balancePaise: 10000 })).toBeNull()
    expect(checkReservation({ ...CTX, balancePaise: 10001 })?.code).toBe('DUES_EXCEEDED')
  })

  it('refuses a suspended member before anything else', () => {
    // Suspension is a disciplinary decision; it outranks every other check.
    const block = checkReservation({
      ...CTX,
      member: { status: 'suspended', valid_until: null },
      alreadyQueued: true,
    })
    expect(block?.code).toBe('MEMBER_SUSPENDED')
  })

  it('refuses an expired membership', () => {
    expect(
      checkReservation({ ...CTX, member: { status: 'active', valid_until: '2026-09-14' } })?.code,
    ).toBe('MEMBER_EXPIRED')
  })
})
