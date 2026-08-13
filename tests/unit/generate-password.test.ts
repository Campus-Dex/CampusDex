import { describe, it, expect } from 'vitest'
import { generatePassword } from '@/components/admin/create-user-tab'
import { evaluatePasswordStrength } from '@/lib/password-validator'

describe('admin generated passwords', () => {
  it('always satisfy every password rule the server enforces', () => {
    // Random output — run it enough times to catch a class that only sometimes appears.
    for (let i = 0; i < 200; i++) {
      const pw = generatePassword()
      const result = evaluatePasswordStrength(pw)
      expect(result.isStrong, `weak password generated: ${pw} (missing ${result.failedRules.join(', ')})`).toBe(true)
    }
  })
})
