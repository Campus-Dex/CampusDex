import { describe, it, expect } from 'vitest'
import { diffFields } from '@/lib/utils'

describe('diffFields', () => {
  it('records only the fields that actually changed', () => {
    const changes = diffFields(
      { full_name: 'Ana', department: 'DCS', year: 2 },
      { full_name: 'Ana Sharma', department: 'DCS' }
    )
    expect(changes).toEqual({
      full_name: { from: 'Ana', to: 'Ana Sharma' },
    })
  })

  it('ignores fields absent from `after` so callers can pass a partial update', () => {
    const changes = diffFields({ full_name: 'Ana', role: 'student' }, { full_name: 'Ana' })
    expect(changes).toEqual({})
  })

  it('treats a first-time value as a change from null', () => {
    expect(diffFields({}, { department: 'DCS' })).toEqual({
      department: { from: null, to: 'DCS' },
    })
  })

  it('handles a missing `before` (row created, not updated)', () => {
    expect(diffFields(null, { title: 'Hackathon' })).toEqual({
      title: { from: null, to: 'Hackathon' },
    })
  })

  it('normalises undefined and null to the same value so no phantom change is logged', () => {
    expect(diffFields({ bio: null }, { bio: undefined })).toEqual({})
  })

  it('compares arrays by value, not identity', () => {
    expect(diffFields({ skills: ['react', 'sql'] }, { skills: ['react', 'sql'] })).toEqual({})
  })

  it('still reports a genuinely changed array', () => {
    expect(diffFields({ skills: ['react'] }, { skills: ['react', 'sql'] })).toEqual({
      skills: { from: ['react'], to: ['react', 'sql'] },
    })
  })
})
