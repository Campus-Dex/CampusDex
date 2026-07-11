import { describe, it, expect } from 'vitest'
import { SECURITY_HEADERS, applySecurityHeaders } from '@/lib/security/headers'

describe('applySecurityHeaders', () => {
  it('sets every OWASP header on the response headers', () => {
    const headers = new Headers()
    applySecurityHeaders(headers)

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(headers.get(name)).toBe(value)
    }
  })

  it('includes the core protections', () => {
    expect(SECURITY_HEADERS['X-Content-Type-Options']).toBe('nosniff')
    expect(SECURITY_HEADERS['X-Frame-Options']).toBe('SAMEORIGIN')
    expect(SECURITY_HEADERS['Referrer-Policy']).toBeTruthy()
    expect(SECURITY_HEADERS['Strict-Transport-Security']).toContain('max-age=')
  })

  it('allows camera for the QR scanner but blocks mic and geolocation', () => {
    const policy = SECURITY_HEADERS['Permissions-Policy']
    expect(policy).toContain('camera=(self)')
    expect(policy).toContain('microphone=()')
    expect(policy).toContain('geolocation=()')
  })

  it('overwrites pre-existing weaker values', () => {
    const headers = new Headers({ 'X-Frame-Options': 'ALLOWALL' })
    applySecurityHeaders(headers)
    expect(headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
  })
})
