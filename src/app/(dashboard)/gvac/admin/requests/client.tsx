'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button, ExportMenu, FilterBar, Pagination } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { DataTable, type Column } from '@/components/gvac/data-table'
import { AllocationPanel } from '@/components/gvac/allocation-panel'
import { GvacStatusBadge, PriorityBadge } from '@/components/gvac/badges'
import { autoAllocateRemaining, listPreferenceRequests, type RequestPage } from '@/actions/gvac-admin'
import { GVAC_STATUS, formatGvacDate, isCourseFull } from '@/lib/gvac'
import type { GvacAllocation, GvacCourse, GvacSubmission } from '@/types/gvac'
import { ClipboardList, Sparkles, Wand2 } from 'lucide-react'

type Row = GvacSubmission & { allocation: GvacAllocation | null }

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'submitted', label: 'Preference Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'allocated', label: 'Allocated' },
  { value: 'waitlisted', label: 'Waitlisted' },
  { value: 'rejected', label: 'Rejected' },
]

/** Submission status → the module's display vocabulary. */
function displayStatus(row: Row): string {
  if (row.allocation) {
    if (row.allocation.status === 'waitlisted') return GVAC_STATUS.WAITLISTED
    if (row.allocation.status === 'rejected') return GVAC_STATUS.REJECTED
    if (row.allocation.status === 'completed') return GVAC_STATUS.COURSE_COMPLETED
    if (row.allocation.allocation_type === 'auto') return GVAC_STATUS.AUTO_ALLOCATED
    if (row.allocation.allocation_type === 'override') return GVAC_STATUS.OVERRIDE_ALLOCATED
    return GVAC_STATUS.MANUALLY_ALLOCATED
  }
  if (row.status === 'under_review') return GVAC_STATUS.UNDER_REVIEW
  if (row.status === 'rejected') return GVAC_STATUS.REJECTED
  if (row.status === 'waitlisted') return GVAC_STATUS.WAITLISTED
  return GVAC_STATUS.PREFERENCE_SUBMITTED
}

export function AdminRequestsClient({
  initialPage,
  courses,
  autoAllocationEnabled,
}: {
  initialPage: RequestPage
  courses: GvacCourse[]
  autoAllocationEnabled: boolean
}) {
  const [data, setData] = useState(initialPage)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('all')
  const [semester, setSemester] = useState('all')
  const [courseId, setCourseId] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)

  const [allocating, setAllocating] = useState<string | null>(null)
  const [confirmAuto, setConfirmAuto] = useState(false)
  const [autoRunning, setAutoRunning] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const next = await listPreferenceRequests({ search, department, semester, courseId, status, page, pageSize: 15 })
    setData(next)
    setLoading(false)
  }, [search, department, semester, courseId, status, page])

  useEffect(() => {
    load()
  }, [load])

  /** Changing a filter invalidates the current page number. */
  const withPageReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  const departments = useMemo(() => {
    const set = new Set(data.rows.map((r) => r.department).filter(Boolean) as string[])
    return ['all', ...Array.from(set).sort()]
  }, [data.rows])

  const semesters = useMemo(() => {
    const set = new Set(data.rows.map((r) => r.semester).filter(Boolean) as string[])
    return ['all', ...Array.from(set).sort()]
  }, [data.rows])

  const handleAutoAllocate = async () => {
    setAutoRunning(true)
    const result = await autoAllocateRemaining()
    setAutoRunning(false)
    setConfirmAuto(false)

    if (!result.success) return toast.error(result.error)
    toast.success(
      `Auto-allocation complete — ${result.data.allocated} allocated, ${result.data.waitlisted} waitlisted`
    )
    load()
  }

  const preferenceCell = (row: Row, rank: number) => {
    const choice = row.choices?.find((c) => c.rank === rank)
    if (!choice?.course) return <span className="text-[hsl(var(--muted-foreground))] text-xs">—</span>

    const allocated = row.allocation?.course_id === choice.course_id
    const full = isCourseFull(choice.course)

    return (
      <div className="min-w-0 max-w-[150px]">
        <p
          className={cn(
            'text-[11px] font-semibold truncate',
            allocated && 'text-emerald-500',
            full && !allocated && 'text-[hsl(var(--muted-foreground))] line-through decoration-1'
          )}
          title={choice.course.title}
        >
          {choice.course.title}
        </p>
        <p className="text-[10px] text-[hsl(var(--muted-foreground))] truncate">{choice.course.code}</p>
      </div>
    )
  }

  const columns: Column<Row>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-xs font-bold truncate">{row.student?.full_name ?? 'Unknown'}</p>
          <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">{row.student?.roll_no ?? '—'}</p>
        </div>
      ),
    },
    {
      key: 'department',
      header: 'Department',
      secondary: true,
      render: (row) => <span className="text-xs">{row.department ?? '—'}</span>,
    },
    {
      key: 'semester',
      header: 'Sem',
      secondary: true,
      render: (row) => <span className="text-xs tabular-nums">{row.semester ?? '—'}</span>,
    },
    ...[1, 2, 3, 4].map((rank) => ({
      key: `pref-${rank}`,
      header: `Preference ${rank}`,
      headerClassName: 'whitespace-nowrap',
      render: (row: Row) => preferenceCell(row, rank),
    })),
    {
      key: 'submitted',
      header: 'Submitted',
      secondary: true,
      render: (row) => (
        <span className="text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums whitespace-nowrap">
          {formatGvacDate(row.submitted_at, true)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <GvacStatusBadge status={displayStatus(row)} size="sm" />,
    },
    {
      key: 'action',
      header: '',
      className: 'text-right',
      render: (row) => (
        <Button
          size="sm"
          variant={row.allocation ? 'secondary' : 'primary'}
          onClick={(e) => {
            e.stopPropagation()
            setAllocating(row.student_id)
          }}
        >
          {row.allocation ? 'Review' : 'Allocate'}
        </Button>
      ),
    },
  ]

  const unallocated = data.rows.filter((row) => !row.allocation).length

  return (
    <div className="space-y-4">
      <FilterBar
        search={search}
        onSearchChange={withPageReset(setSearch)}
        searchPlaceholder="Search student name or roll number…"
        filters={[
          {
            key: 'department',
            label: 'Department',
            value: department,
            onChange: withPageReset(setDepartment),
            options: departments.map((value) => ({ value, label: value === 'all' ? 'All departments' : value })),
          },
          {
            key: 'semester',
            label: 'Semester',
            value: semester,
            onChange: withPageReset(setSemester),
            options: semesters.map((value) => ({ value, label: value === 'all' ? 'All semesters' : `Semester ${value}` })),
          },
          {
            key: 'course',
            label: 'Course',
            value: courseId,
            onChange: withPageReset(setCourseId),
            options: [
              { value: 'all', label: 'All courses' },
              ...courses.map((course) => ({ value: course.id, label: course.code })),
            ],
          },
          {
            key: 'status',
            label: 'Status',
            value: status,
            onChange: withPageReset(setStatus),
            options: STATUS_OPTIONS,
          },
        ]}
        actions={
          <>
            <ExportMenu
              rows={data.rows}
              filename="gvac-preference-requests"
              title="GVAC Preference Requests"
              columns={[
                { header: 'Student', value: (r) => r.student?.full_name ?? '' },
                { header: 'Roll No', value: (r) => r.student?.roll_no ?? '' },
                { header: 'Department', value: (r) => r.department ?? '' },
                { header: 'Semester', value: (r) => r.semester ?? '' },
                ...[1, 2, 3, 4].map((rank) => ({
                  header: `Preference ${rank}`,
                  value: (r: Row) => r.choices?.find((c) => c.rank === rank)?.course?.title ?? '',
                })),
                { header: 'Submitted', value: (r) => formatGvacDate(r.submitted_at, true) },
                { header: 'Allocated Course', value: (r) => r.allocation?.course?.title ?? '' },
                { header: 'Allocation Type', value: (r) => r.allocation?.allocation_type ?? '' },
              ]}
            />
            {autoAllocationEnabled && (
              <Button size="sm" variant="secondary" icon={Wand2} onClick={() => setConfirmAuto(true)}>
                Auto Allocate
              </Button>
            )}
          </>
        }
      />

      {/* Auto-allocation is deliberately framed as a secondary tool. */}
      {autoAllocationEnabled && unallocated > 0 && (
        <div className="glass rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-l-2 border-l-violet-500">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-violet-500 shrink-0" />
            <p className="text-xs font-semibold">
              {unallocated} student{unallocated === 1 ? '' : 's'} on this page {unallocated === 1 ? 'is' : 'are'} still
              unallocated.
              <span className="text-[hsl(var(--muted-foreground))] font-medium">
                {' '}Allocate manually, or let the system fill preference 1 → 4 for everyone remaining.
              </span>
            </p>
          </div>
        </div>
      )}

      <DataTable
        rows={data.rows}
        columns={columns}
        rowKey={(row) => row.id}
        loading={loading}
        onRowClick={(row) => setAllocating(row.student_id)}
        empty={{
          icon: ClipboardList,
          title: 'No preference requests',
          description:
            'Requests appear here as students submit their ranked course preferences. Try clearing your filters.',
        }}
        renderCard={(row) => (
          <div className="glass rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{row.student?.full_name ?? 'Unknown'}</p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                  {row.student?.roll_no ?? '—'} · {row.department ?? '—'}
                  {row.semester && ` · Sem ${row.semester}`}
                </p>
              </div>
              <GvacStatusBadge status={displayStatus(row)} size="sm" />
            </div>

            <ol className="space-y-1.5">
              {[1, 2, 3, 4].map((rank) => {
                const choice = row.choices?.find((c) => c.rank === rank)
                return (
                  <li key={rank} className="flex items-center gap-2">
                    <PriorityBadge rank={rank} compact />
                    <span className="text-[11px] font-semibold truncate">{choice?.course?.title ?? '—'}</span>
                  </li>
                )
              })}
            </ol>

            <Button size="sm" className="w-full" onClick={() => setAllocating(row.student_id)}>
              {row.allocation ? 'Review Allocation' : 'Allocate'}
            </Button>
          </div>
        )}
      />

      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={setPage} />

      <AllocationPanel
        studentId={allocating}
        allCourses={courses}
        onClose={() => setAllocating(null)}
        onChanged={load}
      />

      <ConfirmDialog
        open={confirmAuto}
        title="Auto-allocate remaining students?"
        description="Every student who has submitted preferences but has not been allocated will be placed in their highest-ranked course that still has a seat, working down from preference 1 to 4. Anyone who fits nowhere is waitlisted. Students you have already allocated by hand are not touched."
        confirmLabel="Run Auto Allocation"
        loading={autoRunning}
        onCancel={() => setConfirmAuto(false)}
        onConfirm={handleAutoAllocate}
      />
    </div>
  )
}
