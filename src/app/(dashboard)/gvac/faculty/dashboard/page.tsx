import Link from 'next/link'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { CourseStatusBadge, SeatMeter } from '@/components/gvac/badges'
import { getFacultyDashboard } from '@/actions/gvac-faculty'
import { attendanceTone, formatGvacDate } from '@/lib/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { cn } from '@/lib/utils'
import { BookOpen, CalendarDays, ClipboardList, Percent, Users } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function FacultyGvacDashboardPage() {
  const { courses, todaySessions, studentCount, averageAttendance, recentSessions } = await getFacultyDashboard()

  const tiles = [
    { label: 'Courses Handling', value: courses.length, icon: BookOpen, tone: 'bg-blue-500/10 text-blue-500' },
    { label: "Today's Sessions", value: todaySessions.length, icon: CalendarDays, tone: 'bg-violet-500/10 text-violet-500' },
    { label: 'Students', value: studentCount, icon: Users, tone: 'bg-emerald-500/10 text-emerald-500' },
    {
      label: 'Average Attendance',
      value: `${averageAttendance}%`,
      icon: Percent,
      tone: cn('bg-amber-500/10', attendanceTone(averageAttendance)),
    },
  ]

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/faculty" label="Back to Faculty Portal" />}
      title="GVAC Coordinator"
      subtitle="Your value-added courses, class sessions and student attendance."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {tiles.map((tile, index) => (
          <div
            key={tile.label}
            className="glass rounded-3xl p-5 border border-[hsl(var(--border)/0.6)] shadow-md hover:shadow-xl hover:scale-[1.02] transition-all flex flex-col justify-between group relative overflow-hidden"
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                {tile.label}
              </span>
              <div className={cn('w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-110', tile.tone)}>
                <tile.icon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-[hsl(var(--foreground))]">
              {tile.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start">
        <div className="lg:col-span-3">
          <Panel
            title="My Courses"
            description="Courses you coordinate this term"
            action={
              <Link href="/gvac/faculty/courses" className="text-xs font-bold text-blue-500 hover:underline">
                View all
              </Link>
            }
            bodyClassName="p-4"
          >
            {courses.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No courses assigned"
                description="You have not been assigned as coordinator for any GVAC course yet."
              />
            ) : (
              <ul className="space-y-3">
                {courses.slice(0, 5).map((course) => (
                  <li key={course.id} className="rounded-2xl bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.6)] p-3.5 transition-colors border border-[hsl(var(--border)/0.4)]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold truncate">{course.title}</p>
                        <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">
                          <span className="font-semibold">{course.code}</span> · starts {formatGvacDate(course.course_start_date)}
                        </p>
                      </div>
                      <CourseStatusBadge status={course.status} />
                    </div>
                    <SeatMeter course={course} className="mt-2.5" />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <Panel title="Today's Sessions" bodyClassName="p-3">
            {todaySessions.length === 0 ? (
              <p className="text-xs text-[hsl(var(--muted-foreground))] text-center py-8 font-medium">
                No sessions scheduled for today.
              </p>
            ) : (
              <ul className="space-y-2">
                {todaySessions.map((session) => (
                  <li key={session.id} className="flex items-center gap-3 p-3 rounded-2xl bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.6)] transition-colors">
                    <span className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-500 flex items-center justify-center shrink-0 shadow-sm">
                      <ClipboardList className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold truncate">{session.title}</p>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                        {session.course_title}
                        {session.start_time && ` · ${session.start_time.slice(0, 5)}`}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Recent Sessions" bodyClassName="p-3">
            {recentSessions.length === 0 ? (
              <p className="text-xs text-[hsl(var(--muted-foreground))] text-center py-8 font-medium">
                No sessions created yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {recentSessions.map((session) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-[hsl(var(--muted)/0.3)] transition-colors">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate text-[hsl(var(--foreground))]">{session.title}</p>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">{session.course_title}</p>
                    </div>
                    <span className="text-[11px] text-[hsl(var(--muted-foreground))] font-medium shrink-0 tabular-nums px-2 py-1 rounded-lg bg-[hsl(var(--muted)/0.4)]">
                      {formatGvacDate(session.session_date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </DashboardContainer>
  )
}
