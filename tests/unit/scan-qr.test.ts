import { describe, it, expect } from 'vitest'

// Mirrors readScannedUserId in events/[id]/manage/page.tsx
function readScannedUserId(text: string, eventId: string): string | null {
  let payload: any
  try {
    payload = JSON.parse(text)
  } catch {
    return null
  }
  if (payload?.eventId && payload.eventId !== eventId) return null
  return payload?.userId || (payload?.type === 'CAMPUS_ID' ? payload.id : null) || null
}

describe('readScannedUserId', () => {
  const ev = 'evt-1'
  it('accepts the event ticket QR', () => {
    expect(readScannedUserId(JSON.stringify({ eventId: ev, userId: 'u1' }), ev)).toBe('u1')
  })
  it('accepts the Digital ID card QR', () => {
    expect(readScannedUserId(JSON.stringify({ type: 'CAMPUS_ID', id: 'u1', roll_no: '22X' }), ev)).toBe('u1')
  })
  it('rejects a ticket for another event', () => {
    expect(readScannedUserId(JSON.stringify({ eventId: 'evt-2', userId: 'u1' }), ev)).toBeNull()
  })
  it('rejects non-JSON and unrelated QRs', () => {
    expect(readScannedUserId('https://example.com', ev)).toBeNull()
    expect(readScannedUserId(JSON.stringify({ eventId: ev, userId: null }), ev)).toBeNull()
  })
})
