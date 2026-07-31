import { DashboardContainer } from '@/components/ui/dashboard-container'
import { listAdminCourses, listAllocations } from '@/actions/gvac-admin'
import { GvacBackButton } from '@/components/gvac/back-button'
import { AdminAllocationsClient } from './client'

export const dynamic = 'force-dynamic'

export default async function AdminAllocationsPage() {
  const [allocations, courses] = await Promise.all([listAllocations(), listAdminCourses()])

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="Allocations"
      subtitle="Every allocated, waitlisted and completed student across all GVAC courses."
    >
      <AdminAllocationsClient initialAllocations={allocations} courses={courses} />
    </DashboardContainer>
  )
}

