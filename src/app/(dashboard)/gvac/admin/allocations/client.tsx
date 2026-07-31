'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button, ExportMenu, FilterBar, Pagination } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { DataTable, type Column } from '@/components/gvac/data-table'
import { AllocationPanel } from '@/components/gvac/allocation-panel'
import { GvacStatusBadge } from '@/components/gvac/badges'
import { listAllocations, revokeAllocation } from '@/actions/gvac-admin'
import { issueCertificates } from '@/actions/gvac-faculty'
import { GVAC_STATUS, formatGvacDate } from '@/lib/gvac'
import type { GvacAllocation, GvacCourse } from '@/types/gvac'
import { Award, GraduationCap, Undo2 } from 'lucide-react'

const PAGE_SIZE = 15

const TYPE_LABEL: Record<string, string> = {
  manual: 'Manual',
  auto: 'Auto',
  override: 'Override',
}

function statusOf(allocation: GvacAllocation): string {
  if (allocation.status === 'waitlisted') return GVAC_STATUS.WAITLISTED
  if (allocation.status === 'rejected') return GVAC_STATUS.REJECTED
  if (allocation.status === 'completed') return GVAC_STATUS.COURSE_COMPLETED
  if (allocation.allocation_type === 'auto') return GVAC_STATUS.AUTO_ALLOCATED
  if (allocation.allocation_type === 'override') return GVAC_STATUS.OVERRIDE_ALLOCATED
  return GVAC_STATUS.MANUALLY_ALLOCATED
}

export function AdminAllocationsClient({
  initialAllocations,
  courses,
}: {
  initialAllocations: GvacAllocation[]
  courses: GvacCourse[]
}) {
  const [rows, setRows] = useState(initialAllocations)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [courseId, setCourseId] = useState('all')
  const [status, setStatus] = useState('all')
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)

  const [reviewing, setReviewing] = useState<string | null>(null)
  const [pendingRevoke, setPendingRevoke] = useState<GvacAllocation | null>(null)
  const [certifyingAllocation, setCertifyingAllocation] = useState<GvacAllocation | null>(null)
  const [completionDate, setCompletionDate] = useState(new Date().toISOString().slice(0, 10))
  const [working, setWorking] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setRows(await listAllocations({ search, courseId, status, type }))
    setLoading(false)
  }, [search, courseId, status, type])

  useEffect(() => {
    load()
  }, [load])

  /** Changing a filter invalidates the current page number. */
  const withPageReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  const handleRevoke = async () => {
    if (!pendingRevoke) return
    setWorking(true)
    const result = await revokeAllocation(pendingRevoke.student_id)
    setWorking(false)
    setPendingRevoke(null)

    if (!result.success) return toast.error(result.error)
    toast.success('Allocation revoked — the student returns to the queue')
    load()
  }

  const handleIssueCertificate = async () => {
    if (!certifyingAllocation || !certifyingAllocation.course_id) return
    setWorking(true)
    const result = await issueCertificates(
      certifyingAllocation.course_id,
      [certifyingAllocation.student_id],
      completionDate
    )
    setWorking(false)
    setCertifyingAllocation(null)

    if (!result.success) return toast.error(result.error)
    toast.success(`Certificate issued for ${certifyingAllocation.student?.full_name ?? 'student'}`)
    load()
  }

  const paged = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const columns: Column<GvacAllocation>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-xs font-bold truncate">{row.student?.full_name ?? 'Unknown'}</p>
          <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
            {row.student?.roll_no ?? '—'}
            {row.student?.department && ` · ${row.student.department}`}
          </p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      render: (row) =>
        row.course ? (
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{row.course.title}</p>
            <p className="text-[11px] text-[hsl(var(--muted-foreground))]">{row.course.code}</p>
          </div>
        ) : (
          <span className="text-xs text-[hsl(var(--muted-foreground))]">No course</span>
        ),
    },
    {
      key: 'type',
      header: 'Type',
      secondary: true,
      render: (row) => (
        <span className="text-xs font-semibold">
          {TYPE_LABEL[row.allocation_type] ?? row.allocation_type}
          {row.preference_rank && (
            <span className="text-[hsl(var(--muted-foreground))] font-medium"> · P{row.preference_rank}</span>
          )}
        </span>
      ),
    },
    {
      key: 'by',
      header: 'Allocated By',
      secondary: true,
      render: (row) => (
        <div className="min-w-0">
          <p className="text-[11px] font-semibold truncate">{row.allocator?.full_name ?? 'System'}</p>
          <p className="text-[10px] text-[hsl(var(--muted-foreground))] tabular-nums">
            {formatGvacDate(row.allocated_at, true)}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <GvacStatusBadge status={statusOf(row)} size="sm" />,
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center gap-1 justify-end">
          {row.status === 'allocated' && row.course_id && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setCertifyingAllocation(row)
              }}
              title="Issue Certificate"
              className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1 text-xs font-bold shrink-0"
            >
              <Award className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Issue Cert</span>
            </button>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation()
              setReviewing(row.student_id)
            }}
          >
            Change
          </Button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              setPendingRevoke(row)
            }}
            aria-label={`Revoke allocation for ${row.student?.full_name ?? 'student'}`}
            className="p-1.5 rounded-lg hover:bg-red-500/10 text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <FilterBar
        search={search}
        onSearchChange={withPageReset(setSearch)}
        searchPlaceholder="Search student name or roll number…"
        filters={[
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
            options: [
              { value: 'all', label: 'All statuses' },
              { value: 'allocated', label: 'Allocated' },
              { value: 'waitlisted', label: 'Waitlisted' },
              { value: 'completed', label: 'Completed' },
              { value: 'rejected', label: 'Rejected' },
            ],
          },
          {
            key: 'type',
            label: 'Type',
            value: type,
            onChange: withPageReset(setType),
            options: [
              { value: 'all', label: 'All types' },
              { value: 'manual', label: 'Manual' },
              { value: 'auto', label: 'Auto' },
              { value: 'override', label: 'Override' },
            ],
          },
        ]}
        actions={
          <ExportMenu
            rows={rows}
            filename="gvac-allocations"
            title="GVAC Allocations"
            columns={[
              { header: 'Student', value: (r) => r.student?.full_name ?? '' },
              { header: 'Roll No', value: (r) => r.student?.roll_no ?? '' },
              { header: 'Department', value: (r) => r.student?.department ?? '' },
              { header: 'Semester', value: (r) => r.student?.semester ?? '' },
              { header: 'Course', value: (r) => r.course?.title ?? '' },
              { header: 'Course Code', value: (r) => r.course?.code ?? '' },
              { header: 'Type', value: (r) => TYPE_LABEL[r.allocation_type] ?? r.allocation_type },
              { header: 'Preference', value: (r) => r.preference_rank ?? '' },
              { header: 'Status', value: (r) => r.status },
              { header: 'Reason', value: (r) => r.reason ?? '' },
              { header: 'Allocated By', value: (r) => r.allocator?.full_name ?? '' },
              { header: 'Allocated At', value: (r) => formatGvacDate(r.allocated_at, true) },
            ]}
          />
        }
      />

      <DataTable
        rows={paged}
        columns={columns}
        rowKey={(row) => row.id}
        loading={loading}
        empty={{
          icon: GraduationCap,
          title: 'No allocations yet',
          description: 'Allocations appear here once the GVAC office starts placing students into courses.',
        }}
        renderCard={(row) => (
          <div className="glass rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{row.student?.full_name ?? 'Unknown'}</p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                  {row.student?.roll_no ?? '—'} · {row.course?.title ?? 'No course'}
                </p>
              </div>
              <GvacStatusBadge status={statusOf(row)} size="sm" />
            </div>
            <Button size="sm" variant="secondary" className="w-full" onClick={() => setReviewing(row.student_id)}>
              Change Allocation
            </Button>
          </div>
        )}
      />

      <Pagination page={page} pageSize={PAGE_SIZE} total={rows.length} onPageChange={setPage} />

      <AllocationPanel
        studentId={reviewing}
        allCourses={courses}
        onClose={() => setReviewing(null)}
        onChanged={load}
      />

      <ConfirmDialog
        open={Boolean(pendingRevoke)}
        title="Revoke this allocation?"
        description={`${pendingRevoke?.student?.full_name ?? 'This student'} will lose their seat in ${
          pendingRevoke?.course?.title ?? 'the course'
        }, the seat is returned to the pool, and they go back into the allocation queue.`}
        confirmLabel="Revoke"
        tone="danger"
        loading={working}
        onCancel={() => setPendingRevoke(null)}
        onConfirm={handleRevoke}
      />

      <ConfirmDialog
        open={Boolean(certifyingAllocation)}
        title="Issue Course Certificate?"
        description={`Issue an official GVAC completion certificate to ${certifyingAllocation?.student?.full_name ?? 'the student'} for ${certifyingAllocation?.course?.title ?? 'the course'}.`}
        confirmLabel="Issue Certificate"
        loading={working}
        onCancel={() => setCertifyingAllocation(null)}
        onConfirm={handleIssueCertificate}
      >
        <div className="mt-3 space-y-1 text-left">
          <label className="text-xs font-bold text-[hsl(var(--muted-foreground))]">Completion Date</label>
          <input
            type="date"
            value={completionDate}
            onChange={(e) => setCompletionDate(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-xs font-semibold"
          />
        </div>
      </ConfirmDialog>
    </div>
  )
}
