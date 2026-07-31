import Link from 'next/link'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { CourseStatusBadge, SeatMeter } from '@/components/gvac/badges'
import { getGvacReports, listAdminCourses, listFacultyOptions } from '@/actions/gvac-admin'
import { attendanceTone } from '@/lib/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { cn } from '@/lib/utils'
import { GraduationCap, Users } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function AdminFacultyPage() {
  const [faculty, courses, reports] = await Promise.all([
    listFacultyOptions(),
    listAdminCourses(),
    getGvacReports(),
  ])

  const statsById = new Map(reports.faculty.map((row) => [row.id, row]))
  const coursesById = new Map<string, typeof courses>()
  for (const course of courses) {
    if (!course.faculty_coordinator_id) continue
    const list = coursesById.get(course.faculty_coordinator_id) ?? []
    list.push(course)
    coursesById.set(course.faculty_coordinator_id, list)
  }

  const unassigned = courses.filter((course) => !course.faculty_coordinator_id)

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="Faculty"
      subtitle="Coordinators, the courses they run and how their cohorts are performing."
      action={
        <Link
          href="/gvac/admin/courses"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 transition-colors"
        >
          Assign Coordinators
        </Link>
      }
    >
      {unassigned.length > 0 && (
        <div className="glass rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-l-2 border-l-amber-500">
          <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
            {unassigned.length} course{unassigned.length === 1 ? ' has' : 's have'} no faculty coordinator assigned.
          </p>
          <Link href="/gvac/admin/courses" className="text-xs font-bold text-blue-500 hover:underline shrink-0">
            Fix now
          </Link>
        </div>
      )}

      {faculty.length === 0 ? (
        <Panel>
          <EmptyState
            icon={GraduationCap}
            title="No faculty accounts"
            description="Faculty members appear here once they register and are approved on CampusDex."
          />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {faculty.map((member: any, index: number) => {
            const stats = statsById.get(member.id)
            const memberCourses = coursesById.get(member.id) ?? []

            return (
              <section
                key={member.id}
                className="glass rounded-2xl p-5 animate-fade-in"
                style={{ animationDelay: `${Math.min(index, 10) * 0.04}s`, opacity: 0 }}
              >
                <div className="flex items-start gap-3.5">
                  <span className="w-11 h-11 rounded-xl bg-[hsl(var(--muted))] flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
                    {member.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={member.avatar_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      member.full_name.slice(0, 2).toUpperCase()
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{member.full_name}</p>
                    <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                      {[member.designation, member.department].filter(Boolean).join(' · ') || 'Faculty'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4">
                  {[
                    { label: 'Courses', value: memberCourses.length },
                    { label: 'Students', value: stats?.students ?? 0 },
                    { label: 'Attendance', value: `${stats?.attendance ?? 0}%`, tone: attendanceTone(stats?.attendance ?? 0) },
                  ].map((tile) => (
                    <div key={tile.label} className="rounded-xl bg-[hsl(var(--muted)/0.4)] px-3 py-2.5">
                      <p className={cn('text-base font-black tabular-nums', tile.tone)}>{tile.value}</p>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] mt-0.5">
                        {tile.label}
                      </p>
                    </div>
                  ))}
                </div>

                {memberCourses.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {memberCourses.map((course) => (
                      <li key={course.id} className="rounded-xl border border-[hsl(var(--border))] px-3.5 py-2.5">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{course.title}</p>
                            <p className="text-[11px] text-[hsl(var(--muted-foreground))]">{course.code}</p>
                          </div>
                          <CourseStatusBadge status={course.status} />
                        </div>
                        <SeatMeter course={course} showLabel={false} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 flex items-center gap-2 text-[11px] text-[hsl(var(--muted-foreground))] font-medium rounded-xl bg-[hsl(var(--muted)/0.4)] px-3.5 py-2.5">
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    Not coordinating any GVAC course this term.
                  </p>
                )}
              </section>
            )
          })}
        </div>
      )}
    </DashboardContainer>
  )
}
