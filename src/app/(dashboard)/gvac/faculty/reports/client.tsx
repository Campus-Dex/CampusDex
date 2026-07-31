'use client'

import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { ExportMenu, Panel } from '@/components/gvac/controls'
import { SeatMeter } from '@/components/gvac/badges'
import { getCourseAttendanceReport, type AttendanceHistoryRow } from '@/actions/gvac-faculty'
import { attendanceTone } from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'
import { AlertTriangle, BookOpen, Check, ClipboardList, Percent, Users } from 'lucide-react'

export function FacultyReportsClient({ courses }: { courses: GvacCourse[] }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [rows, setRows] = useState<AttendanceHistoryRow[]>([])
  const [loading, setLoading] = useState(true)

  const course = courses.find((c) => c.id === courseId)

  useEffect(() => {
    if (!courseId) return
    let cancelled = false
    setLoading(true)

    getCourseAttendanceReport(courseId).then((data) => {
      if (cancelled) return
      setRows(data.rows)
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [courseId])

  const stats = useMemo(() => {
    const withSessions = rows.filter((r) => r.total > 0)
    const average = withSessions.length
      ? Math.round(withSessions.reduce((sum, r) => sum + r.percentage, 0) / withSessions.length)
      : 0
    return {
      students: rows.length,
      average,
      atRisk: withSessions.filter((r) => r.percentage < 75).length,
      sessions: rows.reduce((max, r) => Math.max(max, r.total), 0),
    }
  }, [rows])

  const tiles = [
    { label: 'Students Enrolled', value: stats.students, icon: Users, tone: 'bg-blue-500/10 text-blue-500' },
    { label: 'Sessions Conducted', value: stats.sessions, icon: ClipboardList, tone: 'bg-violet-500/10 text-violet-500' },
    {
      label: 'Average Attendance',
      value: `${stats.average}%`,
      icon: Percent,
      tone: cn('bg-emerald-500/10', attendanceTone(stats.average)),
    },
    { label: 'At Risk (< 75%)', value: stats.atRisk, icon: AlertTriangle, tone: 'bg-amber-500/10 text-amber-500' },
  ]

  return (
    <div className="space-y-4">
      {/* 1. Course Selection Tiles */}
      <Panel title="Select Course" description="Click on a course tile to view its performance & attendance report">
        {courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses assigned"
            description="You are not currently assigned as coordinator for any active GVAC course."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {courses.map((c) => {
              const isSelected = c.id === courseId
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCourseId(c.id)}
                  className={cn(
                    'relative text-left p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3',
                    isSelected
                      ? 'bg-blue-500/10 border-blue-500/50 ring-2 ring-blue-500/50 shadow-md'
                      : 'bg-[hsl(var(--card))] border-[hsl(var(--border)/0.5)] hover:border-blue-500/30 hover:bg-[hsl(var(--muted)/0.3)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-500 text-[10px] font-bold tracking-wider uppercase mb-1">
                        {c.code}
                      </span>
                      <h3 className="text-sm font-bold text-[hsl(var(--foreground))] line-clamp-1">{c.title}</h3>
                    </div>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-[hsl(var(--muted-foreground))] font-semibold pt-2 border-t border-[hsl(var(--border)/0.3)]">
                    <span>{c.duration_weeks} Weeks</span>
                    {c.department && <span>· {c.department}</span>}
                    {c.category && <span>· {c.category}</span>}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </Panel>

      {/* 2. Seat Capacity Bar */}
      {course && (
        <div className="p-4 rounded-2xl bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.4)]">
          <SeatMeter course={course} />
        </div>
      )}

      {/* 3. Analytics Summary Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="glass rounded-2xl p-4 sm:p-5">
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

      {/* 4. Student Performance Report Table */}
      <Panel
        title="Student Performance Report"
        description="Comprehensive attendance breakdown and course progress statistics per student"
        action={
          <ExportMenu
            rows={rows}
            filename={`gvac-report-${course?.code ?? 'course'}`}
            title={`GVAC Student Performance Report — ${course?.title ?? ''}`}
            columns={[
              { header: 'Name', value: (r) => r.student.full_name },
              { header: 'Roll No', value: (r) => r.student.roll_no ?? '—' },
              { header: 'Department', value: (r) => r.student.department ?? '—' },
              { header: 'Attended', value: (r) => r.present },
              { header: 'Total Sessions', value: (r) => r.total },
              { header: 'Attendance %', value: (r) => `${r.percentage}%` },
            ]}
          />
        }
        bodyClassName="p-4"
      >
        {loading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Users} title="No student data" description="No students allocated to this course yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse border border-[hsl(var(--border)/0.5)]">
              <thead>
                <tr className="bg-[hsl(var(--muted)/0.3)]">
                  {['Student', 'Roll No', 'Department', 'Attended', 'Total Sessions', 'Attendance'].map((header, i) => (
                    <th
                      key={i}
                      className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.5)]"
                    >
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.student.id} className="hover:bg-[hsl(var(--muted)/0.2)]">
                    <td className="px-4 py-3 font-semibold text-xs whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.student.full_name}</td>
                    <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.student.roll_no ?? '—'}</td>
                    <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.student.department ?? '—'}</td>
                    <td className="px-4 py-3 text-xs tabular-nums text-emerald-500 font-bold whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.present}</td>
                    <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.total}</td>
                    <td className={cn('px-4 py-3 text-xs tabular-nums font-black whitespace-nowrap border border-[hsl(var(--border)/0.4)]', attendanceTone(row.percentage))}>
                      {row.percentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
