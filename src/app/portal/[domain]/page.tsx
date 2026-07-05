import Link from 'next/link'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import { resolveOrganization } from '@/actions/portal'
import { OrgPortal, type PortalRole } from './org-portal'

/**
 * Organization space. The `[domain]` param is the org key (slug/domain); the
 * `as` query is the role derived from the subdomain prefix on the entry page.
 * We resolve the org + its colleges here, then let the visitor pick a college
 * (students/faculty) or sign in directly (org admin).
 */
export default async function OrgPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ domain: string }>
  searchParams: Promise<{ as?: string }>
}) {
  const { domain } = await params
  const { as } = await searchParams
  const role: PortalRole = as === 'faculty' ? 'faculty' : as === 'org' ? 'org' : 'student'

  const org = await resolveOrganization(decodeURIComponent(domain))

  if (!org) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f8fc] text-gray-900 px-6">
        <div className="max-w-md w-full text-center space-y-4 rounded-2xl border border-gray-200 bg-white p-8">
          <AlertCircle className="w-10 h-10 mx-auto text-rose-500" />
          <h1 className="text-xl font-bold">Campus not found</h1>
          <p className="text-sm text-gray-500">
            We couldn’t find a campus for “{decodeURIComponent(domain)}”. Double-check the domain with your institution.
          </p>
          <Link href="/portal" className="inline-flex items-center gap-2 text-sm font-bold text-blue-600 hover:text-blue-500">
            <ArrowLeft size={14} /> Try another domain
          </Link>
        </div>
      </div>
    )
  }

  return (
    <OrgPortal
      role={role}
      org={{ id: org.id, name: org.name, slug: org.slug, logoUrl: org.logoUrl }}
      institutions={org.institutions}
    />
  )
}
