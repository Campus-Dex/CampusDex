import { DashboardContainer } from '@/components/ui/dashboard-container'
import { ResourceList } from '@/components/academics/resource-list'
import { fetchResources } from '@/actions/academics'
import { getSessionProfile } from '@/lib/auth'

export default async function AcademicsPyqsPage() {
  const [{ resources }, profile] = await Promise.all([fetchResources('pyq'), getSessionProfile()])
  return (
    <DashboardContainer title="Previous Year Questions">
      <ResourceList
        resources={resources}
        myCourse={(profile as any)?.course ?? null}
        searchPlaceholder="Search by subject or paper name"
        emptyText="Previous year question papers will show up here once an admin uploads them."
      />
    </DashboardContainer>
  )
}
