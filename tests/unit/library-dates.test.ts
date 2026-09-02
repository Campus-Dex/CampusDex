import { describe, it, expect, vi, afterEach } from 'vitest'
import { istToday, istDateOf, addDays, nextOpenDay, chargeableDays } from '@/lib/library/dates'

// Every day-boundary decision in the library — due dates, overdue counts, fine
// accrual — comes from this module. A book handed back at 19:30 UTC is already
// tomorrow in Kolkata, and getting that wrong charges (or forgives) a day.
describe('istDateOf', () => {
  // AT-18. This is the whole reason the module exists rather than inlining
  // toISOString().slice(0, 10) at each call site.
  it('reads a late-evening UTC timestamp as the next IST day', () => {
    expect(istDateOf('2026-09-15T19:30:00Z')).toBe('2026-09-16')
  })

  it('keeps a timestamp that is the same day in both zones', () => {
    expect(istDateOf('2026-09-15T06:00:00Z')).toBe('2026-09-15')
  })

  it('treats 18:30Z as the exact IST midnight boundary', () => {
    expect(istDateOf('2026-09-15T18:29:59Z')).toBe('2026-09-15')
    expect(istDateOf('2026-09-15T18:30:00Z')).toBe('2026-09-16')
  })
})

describe('istToday', () => {
  afterEach(() => vi.useRealTimers())

  it('is the Kolkata date, not the UTC one', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-15T19:30:00Z'))
    expect(istToday()).toBe('2026-09-16')
  })
})

describe('addDays', () => {
  it('adds whole calendar days across months and leap days', () => {
    expect(addDays('2026-09-01', 14)).toBe('2026-09-15')
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(addDays('2028-02-27', 3)).toBe('2028-03-01')
  })

  it('does not drift a day in a non-UTC timezone', () => {
    process.env.TZ = 'Asia/Kolkata'
    expect(addDays('2026-01-10', 0)).toBe('2026-01-10')
  })
})

describe('nextOpenDay', () => {
  it('leaves a due date that lands on an open day alone', () => {
    expect(nextOpenDay('2026-09-15', new Set())).toBe('2026-09-15')
  })

  it('rolls forward past a run of closure days', () => {
    const closures = new Set(['2026-09-15', '2026-09-16'])
    expect(nextOpenDay('2026-09-15', closures)).toBe('2026-09-17')
  })
})

describe('chargeableDays', () => {
  // AT-01. Off-by-one here is the most common bug in library software.
  it('is zero on the due date itself', () => {
    expect(chargeableDays('2026-09-15', 0, '2026-09-15', new Set())).toBe(0)
  })

  it('is zero when the book comes back early', () => {
    expect(chargeableDays('2026-09-15', 0, '2026-09-10', new Set())).toBe(0)
  })

  // AT-02: issued 2026-09-01 for 14 days, returned 2026-09-20.
  it('counts each day after the due date', () => {
    expect(chargeableDays('2026-09-15', 0, '2026-09-20', new Set())).toBe(5)
  })

  // AT-03: same loan, with 17th and 18th registered as closures.
  it('excludes closure days', () => {
    const closures = new Set(['2026-09-17', '2026-09-18'])
    expect(chargeableDays('2026-09-15', 0, '2026-09-20', closures)).toBe(3)
  })

  it('starts counting only after the grace period', () => {
    expect(chargeableDays('2026-09-15', 3, '2026-09-18', new Set())).toBe(0)
    expect(chargeableDays('2026-09-15', 3, '2026-09-20', new Set())).toBe(2)
  })

  it('ignores closures that fall before the due date', () => {
    const closures = new Set(['2026-09-10', '2026-09-14'])
    expect(chargeableDays('2026-09-15', 0, '2026-09-18', closures)).toBe(3)
  })
})
