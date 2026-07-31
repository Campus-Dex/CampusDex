import Link from 'next/link'
import { redirect } from 'next/navigation'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { ResourceList } from '@/components/gvac/resource-list'
import { getMyResources } from '@/actions/gvac'
import { isAdmin, isFaculty } from '@/lib/roles'
import { GvacBackButton } from '@/components/gvac/back-button'
import { Lock } from 'lucide-react'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function StudentResourcesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()
  if (isAdmin(profile?.role)) redirect('/gvac/admin/courses')
  if (isFaculty(profile?.role)) redirect('/gvac/faculty/resources')

  const { course, resources } = await getMyResources()

  if (!course) {
    return (
      <DashboardContainer
        backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
        title="Resources"
        subtitle="Study material shared by your faculty coordinator."
      >
        <Panel>
          <EmptyState
            icon={Lock}
            title="Resources are not available yet"
            description="Course material unlocks once a course has been allocated to you."
            action={
              <Link
                href="/gvac/preferences"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 transition-colors"
              >
                Go to Preferences
              </Link>
            }
          />
        </Panel>
      </DashboardContainer>
    )
  }

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
      title="Resources"
      subtitle={`${course.title} · ${resources.length} item${resources.length === 1 ? '' : 's'} shared by ${course.coordinator?.full_name ?? 'your coordinator'}`}
    >
      <ResourceList resources={resources} />
    </DashboardContainer>
  )
}
