import { describe, it, expect } from 'vitest'
import { isStaleDeploymentError, recoverFromStaleDeployment } from '@/lib/stale-deploy'

// Recovery hinges on matching Next.js's wording. If Next rephrases these, the
// match silently stops firing and stale tabs go back to breaking with no signal
// — so pin the exact strings we have actually observed or that Next documents.
describe('isStaleDeploymentError', () => {
  const stale = [
    // Verbatim from a real student report.
    'Server Action "40df75151c6a83355d2acec6af85dbe7b5aa82f7fd" was not found on the server.',
    // Wordings documented at nextjs.org/docs/messages/failed-to-find-server-action
    'Failed to find Server Action "abc123". This request might be from an older or newer deployment.',
    'Server Reference ID did not match the expected format',
  ]

  it.each(stale)('matches: %s', (message) => {
    expect(isStaleDeploymentError(new Error(message))).toBe(true)
  })

  const unrelated = [
    'Worker exceeded resource limits',
    'Failed to fetch',
    'Invalid login credentials',
    'NEXT_REDIRECT',
    '',
  ]

  it.each(unrelated)('does not match: %s', (message) => {
    expect(isStaleDeploymentError(new Error(message))).toBe(false)
  })

  it('tolerates non-Error values without throwing', () => {
    expect(isStaleDeploymentError(null)).toBe(false)
    expect(isStaleDeploymentError(undefined)).toBe(false)
    expect(isStaleDeploymentError('Server Action "x" was not found on the server.')).toBe(true)
  })
})

describe('recoverFromStaleDeployment', () => {
  it('is a no-op on the server rather than throwing on missing window', () => {
    expect(recoverFromStaleDeployment()).toBe(false)
  })
})
