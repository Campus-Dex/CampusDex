import { describe, it, expect, vi, afterEach } from 'vitest'
import { libraryFine, addDays } from '@/lib/constants'

// The only non-trivial logic in the library feature: everything else is CRUD.
// Fines are never stored, so this function IS the amount a student is charged.
describe('libraryFine', () => {
  afterEach(() => vi.useRealTimers())

  it('is zero on the due date itself', () => {
    expect(libraryFine('2026-01-10', '2026-01-10', 5)).toBe(0)
  })

  it('is zero when returned early', () => {
    expect(libraryFine('2026-01-10', '2026-01-04', 5)).toBe(0)
  })

  it('charges the rate for each day past due', () => {
    expect(libraryFine('2026-01-10', '2026-01-13', 5)).toBe(15)
    expect(libraryFine('2026-01-10', '2026-01-13', 2.5)).toBe(7.5)
  })

  it('accrues against today while the book is still out', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-14T00:00:00Z'))
    expect(libraryFine('2026-01-10', null, 5)).toBe(20)

    // ...and keeps growing the longer it is held.
    vi.setSystemTime(new Date('2026-01-20T00:00:00Z'))
    expect(libraryFine('2026-01-10', null, 5)).toBe(50)
  })

  it('does not charge a book that is still within its loan', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-05T00:00:00Z'))
    expect(libraryFine('2026-01-10', null, 5)).toBe(0)
  })

  it('freezes once returned, however long ago that was', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-01T00:00:00Z'))
    expect(libraryFine('2026-01-10', '2026-01-13', 5)).toBe(15)
  })
})

describe('addDays', () => {
  it('adds the loan length to the chosen issue date', () => {
    expect(addDays('2026-01-10', 14)).toBe('2026-01-24')
  })

  it('rolls over months and leap days', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(addDays('2028-02-27', 3)).toBe('2028-03-01')
  })

  it('does not drift a day in a non-UTC timezone', () => {
    process.env.TZ = 'Asia/Kolkata'
    expect(addDays('2026-01-10', 0)).toBe('2026-01-10')
  })
})
