import { DashboardContainer } from '@/components/ui/dashboard-container'
import { getGvacReports } from '@/actions/gvac-admin'
import { GvacBackButton } from '@/components/gvac/back-button'
import { AdminReportsClient } from './client'

export const dynamic = 'force-dynamic'

export default async function AdminReportsPage() {
  const reports = await getGvacReports()

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="Reports"
      subtitle="Allocation, seat utilisation, attendance and departmental participation across the GVAC programme."
    >
      <AdminReportsClient reports={reports} />
    </DashboardContainer>
  )
}

