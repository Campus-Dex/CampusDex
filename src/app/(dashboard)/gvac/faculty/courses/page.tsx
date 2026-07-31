import Link from 'next/link'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { CourseStatusBadge, SeatMeter } from '@/components/gvac/badges'
import { getCoordinatedCourses } from '@/actions/gvac-faculty'
import { GvacBackButton } from '@/components/gvac/back-button'
import { Award, BookOpen, ClipboardCheck, FolderOpen } from 'lucide-react'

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
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {courses.map((course, index) => (
            <div
              key={course.id}
              className="glass rounded-2xl p-5 border border-[hsl(var(--border)/0.6)] shadow-sm flex flex-col justify-between gap-4 animate-fade-in"
              style={{ animationDelay: `${index * 0.05}s` }}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-blue-500/10 text-blue-500 text-[10px] font-bold uppercase tracking-wider">
                    {course.code}
                  </span>
                  <CourseStatusBadge status={course.status} />
                </div>

                <div>
                  <h3 className="text-base font-bold tracking-tight text-[hsl(var(--foreground))] line-clamp-1">
                    {course.title}
                  </h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2">
                    {course.short_description || course.description || 'No description provided.'}
                  </p>
                </div>

                <div className="flex items-center gap-3 text-xs font-semibold text-[hsl(var(--muted-foreground))] pt-2 border-t border-[hsl(var(--border)/0.3)]">
                  <span>{course.duration_weeks} Weeks</span>
                  {course.department && <span>· {course.department}</span>}
                  {course.category && <span>· {course.category}</span>}
                </div>

                <SeatMeter course={course} />
              </div>

              {/* Integrated Card Action Footer */}
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[hsl(var(--border)/0.4)]">
                <Link
                  href="/gvac/faculty/attendance"
                  className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl bg-[hsl(var(--muted)/0.5)] text-xs font-bold text-[hsl(var(--foreground))] hover:bg-blue-500/10 hover:text-blue-500 transition-all text-center"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 text-blue-500" />
                  <span>Attendance</span>
                </Link>
                <Link
                  href="/gvac/faculty/resources"
                  className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl bg-[hsl(var(--muted)/0.5)] text-xs font-bold text-[hsl(var(--foreground))] hover:bg-blue-500/10 hover:text-blue-500 transition-all text-center"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-blue-500" />
                  <span>Resources</span>
                </Link>
                <Link
                  href="/gvac/faculty/certificates"
                  className="flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl bg-[hsl(var(--muted)/0.5)] text-xs font-bold text-[hsl(var(--foreground))] hover:bg-blue-500/10 hover:text-blue-500 transition-all text-center"
                >
                  <Award className="w-3.5 h-3.5 text-blue-500" />
                  <span>Certificates</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardContainer>
  )
}
