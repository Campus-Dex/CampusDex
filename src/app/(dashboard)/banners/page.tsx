import { redirect } from 'next/navigation'
import { getSessionProfile } from '@/lib/auth'
import { canCreateBanners } from '@/lib/roles'
import { BannersTab } from '@/components/admin/banners-tab'
import { DashboardContainer } from '@/components/ui/dashboard-container'

export const dynamic = 'force-dynamic'

/**
 * Faculty-facing banner manager. Admins already reach the same component from
 * the Banners tab of /admin; this route is what a granted faculty account uses.
 * `fetchAdminBanners` scopes the list to the caller's own banners for them.
 */
export default async function BannersPage() {
  const profile = await getSessionProfile()
  if (!canCreateBanners(profile)) redirect('/feed')

  return (
    <DashboardContainer>
      <BannersTab />
    </DashboardContainer>
  )
}
