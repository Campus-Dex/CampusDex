import { describe, it, expect } from 'vitest'
import { getMissingProfileFields } from '@/lib/profile-completion'

const complete = {
  role: 'student' as const,
  department: 'CSE',
  roll_no: 'GE/2023/101',
  batch: '2023-2027',
  phone: '9876543210',
  year: 3,
}

describe('getMissingProfileFields', () => {
  it('returns nothing for a complete student', () => {
    expect(getMissingProfileFields(complete)).toEqual([])
  })

  it('flags each blank field', () => {
    const keys = getMissingProfileFields({ role: 'student' }).map(f => f.key)
    expect(keys).toEqual(['department', 'roll_no', 'batch', 'mobile'])
  })

  it('treats whitespace as blank', () => {
    const keys = getMissingProfileFields({ ...complete, department: '   ' }).map(f => f.key)
    expect(keys).toEqual(['department'])
  })

  it('rejects a fresher roll number in the wrong format', () => {
    const fresher = { ...complete, year: 1, batch: '2026-2030', roll_no: '12345' }
    expect(getMissingProfileFields(fresher).map(f => f.key)).toEqual(['roll_no'])
    expect(getMissingProfileFields({ ...fresher, roll_no: 'GE/2026/007' })).toEqual([])
  })

  it('skips student-only fields for faculty', () => {
    const keys = getMissingProfileFields({ role: 'faculty', department: 'CSE' }).map(f => f.key)
    expect(keys).toEqual(['mobile'])
  })

  it('never blocks admins, or a null profile', () => {
    expect(getMissingProfileFields({ role: 'admin' })).toEqual([])
    expect(getMissingProfileFields(null)).toEqual([])
  })
})
