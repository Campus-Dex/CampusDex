'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Button, ExportMenu, Field, Panel, Select, TextInput } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { SeatMeter } from '@/components/gvac/badges'
import { getCourseAttendanceReport, issueCertificates, type AttendanceHistoryRow } from '@/actions/gvac-faculty'
import { attendanceTone } from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'
import { Award, ClipboardList, Percent, Users } from 'lucide-react'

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
      <Panel title="Course">
        <Select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          aria-label="Course"
          options={courses.map((c) => ({ value: c.id, label: `${c.code} — ${c.title}` }))}
        />
        {course && <SeatMeter course={course} className="mt-4" />}
      </Panel>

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

      <Panel
        title="Student Report"
        description="Select students to issue completion certificates"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ExportMenu
              rows={rows}
              filename={`gvac-report-${course?.code ?? 'course'}`}
              title={`GVAC Report — ${course?.title ?? ''}`}
              columns={[
                { header: 'Name', value: (r) => r.student.full_name },
                { header: 'Roll No', value: (r) => r.student.roll_no ?? '' },
                { header: 'Course', value: (r) => r.student.course ?? 'B.Tech CSE' },
                { header: 'Department', value: (r) => r.student.department ?? '' },
                { header: 'Semester', value: (r) => r.student.semester ?? '' },
                { header: 'Sessions', value: (r) => r.total },
                { header: 'Present', value: (r) => r.present },
                { header: 'Absent', value: (r) => r.absent },
                { header: 'Attendance %', value: (r) => `${r.percentage}%` },
              ]}
            />
            <Button size="sm" icon={Award} disabled={selected.size === 0} onClick={() => setConfirming(true)}>
              Issue ({selected.size})
            </Button>
          </div>
        }
        bodyClassName="p-0"
      >
        {loading ? (
          <div className="p-4 space-y-2">
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students allocated"
            description="Students appear here once the GVAC office allocates them to this course."
          />
        ) : (
          <>
            <div className="px-4 py-2.5 border-b border-[hsl(var(--border)/0.4)] flex items-center gap-2">
              <input
                type="checkbox"
                aria-label="Select all students"
                checked={selected.size === rows.length && rows.length > 0}
                onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.student.id)) : new Set())}
                className="w-4 h-4 rounded accent-blue-500"
              />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                Select all
              </span>
              <Field label="" className="ml-auto">
                <TextInput
                  type="date"
                  value={completionDate}
                  onChange={(e) => setCompletionDate(e.target.value)}
                  aria-label="Completion date"
                  className="py-1.5 text-xs w-auto"
                />
              </Field>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border)/0.5)]">
                    {['', 'Student', 'Roll No', 'Sessions', 'Present', 'Absent', 'Attendance'].map((header, i) => (
                      <th
                        key={i}
                        className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.student.id} className="border-b border-[hsl(var(--border)/0.3)] last:border-0">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${row.student.full_name}`}
                          checked={selected.has(row.student.id)}
                          onChange={() => toggle(row.student.id)}
                          className="w-4 h-4 rounded accent-blue-500"
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-xs">{row.student.full_name}</td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))]">{row.student.roll_no ?? '—'}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">{row.total}</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-emerald-500 font-bold">{row.present}</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-red-500 font-bold">{row.absent}</td>
                      <td className={cn('px-4 py-3 text-xs tabular-nums font-black', attendanceTone(row.percentage))}>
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
