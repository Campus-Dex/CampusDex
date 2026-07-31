import Link from 'next/link'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { CourseCard } from '@/components/gvac/course-card'
import { getCoordinatedCourses } from '@/actions/gvac-faculty'
import { GvacBackButton } from '@/components/gvac/back-button'
import { BookOpen } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function FacultyCoursesPage() {
  const courses = await getCoordinatedCourses()

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/faculty" label="Back to Faculty Portal" />}
      title="My Courses"
      subtitle="GVAC courses where you are the assigned faculty coordinator."
    >
      {courses.length === 0 ? (
        <Panel>
          <EmptyState
            icon={BookOpen}
            title="No courses assigned"
            description="The GVAC office has not assigned you as coordinator for any course. Contact the administration if this looks wrong."
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {courses.map((course, index) => (
            <div key={course.id} className="flex flex-col gap-2">
              <CourseCard course={course} index={index} showStatus />
              <div className="grid grid-cols-3 gap-2">
                <Link
                  href="/gvac/faculty/attendance"
                  className="text-center text-[11px] font-bold py-2 rounded-xl bg-[hsl(var(--muted)/0.6)] hover:bg-blue-500/10 hover:text-blue-500 transition-colors"
                >
                  Attendance
                </Link>
                <Link
                  href="/gvac/faculty/resources"
                  className="text-center text-[11px] font-bold py-2 rounded-xl bg-[hsl(var(--muted)/0.6)] hover:bg-blue-500/10 hover:text-blue-500 transition-colors"
                >
                  Resources
                </Link>
                <Link
                  href="/gvac/faculty/certificates"
                  className="text-center text-[11px] font-bold py-2 rounded-xl bg-[hsl(var(--muted)/0.6)] hover:bg-blue-500/10 hover:text-blue-500 transition-colors"
                >
                  Certificates
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardContainer>
  )
}
