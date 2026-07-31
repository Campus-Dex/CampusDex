'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Button, ExportMenu, Field, Panel, TextInput } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { SeatMeter } from '@/components/gvac/badges'
import { getCourseAttendanceReport, issueCertificates, type AttendanceHistoryRow } from '@/actions/gvac-faculty'
import { attendanceTone } from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'
import { Award, BookOpen, Check, ClipboardList, Percent, Users } from 'lucide-react'

const TODAY = () => new Date().toISOString().slice(0, 10)

export function FacultyReportsClient({ courses }: { courses: GvacCourse[] }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [rows, setRows] = useState<AttendanceHistoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [completionDate, setCompletionDate] = useState(TODAY)
  const [confirming, setConfirming] = useState(false)
  const [working, setWorking] = useState(false)

  const course = courses.find((c) => c.id === courseId)

  useEffect(() => {
    if (!courseId) return
    let cancelled = false
    setLoading(true)
    setSelected(new Set())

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

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleIssue = async () => {
    setWorking(true)
    const result = await issueCertificates(courseId, [...selected], completionDate)
    setWorking(false)
    setConfirming(false)

    if (!result.success) return toast.error(result.error)
    toast.success(`${result.data.issued} certificate${result.data.issued === 1 ? '' : 's'} issued`)
    setSelected(new Set())
  }

  const tiles = [
    { label: 'Students', value: stats.students, icon: Users, tone: 'bg-blue-500/10 text-blue-500' },
    { label: 'Sessions Held', value: stats.sessions, icon: ClipboardList, tone: 'bg-violet-500/10 text-violet-500' },
    {
      label: 'Average Attendance',
      value: `${stats.average}%`,
      icon: Percent,
      tone: cn('bg-emerald-500/10', attendanceTone(stats.average)),
    },
    { label: 'Below 75%', value: stats.atRisk, icon: Award, tone: 'bg-amber-500/10 text-amber-500' },
  ]

  return (
    <div className="space-y-4">
      {/* Course Selection Tiles */}
      <Panel title="Select Course" description="Click on a course tile to view detailed course analytics and student reports">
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

      {course && (
        <div className="p-4 rounded-2xl bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.4)]">
          <SeatMeter course={course} />
        </div>
      )}

      {/* Analytics Tiles */}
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

      {/* Student Report & Certification */}
      <Panel
        title="Student Report"
        description="Select students to issue completion certificates"
        action={
          <div className="flex items-center gap-2">
            <ExportMenu
              rows={rows}
              filename={`gvac-report-${course?.code ?? 'course'}`}
              title={`GVAC Student Report — ${course?.title ?? ''}`}
              columns={[
                { header: 'Name', value: (r) => r.student.full_name },
                { header: 'Roll No', value: (r) => r.student.roll_no ?? '—' },
                { header: 'Present', value: (r) => r.present },
                { header: 'Absent', value: (r) => r.absent },
                { header: 'Percentage', value: (r) => `${r.percentage}%` },
              ]}
            />
            <Button
              size="sm"
              icon={Award}
              disabled={selected.size === 0}
              onClick={() => setConfirming(true)}
            >
              Issue ({selected.size})
            </Button>
          </div>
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
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3 p-3 rounded-2xl bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.4)]">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label="Select all students"
                  checked={selected.size === rows.length && rows.length > 0}
                  onChange={(e) =>
                    setSelected(e.target.checked ? new Set(rows.map((r) => r.student.id)) : new Set())
                  }
                  className="w-4 h-4 rounded accent-blue-500"
                />
                <span className="text-xs font-bold text-[hsl(var(--foreground))]">Select all students</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[hsl(var(--foreground))] whitespace-nowrap">Completion Date:</span>
                <TextInput
                  type="date"
                  value={completionDate}
                  onChange={(e) => setCompletionDate(e.target.value)}
                  aria-label="Completion date"
                  className="py-1.5 text-xs w-auto"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse border border-[hsl(var(--border)/0.5)]">
                <thead>
                  <tr className="bg-[hsl(var(--muted)/0.3)]">
                    {['', 'Student', 'Roll No', 'Present', 'Absent', 'Attendance'].map((header, i) => (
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
                      <td className="px-4 py-3 border border-[hsl(var(--border)/0.4)]">
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.student.full_name}`}
                          checked={selected.has(row.student.id)}
                          onChange={() => toggle(row.student.id)}
                          className="w-4 h-4 rounded accent-blue-500"
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-xs whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.student.full_name}</td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.student.roll_no ?? '—'}</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-emerald-500 font-bold whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.present}</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-red-500 font-bold whitespace-nowrap border border-[hsl(var(--border)/0.4)]">{row.absent}</td>
                      <td className={cn('px-4 py-3 text-xs tabular-nums font-black whitespace-nowrap border border-[hsl(var(--border)/0.4)]', attendanceTone(row.percentage))}>
                        {row.percentage}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      <ConfirmDialog
        open={confirming}
        title="Issue completion certificates?"
        description={`${selected.size} student${selected.size === 1 ? '' : 's'} will be marked complete with completion date ${completionDate} and notified that a certificate is available.`}
        confirmLabel="Issue Certificates"
        loading={working}
        onCancel={() => setConfirming(false)}
        onConfirm={handleIssue}
      />
    </div>
  )
}
