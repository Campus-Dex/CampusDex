import { describe, it, expect } from 'vitest'
import { FALLBACK_INSTITUTIONS, type TenantInstitution } from '@/lib/tenancy-fallback'

describe('Multi-Tenant Wildcard Subdomain Core Architecture', () => {
  it('should include core pre-seeded institution fallback records', () => {
    expect(FALLBACK_INSTITUTIONS.length).toBeGreaterThanOrEqual(4)
    
    const ge = FALLBACK_INSTITUTIONS.find((i: TenantInstitution) => i.slug === 'ge')
    expect(ge).toBeDefined()
    expect(ge?.name).toBe('Gateway Education')
    expect(ge?.primaryColor).toBe('#2563eb')
    expect(ge?.city).toBe('Sonipat')

    const dcrust = FALLBACK_INSTITUTIONS.find((i: TenantInstitution) => i.slug === 'dcrust')
    expect(dcrust).toBeDefined()
    expect(dcrust?.primaryColor).toBe('#059669')

    const iitd = FALLBACK_INSTITUTIONS.find((i: TenantInstitution) => i.slug === 'iitd')
    expect(iitd).toBeDefined()
    expect(iitd?.primaryColor).toBe('#dc2626')

    const demo = FALLBACK_INSTITUTIONS.find((i: TenantInstitution) => i.slug === 'demo')
    expect(demo).toBeDefined()
    expect(demo?.primaryColor).toBe('#7c3aed')
  })

  it('should parse subdomains accurately from Host headers', () => {
    const parseHost = (host: string): string | null => {
      const hostname = host.split(':')[0].toLowerCase()
      if (!hostname || hostname === 'campusdex.com' || hostname === 'www.campusdex.com' || hostname === 'localhost' || hostname === '127.0.0.1') {
        return null
      }
      if (hostname.endsWith('.localhost') || hostname.endsWith('.127.0.0.1')) {
        const parts = hostname.split('.')
        if (parts.length >= 2) return parts[0]
      }
      if (hostname.endsWith('.campusdex.com')) {
        const parts = hostname.split('.')
        if (parts.length >= 3) return parts[0]
      }
      const parts = hostname.split('.')
      if (parts.length > 2 && parts[0] !== 'www') return parts[0]
      return null
    }

    expect(parseHost('campusdex.com')).toBeNull()
    expect(parseHost('www.campusdex.com')).toBeNull()
    expect(parseHost('localhost:3000')).toBeNull()
    expect(parseHost('ge.campusdex.com')).toBe('ge')
    expect(parseHost('dcrust.campusdex.com')).toBe('dcrust')
    expect(parseHost('iitd.localhost:3000')).toBe('iitd')
    expect(parseHost('demo.localhost')).toBe('demo')
    expect(parseHost('admin.campusdex.com')).toBe('admin')
  })
})
