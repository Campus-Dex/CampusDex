import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cn, formatRelativeTime, generateUsername, getInitials } from '@/lib/utils'

describe('cn', () => {
  it('merges conflicting tailwind classes, last one wins', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4')
  })

  it('handles conditional classes', () => {
    expect(cn('base', false && 'hidden', 'extra')).toBe('base extra')
  })
})

describe('formatRelativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-10T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns "just now" for under a minute', () => {
    expect(formatRelativeTime('2026-07-10T11:59:30Z')).toBe('just now')
  })

  it('returns minutes, hours and days', () => {
    expect(formatRelativeTime('2026-07-10T11:45:00Z')).toBe('15m ago')
    expect(formatRelativeTime('2026-07-10T09:00:00Z')).toBe('3h ago')
    expect(formatRelativeTime('2026-07-08T12:00:00Z')).toBe('2d ago')
  })

  it('falls back to a short date beyond a week', () => {
    expect(formatRelativeTime('2026-06-01T12:00:00Z')).toBe('Jun 1')
  })
})

describe('generateUsername', () => {
  it('lowercases, strips specials, joins with underscores, appends a suffix', () => {
    const username = generateUsername("Ragha V. O'Neil")
    expect(username).toMatch(/^ragha_v_oneil_[a-z0-9]{1,4}$/)
  })

  it('produces different suffixes across calls (collision resistance)', () => {
    const a = generateUsername('Same Name')
    const b = generateUsername('Same Name')
    // Random 4-char suffix: overwhelmingly likely to differ.
    expect(a).not.toBe(b)
  })
})

describe('getInitials', () => {
  it('takes the first letters of the first two words, uppercased', () => {
    expect(getInitials('Ragha Vender')).toBe('RV')
    expect(getInitials('single')).toBe('S')
    expect(getInitials('three word name')).toBe('TW')
  })
})
