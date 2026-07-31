'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, ExportMenu, FilterBar, Pagination } from '@/components/gvac/controls'
import { DataTable, type Column } from '@/components/gvac/data-table'
import { AllocationPanel } from '@/components/gvac/allocation-panel'
import { GvacStatusBadge } from '@/components/gvac/badges'
import { listGvacStudents } from '@/actions/gvac-admin'
import { GVAC_STATUS, formatGvacDate } from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'
import { Users } from 'lucide-react'

const PAGE_SIZE = 20

interface StudentRow {
  id: string
  full_name: string
  roll_no: string | null
  avatar_url: string | null
  department: string | null
  semester: string | null
  email: string | null
  submission: { status: string; submitted_at: string } | null
  allocation: { status: string; allocation_type: string; course: { id: string; title: string; code: string } | null } | null
}

function statusOf(row: StudentRow): string {
  if (row.allocation) {
    if (row.allocation.status === 'waitlisted') return GVAC_STATUS.WAITLISTED
    if (row.allocation.status === 'rejected') return GVAC_STATUS.REJECTED
    if (row.allocation.status === 'completed') return GVAC_STATUS.COURSE_COMPLETED
    if (row.allocation.allocation_type === 'auto') return GVAC_STATUS.AUTO_ALLOCATED
    if (row.allocation.allocation_type === 'override') return GVAC_STATUS.OVERRIDE_ALLOCATED
    return GVAC_STATUS.MANUALLY_ALLOCATED
  }
  if (row.submission) return GVAC_STATUS.PREFERENCE_SUBMITTED
  return GVAC_STATUS.DRAFT
}

export function AdminStudentsClient({
  initialStudents,
  courses,
}: {
  initialStudents: StudentRow[]
  courses: GvacCourse[]
}) {
  const [students, setStudents] = useState(initialStudents)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('all')
  const [state, setState] = useState('all')
  const [page, setPage] = useState(1)
  const [allocating, setAllocating] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setStudents((await listGvacStudents({ search, department })) as StudentRow[])
    setLoading(false)
  }, [search, department])

  useEffect(() => {
    load()
  }, [load])

  /** Changing a filter invalidates the current page number. */
  const withPageReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    setPage(1)
  }

  const departments = useMemo(() => {
    const set = new Set(students.map((s) => s.department).filter(Boolean) as string[])
    return ['all', ...Array.from(set).sort()]
  }, [students])

  const filtered = useMemo(() => {
    if (state === 'all') return students
    if (state === 'not_submitted') return students.filter((s) => !s.submission)
    if (state === 'submitted') return students.filter((s) => s.submission && !s.allocation)
    if (state === 'allocated') return students.filter((s) => s.allocation?.status === 'allocated')
    if (state === 'waitlisted') return students.filter((s) => s.allocation?.status === 'waitlisted')
    return students
  }, [students, state])

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const columns: Column<StudentRow>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (row) => (
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center text-[10px] font-bold shrink-0 overflow-hidden">
            {row.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={row.avatar_url} alt="" className="w-full h-full object-cover" />
            ) : (
              row.full_name.slice(0, 2).toUpperCase()
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">{row.full_name}</p>
            <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">{row.roll_no ?? '—'}</p>
          </div>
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
    {
      key: 'submitted',
      header: 'Submitted',
      secondary: true,
      render: (row) => (
        <span className="text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums whitespace-nowrap">
          {row.submission ? formatGvacDate(row.submission.submitted_at) : '—'}
        </span>
      ),
    },
    {
      key: 'course',
      header: 'Allocated Course',
      render: (row) =>
        row.allocation?.course ? (
          <span className="text-xs font-semibold truncate">{row.allocation.course.title}</span>
        ) : (
          <span className="text-xs text-[hsl(var(--muted-foreground))]">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <GvacStatusBadge status={statusOf(row)} size="sm" />,
    },
    {
      key: 'action',
      header: '',
      className: 'text-right',
      render: (row) => (
        <Button
          size="sm"
          variant="secondary"
          disabled={!row.submission && !row.allocation}
          onClick={(e) => {
            e.stopPropagation()
            setAllocating(row.id)
          }}
        >
          Manage
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <FilterBar
        search={search}
        onSearchChange={withPageReset(setSearch)}
        searchPlaceholder="Search name or roll number…"
        filters={[
          {
            key: 'department',
            label: 'Department',
            value: department,
            onChange: withPageReset(setDepartment),
            options: departments.map((value) => ({ value, label: value === 'all' ? 'All departments' : value })),
          },
          {
            key: 'state',
            label: 'GVAC state',
            value: state,
            onChange: withPageReset(setState),
            options: [
              { value: 'all', label: 'All students' },
              { value: 'not_submitted', label: 'Not submitted' },
              { value: 'submitted', label: 'Awaiting allocation' },
              { value: 'allocated', label: 'Allocated' },
              { value: 'waitlisted', label: 'Waitlisted' },
            ],
          },
        ]}
        actions={
          <ExportMenu
            rows={filtered}
            filename="gvac-students"
            title="GVAC Student Directory"
            columns={[
              { header: 'Name', value: (r) => r.full_name },
              { header: 'Roll No', value: (r) => r.roll_no ?? '' },
              { header: 'Email', value: (r) => r.email ?? '' },
              { header: 'Department', value: (r) => r.department ?? '' },
              { header: 'Semester', value: (r) => r.semester ?? '' },
              { header: 'Submitted', value: (r) => (r.submission ? formatGvacDate(r.submission.submitted_at) : '') },
              { header: 'Allocated Course', value: (r) => r.allocation?.course?.title ?? '' },
              { header: 'Allocation Type', value: (r) => r.allocation?.allocation_type ?? '' },
              { header: 'Status', value: (r) => r.allocation?.status ?? r.submission?.status ?? 'not submitted' },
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
          icon: Users,
          title: 'No students found',
          description: 'Try a different search term, department or GVAC state.',
        }}
        renderCard={(row) => (
          <div className="glass rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{row.full_name}</p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                  {row.roll_no ?? '—'} · {row.department ?? '—'}
                </p>
              </div>
              <GvacStatusBadge status={statusOf(row)} size="sm" />
            </div>
            {row.allocation?.course && (
              <p className="text-xs font-semibold truncate">{row.allocation.course.title}</p>
            )}
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              disabled={!row.submission && !row.allocation}
              onClick={() => setAllocating(row.id)}
            >
              Manage Allocation
            </Button>
          </div>
        )}
      />

      <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />

      <AllocationPanel
        studentId={allocating}
        allCourses={courses}
        onClose={() => setAllocating(null)}
        onChanged={load}
      />
    </div>
  )
}
