import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { getCoordinatedCourses } from '@/actions/gvac-faculty'
import { GvacBackButton } from '@/components/gvac/back-button'
import { BookOpen } from 'lucide-react'
import { FacultyAttendanceClient } from './client'

export const dynamic = 'force-dynamic'

export default async function FacultyAttendancePage() {
  const courses = await getCoordinatedCourses()

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/faculty" label="Back to Faculty Portal" />}
      title="Attendance"
      subtitle="Mark, edit and export session attendance for your GVAC courses."
    >
      {courses.length === 0 ? (
        <Panel>
          <EmptyState
            icon={BookOpen}
            title="No courses assigned"
            description="Attendance opens once you are assigned as coordinator of a GVAC course."
          />
        </Panel>
      ) : (
        <FacultyAttendanceClient courses={courses} />
      )}
    </DashboardContainer>
  )
}
