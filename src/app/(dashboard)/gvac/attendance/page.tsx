import Link from 'next/link'
import { redirect } from 'next/navigation'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { AttendanceCalendar } from '@/components/gvac/attendance-calendar'
import { getMyAllocation, getMyAttendance } from '@/actions/gvac'
import { isAdmin, isFaculty } from '@/lib/roles'
import { attendanceTone, formatGvacDate } from '@/lib/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { cn } from '@/lib/utils'
import { CalendarX2, CheckCircle2, ClipboardList, Lock, Percent, XCircle } from 'lucide-react'
import type { GvacAttendanceStatus } from '@/types/gvac'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

const STATUS_TONE: Record<GvacAttendanceStatus, string> = {
  present: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
  late: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  absent: 'bg-red-500/12 text-red-600 dark:text-red-400',
  excused: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
}

export default async function StudentAttendancePage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()
  if (isAdmin(profile?.role)) redirect('/gvac/admin/reports')
  if (isFaculty(profile?.role)) redirect('/gvac/faculty/attendance')

  const allocation = await getMyAllocation()

  // Attendance only exists once a seat is held.
  if (!allocation?.course_id || !['allocated', 'completed'].includes(allocation.status)) {
    return (
      <DashboardContainer
        backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
        title="Attendance"
        subtitle="Session-wise attendance for your GVAC course."
      >
        <Panel>
          <EmptyState
            icon={Lock}
            title="Attendance is not available yet"
            description="Your attendance record opens once a course has been allocated to you."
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

  const { summary, records } = await getMyAttendance()

  const calendarDays = Object.fromEntries(
    records
      .filter((record) => record.session?.session_date)
      .map((record) => [record.session.session_date, record.status])
  ) as Record<string, GvacAttendanceStatus>

  const tiles = [
    {
      label: 'Attendance',
      value: `${summary.percentage}%`,
      icon: Percent,
      tone: cn('bg-blue-500/10', attendanceTone(summary.percentage)),
    },
    { label: 'Present Classes', value: summary.present, icon: CheckCircle2, tone: 'bg-emerald-500/10 text-emerald-500' },
    { label: 'Absent Classes', value: summary.absent, icon: XCircle, tone: 'bg-red-500/10 text-red-500' },
    { label: 'Total Sessions', value: summary.total, icon: ClipboardList, tone: 'bg-violet-500/10 text-violet-500' },
  ]

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
      title="Attendance"
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {tiles.map((tile, index) => (
          <div
            key={tile.label}
            className="glass rounded-2xl p-4 sm:p-5 animate-fade-in"
            style={{ animationDelay: `${index * 0.05}s`, opacity: 0 }}
          >
            <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center mb-3', tile.tone)}>
              <tile.icon className="w-4 h-4" />
            </div>
            <p className={cn('text-2xl font-black tracking-tight tabular-nums', tile.label === 'Attendance' && attendanceTone(summary.percentage))}>
              {tile.value}
            </p>
            <p className="text-[10px] sm:text-[11px] text-[hsl(var(--muted-foreground))] mt-1 font-bold uppercase tracking-wider">
              {tile.label}
            </p>
          </div>
        ))}
      </div>

      {summary.percentage > 0 && summary.percentage < 75 && (
        <div className="glass rounded-2xl px-5 py-3.5 flex items-center gap-2.5 border-l-2 border-l-amber-500">
          <CalendarX2 className="w-4 h-4 text-amber-500 shrink-0" />
          <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
            Your attendance is below the 75% threshold usually required for certification.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start">
        <div className="lg:col-span-2">
          <Panel title="Attendance Calendar" description="Marked sessions this month">
            <AttendanceCalendar days={calendarDays} />
          </Panel>
        </div>

        <div className="lg:col-span-3">
          <Panel title="Day-wise History" description={`${records.length} recorded sessions`} bodyClassName="p-3">
            {records.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No attendance recorded yet"
                description="Your coordinator has not marked any sessions for this course."
              />
            ) : (
              <ul className="divide-y divide-[hsl(var(--border)/0.3)]">
                {records.map((record) => (
                  <li key={record.id} className="flex items-center gap-3 px-2.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{formatGvacDate(record.session?.session_date)}</p>
                    </div>
                    <span
                      className={cn(
                        'px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize shrink-0',
                        STATUS_TONE[record.status]
                      )}
                    >
                      {record.status}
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
