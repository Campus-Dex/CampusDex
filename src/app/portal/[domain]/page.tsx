import { resolveOrganization } from '@/actions/portal'
import { getInstitutionBySlug } from '@/actions/tenancy-resolver'
import { OrgPortal, type PortalRole } from './org-portal'
import { TenantNotFound } from '@/components/tenant/tenant-not-found'
import { TenantBrandingProvider } from '@/components/tenant/tenant-branding-provider'

export const revalidate = 60

export default async function OrgPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string }>
  searchParams: Promise<{ as?: string }>
}) {
  const { domain } = await params
  const { as } = await searchParams
  const decodedDomain = decodeURIComponent(domain)
  const role: PortalRole = as === 'faculty' ? 'faculty' : as === 'org' ? 'org' : 'student'

  const [org, tenantInstitution] = await Promise.all([
    resolveOrganization(decodedDomain),
    getInstitutionBySlug(decodedDomain),
  ])

  if (!org) {
    return <TenantNotFound slug={decodedDomain} />
  }

  return (
    <TenantBrandingProvider institution={tenantInstitution} tenantSlug={decodedDomain}>
      <OrgPortal
        role={role}
        org={{ id: org.id, name: org.name, slug: org.slug, logoUrl: org.logoUrl }}
        institutions={org.institutions}
      />
    </TenantBrandingProvider>
  )
}
