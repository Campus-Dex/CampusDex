import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { getCoordinatedCourses, listCourseResources } from '@/actions/gvac-faculty'
import { GvacBackButton } from '@/components/gvac/back-button'
import { BookOpen } from 'lucide-react'
import { FacultyResourcesClient } from './client'

export const dynamic = 'force-dynamic'

export default async function FacultyResourcesPage() {
  const courses = await getCoordinatedCourses()
  const initialResources = courses[0] ? await listCourseResources(courses[0].id) : []

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/faculty" label="Back to Faculty Portal" />}
      title="Resources"
      subtitle="Share slides, notes, recordings and links with your allocated students."
    >
      {courses.length === 0 ? (
        <Panel>
          <EmptyState
            icon={BookOpen}
            title="No courses assigned"
            description="You can upload resources once you are assigned as coordinator of a GVAC course."
          />
        </Panel>
      ) : (
        <FacultyResourcesClient courses={courses} initialResources={initialResources} />
      )}
    </DashboardContainer>
  )
}
