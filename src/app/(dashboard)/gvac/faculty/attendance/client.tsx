'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Button,
  ExportMenu,
  Field,
  Panel,
  SearchInput,
  Select,
  TextInput,
} from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import {
  getCourseAttendanceReport,
  getCourseRoster,
  getOrCreateSessionForDate,
  getSessionAttendance,
  saveAttendance,
  type AttendanceHistoryRow,
} from '@/actions/gvac-faculty'
import { attendanceTone, formatGvacDate } from '@/lib/gvac'
import type { GvacAttendanceStatus, GvacCourse, GvacRosterStudent, GvacSession } from '@/types/gvac'
import { ArrowLeft, BookOpen, CheckCheck, ClipboardList, History, Save, UserRoundCheck, UserRoundX, Users } from 'lucide-react'

const TODAY = () => new Date().toISOString().slice(0, 10)

export function FacultyAttendanceClient({ courses }: { courses: GvacCourse[] }) {
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'mark' | 'history'>('mark')
  const [markDate, setMarkDate] = useState(TODAY)
  const [currentSession, setCurrentSession] = useState<GvacSession | null>(null)
  const [roster, setRoster] = useState<GvacRosterStudent[]>([])
  const [marks, setMarks] = useState<Record<string, GvacAttendanceStatus>>({})
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)

  // History state
  const [history, setHistory] = useState<AttendanceHistoryRow[]>([])
  const [historySessions, setHistorySessions] = useState<GvacSession[]>([])
  const [historyFrom, setHistoryFrom] = useState('')
  const [historyTo, setHistoryTo] = useState('')

  const selectedCourse = courses.find((c) => c.id === selectedCourseId)

  // Course + Date change → load or auto-create session for date and fetch attendance & roster.
  useEffect(() => {
    if (!selectedCourseId || !markDate) {
      setRoster([])
      setCurrentSession(null)
      setMarks({})
      return
    }
    let cancelled = false
    setLoading(true)

    Promise.all([
      getOrCreateSessionForDate(selectedCourseId, markDate),
      getCourseRoster(selectedCourseId),
    ]).then(([sessRes, rosterList]) => {
      if (cancelled) return
      setRoster(rosterList)

      if (sessRes.success && sessRes.data) {
        setCurrentSession(sessRes.data)
        getSessionAttendance(sessRes.data.id).then((records) => {
          if (cancelled) return
          const existing = new Map(records.map((r) => [r.student_id, r.status]))
          setMarks(Object.fromEntries(rosterList.map((s) => [s.id, existing.get(s.id) ?? 'present'])))
          setLoading(false)
        })
      } else {
        setCurrentSession(null)
        setMarks({})
        setLoading(false)
      }
    })

    return () => {
      cancelled = true
    }
  }, [selectedCourseId, markDate])

  const loadHistory = async () => {
    if (!selectedCourseId) return
    const report = await getCourseAttendanceReport(selectedCourseId, {
      from: historyFrom || undefined,
      to: historyTo || undefined,
    })
    setHistory(report.rows)
    setHistorySessions(report.sessions)
  }

  useEffect(() => {
    if (selectedCourseId) {
      loadHistory()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCourseId, historyFrom, historyTo])

  const exportColumns = useMemo(() => {
    const cols = [
      { header: 'Name', value: (r: AttendanceHistoryRow) => r.student.full_name },
      { header: 'Roll No', value: (r: AttendanceHistoryRow) => r.student.roll_no ?? '—' },
      { header: 'Course', value: (r: AttendanceHistoryRow) => r.student.course ?? 'B.Tech CSE' },
      { header: 'Department', value: (r: AttendanceHistoryRow) => r.student.department ?? '—' },
    ]

    historySessions.forEach((s) => {
      cols.push({
        header: `${formatGvacDate(s.session_date)} (${s.title})`,
        value: (r: AttendanceHistoryRow) => r.sessionMap[s.id] ?? '—',
      })
    })

    cols.push(
      { header: 'Total Sessions', value: (r: AttendanceHistoryRow) => String(r.total) },
      { header: 'Present', value: (r: AttendanceHistoryRow) => String(r.present) },
      { header: 'Absent', value: (r: AttendanceHistoryRow) => String(r.absent) },
      { header: 'Percentage', value: (r: AttendanceHistoryRow) => `${r.percentage}%` }
    )

    return cols
  }, [historySessions])

  const visibleRoster = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return roster
    return roster.filter(
      (student) =>
        student.full_name.toLowerCase().includes(term) || (student.roll_no ?? '').toLowerCase().includes(term)
    )
  }, [roster, search])

  const counts = useMemo(() => {
    const values = Object.values(marks)
    return {
      present: values.filter((v) => v === 'present' || v === 'late').length,
      absent: values.filter((v) => v === 'absent').length,
    }
  }, [marks])

  const setAll = (status: GvacAttendanceStatus) => {
    setMarks(Object.fromEntries(roster.map((s) => [s.id, status])))
  }

  const handleSave = async () => {
    if (!currentSession || !selectedCourseId) return
    setSaving(true)
    const result = await saveAttendance(
      currentSession.id,
      selectedCourseId,
      roster.map((student) => ({ studentId: student.id, status: marks[student.id] ?? 'present' }))
    )
    setSaving(false)
    setConfirmSave(false)

    if (!result.success) return toast.error(result.error)
    toast.success(`Attendance saved for ${result.data.saved} students on ${formatGvacDate(markDate)}`)
    loadHistory()
  }

  // ---------------------------------------------------------------------------
  // View 1: Course Selection Tiles Grid (when no course is selected)
  // ---------------------------------------------------------------------------
  if (!selectedCourseId) {
    return (
      <Panel title="Select Course" description="Click on a course tile to open its attendance marking page">
        {courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses assigned"
            description="You are not currently assigned as coordinator for any active GVAC course."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((c) => (
              <div
                key={c.id}
                className="group relative p-5 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] hover:border-blue-500/40 hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-block px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-500 text-xs font-bold tracking-wider uppercase">
                      {c.code}
                    </span>
                    <span className="text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                      {c.duration_weeks} Weeks
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[hsl(var(--foreground))] line-clamp-1">{c.title}</h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2">
                    {c.short_description || c.description || `${c.category} · ${c.department ?? 'General'}`}
                  </p>
                </div>

                <div className="pt-3 border-t border-[hsl(var(--border)/0.3)] flex items-center gap-2">
                  <Button
                    size="sm"
                    icon={UserRoundCheck}
                    onClick={() => {
                      setSelectedCourseId(c.id)
                      setActiveTab('mark')
                    }}
                    className="flex-1 text-xs"
                  >
                    Mark Attendance
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={History}
                    onClick={() => {
                      setSelectedCourseId(c.id)
                      setActiveTab('history')
                    }}
                    className="text-xs"
                  >
                    History
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    )
  }

  // ---------------------------------------------------------------------------
  // View 2: Separate Dedicated Page for Selected Course
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-4 animate-fade-in">
      {/* Top Header Bar with Back Button & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[hsl(var(--border)/0.4)]">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            icon={ArrowLeft}
            onClick={() => setSelectedCourseId(null)}
            className="text-xs font-bold"
          >
            Back to Courses
          </Button>
          <div className="h-4 w-px bg-[hsl(var(--border))]" />
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-500">
              {selectedCourse?.code}
            </span>
            <h2 className="text-base font-black tracking-tight text-[hsl(var(--foreground))]">
              {selectedCourse?.title}
            </h2>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1.5 glass rounded-2xl w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('mark')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all',
              activeTab === 'mark'
                ? 'bg-blue-500 text-white shadow-sm'
                : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)]'
            )}
          >
            <UserRoundCheck className="w-4 h-4" />
            Mark Attendance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all',
              activeTab === 'history'
                ? 'bg-blue-500 text-white shadow-sm'
                : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)]'
            )}
          >
            <History className="w-4 h-4" />
            Attendance History
          </button>
        </div>
      </div>

      {activeTab === 'mark' ? (
        <Panel
          title={`Mark Attendance — ${selectedCourse?.title}`}
          description={
            roster.length > 0
              ? `${roster.length} allocated students · ${counts.present} present · ${counts.absent} absent`
              : 'Mark student attendance for the selected date'
          }
          bodyClassName="p-4"
        >
          {/* Date & Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 p-3 rounded-2xl bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.4)]">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-bold text-[hsl(var(--foreground))] whitespace-nowrap">
                Attendance Date:
              </span>
              <TextInput
                type="date"
                value={markDate}
                onChange={(e) => setMarkDate(e.target.value)}
                className="py-1.5 text-xs w-full sm:w-44"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button
                variant="secondary"
                size="sm"
                icon={CheckCheck}
                disabled={roster.length === 0}
                onClick={() => setAll('present')}
                className="flex-1 sm:flex-none text-xs"
              >
                Mark All Present
              </Button>
              <Button
                size="sm"
                icon={Save}
                disabled={!currentSession || roster.length === 0}
                loading={saving}
                onClick={() => setConfirmSave(true)}
                className="flex-1 sm:flex-none text-xs"
              >
                Save Attendance
              </Button>
            </div>
          </div>

          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search student by name or roll number…"
            className="mb-3 w-full sm:max-w-sm"
          />

          {loading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : roster.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No students allocated"
              description="Only students allocated to this course appear here. Allocation is handled by the GVAC office."
            />
          ) : visibleRoster.length === 0 ? (
            <EmptyState icon={Users} title="No students match" description="Try a different name or roll number." />
          ) : (
            <ul className="space-y-1.5">
              {visibleRoster.map((student) => {
                const status = marks[student.id] ?? 'present'
                return (
                  <li
                    key={student.id}
                    className="flex items-center justify-between gap-2 sm:gap-3 px-3 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.35)]"
                  >
                    <span className="w-8 h-8 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center text-[11px] font-bold shrink-0 overflow-hidden">
                      {student.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={student.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        student.full_name.slice(0, 2).toUpperCase()
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{student.full_name}</p>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                        {student.roll_no ?? '—'}
                        {student.department && ` · ${student.department}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" role="group" aria-label={`Attendance for ${student.full_name}`}>
                      <button
                        onClick={() => setMarks((m) => ({ ...m, [student.id]: 'present' }))}
                        aria-pressed={status === 'present'}
                        className={cn(
                          'px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1',
                          status === 'present'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] hover:bg-emerald-500/10 hover:text-emerald-500'
                        )}
                      >
                        <UserRoundCheck className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Present</span>
                      </button>
                      <button
                        onClick={() => setMarks((m) => ({ ...m, [student.id]: 'absent' }))}
                        aria-pressed={status === 'absent'}
                        className={cn(
                          'px-2.5 py-2 sm:py-1.5 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1',
                          status === 'absent'
                            ? 'bg-red-500 text-white'
                            : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] hover:bg-red-500/10 hover:text-red-500'
                        )}
                      >
                        <UserRoundX className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Absent</span>
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      ) : (
        <Panel
          title="Attendance History"
          description={selectedCourse ? `Per-student day-wise totals for ${selectedCourse.title}` : undefined}
          action={
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <TextInput
                type="date"
                value={historyFrom}
                onChange={(e) => setHistoryFrom(e.target.value)}
                aria-label="From date"
                className="flex-1 min-w-[120px] sm:w-auto sm:flex-none py-1.5 text-xs"
              />
              <TextInput
                type="date"
                value={historyTo}
                onChange={(e) => setHistoryTo(e.target.value)}
                aria-label="To date"
                className="flex-1 min-w-[120px] sm:w-auto sm:flex-none py-1.5 text-xs"
              />
              <ExportMenu
                rows={history}
                filename={`gvac-attendance-${selectedCourse?.code ?? 'course'}`}
                title={`GVAC Attendance — ${selectedCourse?.title ?? ''}`}
                columns={exportColumns}
              />
            </div>
          }
          bodyClassName="p-0"
        >
          {history.length === 0 ? (
            <EmptyState
              icon={ClipboardList}
              title="No attendance recorded"
              description="Totals appear here once attendance is saved for a session."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[hsl(var(--border)/0.5)]">
                    {['Student', 'Roll No', 'Course', 'Department'].map((header) => (
                      <th
                        key={header}
                        className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] whitespace-nowrap"
                      >
                        {header}
                      </th>
                    ))}
                    {historySessions.map((s) => (
                      <th
                        key={s.id}
                        className="text-center px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] whitespace-nowrap"
                        title={s.title}
                      >
                        {formatGvacDate(s.session_date)}
                      </th>
                    ))}
                    {['Sessions', 'Present', 'Absent', 'Attendance'].map((header) => (
                      <th
                        key={header}
                        className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] whitespace-nowrap"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => (
                    <tr key={row.student.id} className="border-b border-[hsl(var(--border)/0.3)] last:border-0">
                      <td className="px-4 py-3 font-semibold text-xs whitespace-nowrap">{row.student.full_name}</td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap">{row.student.roll_no ?? '—'}</td>
                      <td className="px-4 py-3 text-xs font-medium text-[hsl(var(--muted-foreground))] whitespace-nowrap">{row.student.course ?? 'B.Tech CSE'}</td>
                      <td className="px-4 py-3 text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap">{row.student.department ?? '—'}</td>
                      {historySessions.map((s) => {
                        const st = row.sessionMap[s.id] ?? '—'
                        return (
                          <td key={s.id} className="px-3 py-3 text-center text-xs whitespace-nowrap">
                            {st === 'Present' ? (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-500 font-bold text-[11px]">P</span>
                            ) : st === 'Absent' ? (
                              <span className="inline-block px-2 py-0.5 rounded-md bg-red-500/10 text-red-500 font-bold text-[11px]">A</span>
                            ) : (
                              <span className="text-[hsl(var(--muted-foreground))]">—</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap">{row.total}</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-emerald-500 font-bold whitespace-nowrap">{row.present}</td>
                      <td className="px-4 py-3 text-xs tabular-nums text-red-500 font-bold whitespace-nowrap">{row.absent}</td>
                      <td className={cn('px-4 py-3 text-xs tabular-nums font-black whitespace-nowrap', attendanceTone(row.percentage))}>
                        {row.percentage}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      <ConfirmDialog
        open={confirmSave}
        title="Save attendance?"
        description={`${counts.present} present and ${counts.absent} absent will be recorded for ${formatGvacDate(markDate)}. You can edit it later.`}
        confirmLabel="Save Attendance"
        loading={saving}
        onCancel={() => setConfirmSave(false)}
        onConfirm={handleSave}
      />
    </div>
  )
}
