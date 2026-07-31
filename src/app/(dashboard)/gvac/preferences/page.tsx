import { redirect } from 'next/navigation'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { getStudentContext, listGvacCourses } from '@/actions/gvac'
import { GvacSetupNotice } from '@/components/gvac/setup-notice'
import { isGvacProvisioned } from '@/lib/gvac'
import { isAdmin, isFaculty } from '@/lib/roles'
import { GvacBackButton } from '@/components/gvac/back-button'
import { PreferencesClient } from './client'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function GvacPreferencesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()
  if (isAdmin(profile?.role)) redirect('/gvac/admin/requests')
  if (isFaculty(profile?.role)) redirect('/gvac/faculty')

  const [context, courses] = await Promise.all([getStudentContext(), listGvacCourses()])

  // No settings row means migration 150 has not been applied — every query
  // below would come back empty and the page would look broken instead.
  if (!isGvacProvisioned(context.settings)) {
    return (
      <DashboardContainer>
        <GvacBackButton href="/gvac" label="Back to GVAC" />
        <GvacSetupNotice />
      </DashboardContainer>
    )
  }

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
      title="Course Preferences"
    >
      <PreferencesClient context={context} courses={courses} />
    </DashboardContainer>
  )
}

