export interface TenantInstitution {
  id: string
  name: string
  code: string
  slug: string
  logoUrl: string | null
  coverImage: string | null
  primaryColor: string
  secondaryColor: string
  website: string | null
  email: string | null
  phone: string | null
  city: string | null
  state: string | null
  verified: boolean
  organizationId: string
  orgName: string
  orgSlug: string
}

export interface MinimalInstitution {
  id: string
  name: string
  code: string
  slug: string
  logoUrl: string | null
  primaryColor: string
  secondaryColor: string
  city: string | null
  state: string | null
  verified: boolean
}

// Default fallback institutions to guarantee immediate UX responsiveness
export const FALLBACK_INSTITUTIONS: TenantInstitution[] = [
  {
    id: 'e3b57ee2-ee31-4bec-b8e9-73192c44cc06',
    name: 'Gateway Education',
    code: 'GE',
    slug: 'ge',
    logoUrl: '/gateway-logo.png',
    coverImage: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=1200&q=80',
    primaryColor: '#2563eb',
    secondaryColor: '#1d4ed8',
    website: 'https://gateway.edu.in',
    email: 'info@gateway.edu.in',
    phone: '+91-9654123456',
    city: 'Sonipat',
    state: 'Haryana',
    verified: true,
    organizationId: 'f3501e9a-caaa-46e4-8f14-80242c2e7a54',
    orgName: 'Gateway Education Group',
    orgSlug: 'ge'
  },
  {
    id: '7002407a-3a87-4cb0-a2d4-37e7e28f7c82',
    name: 'Deenbandhu Chhotu Ram University (DCRUST)',
    code: 'DCRUST',
    slug: 'dcrust',
    logoUrl: 'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?auto=format&fit=crop&w=200&q=80',
    coverImage: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1200&q=80',
    primaryColor: '#059669',
    secondaryColor: '#047857',
    website: 'https://dcrustm.ac.in',
    email: 'registrar@dcrustm.ac.in',
    phone: '+91-130-2484005',
    city: 'Murthal',
    state: 'Haryana',
    verified: true,
    organizationId: 'f3501e9a-caaa-46e4-8f14-80242c2e7a54',
    orgName: 'DCRUST University',
    orgSlug: 'dcrust'
  }
]
