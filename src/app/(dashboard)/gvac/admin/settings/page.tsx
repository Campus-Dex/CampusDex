import { DashboardContainer } from '@/components/ui/dashboard-container'
import { getGvacSettings } from '@/actions/gvac'
import { getAdminStats } from '@/actions/gvac-admin'
import { GvacBackButton } from '@/components/gvac/back-button'
import { AdminSettingsClient } from './client'

export const dynamic = 'force-dynamic'

export default async function AdminSettingsPage() {
  const [settings, stats] = await Promise.all([getGvacSettings(), getAdminStats()])

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="Settings"
      subtitle="Control the preference window, submission rules and programme-wide announcements."
    >
      <AdminSettingsClient settings={settings} stats={stats} />
    </DashboardContainer>
  )
}

