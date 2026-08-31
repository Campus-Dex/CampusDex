import { describe, it, expect } from 'vitest'

// Mirrors readScannedUserId in events/[id]/manage/page.tsx
function readScannedUserId(text: string, eventId: string): { userId: string } | { reason: string } {
  let payload: any
  try {
    payload = JSON.parse(text)
  } catch {
    return { reason: `Not a CampusDex QR (read: "${text.slice(0, 40)}")` }
  }
  if (payload?.eventId && payload.eventId !== eventId) {
    return { reason: 'That ticket is for a different event.' }
  }
  const userId = payload?.userId || (payload?.type === 'CAMPUS_ID' ? payload.id : null)
  if (!userId) {
    return { reason: 'Ticket has no user ID — ask them to reload the ticket and try again.' }
  }
  return { userId }
}

describe('readScannedUserId', () => {
  const ev = 'evt-1'
  it('accepts the event ticket QR', () => {
    expect(readScannedUserId(JSON.stringify({ eventId: ev, userId: 'u1' }), ev)).toEqual({ userId: 'u1' })
  })
  it('accepts the Digital ID card QR', () => {
    expect(readScannedUserId(JSON.stringify({ type: 'CAMPUS_ID', id: 'u1', roll_no: '22X' }), ev)).toEqual({ userId: 'u1' })
  })
  it('names the wrong-event case', () => {
    const r = readScannedUserId(JSON.stringify({ eventId: 'evt-2', userId: 'u1' }), ev) as any
    expect(r.reason).toMatch(/different event/)
  })
  it('names a ticket rendered before the session loaded', () => {
    const r = readScannedUserId(JSON.stringify({ eventId: ev, userId: null }), ev) as any
    expect(r.reason).toMatch(/no user ID/)
  })
  it('echoes what it actually read for a foreign QR', () => {
    const r = readScannedUserId('https://example.com/x', ev) as any
    expect(r.reason).toContain('https://example.com/x')
  })
})

// Mirrors DB_NOISE in events/[id]/manage/page.tsx
const DB_NOISE = /row-level security|violates|duplicate key|permission denied|relation "|column "/i

describe('DB_NOISE', () => {
  it('catches raw Postgres errors so the gate sees an actionable message', () => {
    expect(DB_NOISE.test('new row violates row-level security policy for table "event_daily_attendance"')).toBe(true)
    expect(DB_NOISE.test('duplicate key value violates unique constraint')).toBe(true)
  })
  it('leaves human-written errors alone', () => {
    expect(DB_NOISE.test('Already checked in for today!')).toBe(false)
    expect(DB_NOISE.test('Cannot check out before checking in!')).toBe(false)
    expect(DB_NOISE.test('Check-out is not required for Check-In Only events.')).toBe(false)
  })
})
