import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { getCoordinatedCourses } from '@/actions/gvac-faculty'
import { GvacBackButton } from '@/components/gvac/back-button'
import { BookOpen } from 'lucide-react'
import { FacultyReportsClient } from './client'

export const dynamic = 'force-dynamic'

export default async function FacultyReportsPage() {
  const courses = await getCoordinatedCourses()

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/faculty" label="Back to Faculty Portal" />}
      title="Reports"
      subtitle="Attendance analytics, roster exports and course completion for your courses."
    >
      {courses.length === 0 ? (
        <Panel>
          <EmptyState
            icon={BookOpen}
            title="No courses assigned"
            description="Reports become available once you coordinate a GVAC course."
          />
        </Panel>
      ) : (
        <FacultyReportsClient courses={courses} />
      )}
    </DashboardContainer>
  )
}
