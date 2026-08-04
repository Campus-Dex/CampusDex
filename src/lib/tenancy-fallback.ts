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
    id: 'inst-ge-001',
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
    organizationId: 'org-ge-001',
    orgName: 'Gateway Education Group',
    orgSlug: 'ge'
  },
  {
    id: 'inst-dcrust-002',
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
    organizationId: 'org-dcrust-002',
    orgName: 'DCRUST University',
    orgSlug: 'dcrust'
  },
  {
    id: 'inst-iitd-003',
    name: 'Indian Institute of Technology Delhi (IIT Delhi)',
    code: 'IITD',
    slug: 'iitd',
    logoUrl: 'https://images.unsplash.com/photo-1541339907198-e08756dedf3f?auto=format&fit=crop&w=200&q=80',
    coverImage: 'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1200&q=80',
    primaryColor: '#dc2626',
    secondaryColor: '#b91c1c',
    website: 'https://home.iitd.ac.in',
    email: 'info@iitd.ac.in',
    phone: '+91-11-26597135',
    city: 'New Delhi',
    state: 'Delhi',
    verified: true,
    organizationId: 'org-iitd-003',
    orgName: 'IIT Delhi',
    orgSlug: 'iitd'
  },
  {
    id: 'inst-demo-004',
    name: 'Demo University',
    code: 'DEMO',
    slug: 'demo',
    logoUrl: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=200&q=80',
    coverImage: 'https://images.unsplash.com/photo-1592280771190-3e2e4d571952?auto=format&fit=crop&w=1200&q=80',
    primaryColor: '#7c3aed',
    secondaryColor: '#6d28d9',
    website: 'https://demo.campusdex.com',
    email: 'demo@campusdex.com',
    phone: '+1-800-CAMPUS',
    city: 'Online',
    state: 'Global',
    verified: true,
    organizationId: 'org-demo-004',
    orgName: 'Demo University',
    orgSlug: 'demo'
  }
]
