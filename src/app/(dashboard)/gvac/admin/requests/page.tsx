import { DashboardContainer } from '@/components/ui/dashboard-container'
import { listAdminCourses, listPreferenceRequests } from '@/actions/gvac-admin'
import { getGvacSettings } from '@/actions/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { AdminRequestsClient } from './client'

export const dynamic = 'force-dynamic'

export default async function AdminRequestsPage() {
  const [page, courses, settings] = await Promise.all([
    listPreferenceRequests({ page: 1, pageSize: 15 }),
    listAdminCourses(),
    getGvacSettings(),
  ])

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="Preference Requests"
      subtitle="Review submitted preferences and allocate seats manually. Auto-allocation is available for whoever is left."
    >
      <AdminRequestsClient
        initialPage={page}
        courses={courses}
        autoAllocationEnabled={settings?.allow_auto_allocation !== false}
      />
    </DashboardContainer>
  )
}

