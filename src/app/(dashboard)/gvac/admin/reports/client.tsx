'use client'

import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { ExportMenu, Panel } from '@/components/gvac/controls'
import { CourseStatusBadge, PriorityBadge } from '@/components/gvac/badges'
import { attendanceTone } from '@/lib/gvac'
import type { GvacReports } from '@/actions/gvac-admin'
import { BarChart3, GraduationCap, LayoutGrid, Percent, Users } from 'lucide-react'

/** Horizontal proportion bar — utilisation reads faster than a bare number. */
function Meter({ value, tone = 'bg-blue-500' }: { value: number; tone?: string }) {
  return (
    <div className="flex items-center gap-2 min-w-[110px]">
      <div className="h-1.5 flex-1 rounded-full bg-[hsl(var(--muted))] overflow-hidden">
        <div className={cn('h-full rounded-full transition-all duration-500', tone)} style={{ width: `${Math.min(100, value)}%` }} />
      </div>
      <span className="text-[11px] font-bold tabular-nums w-9 text-right">{value}%</span>
    </div>
  )
}

export function AdminReportsClient({ reports }: { reports: GvacReports }) {
  const { courses, departments, faculty, totals } = reports

  const tiles = [
    { label: 'Total Seats', value: totals.seats, icon: LayoutGrid, tone: 'bg-blue-500/10 text-blue-500' },
    { label: 'Seats Allocated', value: totals.allocated, icon: GraduationCap, tone: 'bg-emerald-500/10 text-emerald-500' },
    { label: 'Seat Utilisation', value: `${totals.utilisation}%`, icon: BarChart3, tone: 'bg-violet-500/10 text-violet-500' },
    {
      label: 'Average Attendance',
      value: `${totals.attendance}%`,
      icon: Percent,
      tone: cn('bg-amber-500/10', attendanceTone(totals.attendance)),
    },
  ]

  return (
    <div className="space-y-4">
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
            <p className="text-2xl font-black tracking-tight tabular-nums">{tile.value}</p>
            <p className="text-[10px] sm:text-[11px] text-[hsl(var(--muted-foreground))] mt-1 font-bold uppercase tracking-wider">
              {tile.label}
            </p>
          </div>
        ))}
      </div>

      {/* Course-wise */}
      <Panel
        title="Course-wise Allocation & Seat Utilisation"
        description="Preference demand shows how many students ranked the course at each priority"
        action={
          <ExportMenu
            rows={courses}
            filename="gvac-course-report"
            title="GVAC Course-wise Report"
            columns={[
              { header: 'Code', value: (r) => r.course.code },
              { header: 'Course', value: (r) => r.course.title },
              { header: 'Category', value: (r) => r.course.category },
              { header: 'Coordinator', value: (r) => r.course.coordinator?.full_name ?? '' },
              { header: 'Total Seats', value: (r) => r.course.total_seats },
              { header: 'Allocated', value: (r) => r.allocated },
              { header: 'Waitlisted', value: (r) => r.waitlisted },
              { header: 'Utilisation %', value: (r) => r.utilisation },
              { header: 'Attendance %', value: (r) => r.attendance },
              { header: 'Pref 1', value: (r) => r.preferenceDemand[0] },
              { header: 'Pref 2', value: (r) => r.preferenceDemand[1] },
              { header: 'Pref 3', value: (r) => r.preferenceDemand[2] },
              { header: 'Pref 4', value: (r) => r.preferenceDemand[3] },
            ]}
          />
        }
        bodyClassName="p-0"
      >
        {courses.length === 0 ? (
          <EmptyState icon={BarChart3} title="No course data" description="Create and publish courses to see reports." />
        ) : (
          <div className="overflow-x-auto p-3">
            <table className="w-full text-sm border-collapse border border-[hsl(var(--border)/0.5)]">
              <thead>
                <tr className="bg-[hsl(var(--muted)/0.3)]">
                  {['Course', 'Coordinator', 'Allocated', 'Utilisation', 'Attendance', 'Preference Demand', 'Status'].map(
                    (header) => (
                      <th
                        key={header}
                        className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.5)]"
                      >
                        {header}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {courses.map((row) => (
                  <tr key={row.course.id} className="hover:bg-[hsl(var(--muted)/0.2)]">
                    <td className="px-4 py-3 min-w-[180px] border border-[hsl(var(--border)/0.4)]">
                      <p className="text-xs font-bold truncate">{row.course.title}</p>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))]">{row.course.code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap border border-[hsl(var(--border)/0.4)]">
                      {row.course.coordinator?.full_name ?? <span className="text-[hsl(var(--muted-foreground))]">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap border border-[hsl(var(--border)/0.4)]">
                      <span className="font-bold">{row.allocated}</span>
                      <span className="text-[hsl(var(--muted-foreground))]"> / {row.course.total_seats}</span>
                      {row.waitlisted > 0 && (
                        <span className="text-amber-500 font-semibold"> · {row.waitlisted} waitlisted</span>
                      )}
                    </td>
                    <td className="px-4 py-3 border border-[hsl(var(--border)/0.4)]">
                      <Meter
                        value={row.utilisation}
                        tone={row.utilisation >= 90 ? 'bg-red-500' : row.utilisation >= 60 ? 'bg-emerald-500' : 'bg-blue-500'}
                      />
                    </td>
                    <td className={cn('px-4 py-3 text-xs tabular-nums font-bold border border-[hsl(var(--border)/0.4)]', attendanceTone(row.attendance))}>
                      {row.attendance}%
                    </td>
                    <td className="px-4 py-3 border border-[hsl(var(--border)/0.4)]">
                      <div className="flex items-center gap-1">
                        {row.preferenceDemand.map((count, i) => (
                          <span key={i} className="flex items-center gap-0.5">
                            <PriorityBadge rank={i + 1} compact />
                            <span className="text-[11px] font-bold tabular-nums">{count}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 border border-[hsl(var(--border)/0.4)]">
                      <CourseStatusBadge status={row.course.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Department-wise */}
        <Panel
          title="Department-wise Participation"
          action={
            <ExportMenu
              rows={departments}
              filename="gvac-department-report"
              title="GVAC Department-wise Participation"
              columns={[
                { header: 'Department', value: (r) => r.department },
                { header: 'Submissions', value: (r) => r.submissions },
                { header: 'Allocated', value: (r) => r.allocated },
              ]}
            />
          }
          bodyClassName="p-3"
        >
          {departments.length === 0 ? (
            <EmptyState icon={Users} title="No submissions yet" description="Participation appears once students submit preferences." />
          ) : (
            <ul className="space-y-1.5">
              {departments.map((row) => {
                const pct = row.submissions ? Math.round((row.allocated / row.submissions) * 100) : 0
                return (
                  <li key={row.department} className="px-2.5 py-2.5 rounded-xl hover:bg-[hsl(var(--muted)/0.4)] transition-colors">
                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <p className="text-xs font-bold truncate">{row.department}</p>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums shrink-0">
                        {row.allocated} / {row.submissions} allocated
                      </p>
                    </div>
                    <Meter value={pct} tone="bg-violet-500" />
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>

        {/* Faculty-wise */}
        <Panel
          title="Faculty-wise Report"
          action={
            <ExportMenu
              rows={faculty}
              filename="gvac-faculty-report"
              title="GVAC Faculty-wise Report"
              columns={[
                { header: 'Coordinator', value: (r) => r.name },
                { header: 'Courses', value: (r) => r.courses },
                { header: 'Students', value: (r) => r.students },
                { header: 'Average Attendance %', value: (r) => r.attendance },
              ]}
            />
          }
          bodyClassName="p-3"
        >
          {faculty.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No coordinators assigned"
              description="Assign faculty coordinators to courses to populate this report."
            />
          ) : (
            <ul className="space-y-1.5">
              {faculty.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl hover:bg-[hsl(var(--muted)/0.4)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{row.name}</p>
                    <p className="text-[11px] text-[hsl(var(--muted-foreground))]">
                      {row.courses} course{row.courses === 1 ? '' : 's'} · {row.students} students
                    </p>
                  </div>
                  <span className={cn('text-sm font-black tabular-nums shrink-0', attendanceTone(row.attendance))}>
                    {row.attendance}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
