'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Upload } from '@/components/ui/upload'
import { OptimizedImage } from '@/components/ui/optimized-image'
import { Button, ExportMenu, Field, FilterBar, Select, TextArea, TextInput } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { Sheet } from '@/components/gvac/sheet'
import { CourseStatusBadge, SeatMeter } from '@/components/gvac/badges'
import { DataTable, type Column } from '@/components/gvac/data-table'
import { createCourse, deleteCourse, listAdminCourses, updateCourse, type CourseInput } from '@/actions/gvac-admin'
import { COURSE_STATUS_META, GVAC_CATEGORIES, formatGvacDate, seatsLeft } from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'
import { BookOpen, ImageIcon, Pencil, Plus, Trash2 } from 'lucide-react'

const STATUSES = Object.keys(COURSE_STATUS_META)

const emptyForm: CourseInput = {
  code: '',
  title: '',
  shortDescription: '',
  description: '',
  imageUrl: null,
  imageFileId: null,
  category: 'Technology',
  department: '',
  durationWeeks: 8,
  schedule: '',
  venue: '',
  totalSeats: 30,
  facultyCoordinatorId: null,
  registrationStart: null,
  preferenceDeadline: null,
  courseStartDate: null,
  courseEndDate: null,
  status: 'draft',
}

function toForm(course: GvacCourse): CourseInput {
  return {
    id: course.id,
    code: course.code,
    title: course.title,
    shortDescription: course.short_description ?? '',
    description: course.description ?? '',
    imageUrl: course.image_url,
    imageFileId: course.image_file_id,
    category: course.category,
    department: course.department ?? '',
    durationWeeks: course.duration_weeks,
    schedule: course.schedule ?? '',
    venue: course.venue ?? '',
    totalSeats: course.total_seats,
    facultyCoordinatorId: course.faculty_coordinator_id,
    // <input type="datetime-local"> needs 'YYYY-MM-DDTHH:mm', not an ISO string.
    registrationStart: course.registration_start?.slice(0, 16) ?? null,
    preferenceDeadline: course.preference_deadline?.slice(0, 16) ?? null,
    courseStartDate: course.course_start_date,
    courseEndDate: course.course_end_date,
    status: course.status,
  }
}

export function AdminCoursesClient({
  initialCourses,
  faculty,
}: {
  initialCourses: GvacCourse[]
  faculty: { id: string; full_name: string; department?: string }[]
}) {
  const router = useRouter()
  const [courses, setCourses] = useState(initialCourses)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('all')

  const [form, setForm] = useState<CourseInput | null>(null)
  const [saving, setSaving] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<GvacCourse | null>(null)

  const refresh = async () => {
    setCourses(await listAdminCourses())
    router.refresh()
  }

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    return courses.filter((course) => {
      if (status !== 'all' && course.status !== status) return false
      if (category !== 'all' && course.category !== category) return false
      if (!term) return true
      return (
        course.title.toLowerCase().includes(term) ||
        course.code.toLowerCase().includes(term) ||
        (course.coordinator?.full_name ?? '').toLowerCase().includes(term)
      )
    })
  }, [courses, search, status, category])

  const patch = (updates: Partial<CourseInput>) => setForm((current) => (current ? { ...current, ...updates } : current))

  const handleSave = async () => {
    if (!form) return
    setSaving(true)
    const result = form.id ? await updateCourse(form) : await createCourse(form)
    setSaving(false)

    if (!result.success) return toast.error(result.error)
    toast.success(form.id ? 'Course updated' : 'Course created')
    setForm(null)
    refresh()
  }

  const handleDelete = async () => {
    if (!pendingDelete) return
    setSaving(true)
    const result = await deleteCourse(pendingDelete.id)
    setSaving(false)
    setPendingDelete(null)

    if (!result.success) return toast.error(result.error)
    toast.success('Course deleted')
    refresh()
  }

  const columns: Column<GvacCourse>[] = [
    {
      key: 'course',
      header: 'Course',
      render: (course) => (
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-9 h-9 rounded-lg overflow-hidden bg-blue-500/10 shrink-0 flex items-center justify-center">
            {course.image_url ? (
              <OptimizedImage src={course.image_url} alt="" width={72} height={72} className="w-full h-full" />
            ) : (
              <BookOpen className="w-4 h-4 text-blue-500/60" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">{course.title}</p>
            <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
              {course.code} · {course.category}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'coordinator',
      header: 'Coordinator',
      secondary: true,
      render: (course) => (
        <span className="text-xs">{course.coordinator?.full_name ?? <span className="text-[hsl(var(--muted-foreground))]">Unassigned</span>}</span>
      ),
    },
    {
      key: 'seats',
      header: 'Seats',
      className: 'min-w-[130px]',
      render: (course) => <SeatMeter course={course} />,
    },
    {
      key: 'start',
      header: 'Starts',
      secondary: true,
      render: (course) => <span className="text-xs tabular-nums">{formatGvacDate(course.course_start_date)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (course) => <CourseStatusBadge status={course.status} />,
    },
    {
      key: 'actions',
      header: '',
      className: 'w-20',
      render: (course) => (
        <div className="flex items-center gap-1 justify-end">
          <button
            onClick={() => setForm(toForm(course))}
            aria-label={`Edit ${course.title}`}
            className="p-1.5 rounded-lg hover:bg-blue-500/10 text-[hsl(var(--muted-foreground))] hover:text-blue-500 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setPendingDelete(course)}
            aria-label={`Delete ${course.title}`}
            className="p-1.5 rounded-lg hover:bg-red-500/10 text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by title, code or coordinator…"
        filters={[
          {
            key: 'status',
            label: 'Status',
            value: status,
            onChange: setStatus,
            options: [
              { value: 'all', label: 'All statuses' },
              ...STATUSES.map((value) => ({ value, label: COURSE_STATUS_META[value].label })),
            ],
          },
          {
            key: 'category',
            label: 'Category',
            value: category,
            onChange: setCategory,
            options: [
              { value: 'all', label: 'All categories' },
              ...GVAC_CATEGORIES.map((value) => ({ value, label: value })),
            ],
          },
        ]}
        actions={
          <>
            <ExportMenu
              rows={visible}
              filename="gvac-courses"
              title="GVAC Courses"
              columns={[
                { header: 'Code', value: (c) => c.code },
                { header: 'Title', value: (c) => c.title },
                { header: 'Category', value: (c) => c.category },
                { header: 'Coordinator', value: (c) => c.coordinator?.full_name ?? '' },
                { header: 'Total Seats', value: (c) => c.total_seats },
                { header: 'Allocated', value: (c) => c.allocated_seats },
                { header: 'Available', value: (c) => seatsLeft(c) },
                { header: 'Status', value: (c) => COURSE_STATUS_META[c.status]?.label ?? c.status },
                { header: 'Starts', value: (c) => c.course_start_date ?? '' },
              ]}
            />
            <Button size="sm" icon={Plus} onClick={() => setForm({ ...emptyForm })}>
              New Course
            </Button>
          </>
        }
      />

      <DataTable
        rows={visible}
        columns={columns}
        rowKey={(course) => course.id}
        empty={{
          icon: BookOpen,
          title: courses.length === 0 ? 'No courses yet' : 'No courses match your filters',
          description:
            courses.length === 0
              ? 'Create the first GVAC course to open this term’s catalogue.'
              : 'Try a different search term or clear the filters.',
          action:
            courses.length === 0 ? (
              <Button icon={Plus} onClick={() => setForm({ ...emptyForm })}>
                Create Course
              </Button>
            ) : undefined,
        }}
        renderCard={(course) => (
          <div className="glass rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">{course.title}</p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">
                  {course.code} · {course.coordinator?.full_name ?? 'Unassigned'}
                </p>
              </div>
              <CourseStatusBadge status={course.status} />
            </div>
            <SeatMeter course={course} />
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" className="flex-1" icon={Pencil} onClick={() => setForm(toForm(course))}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setPendingDelete(course)}>
                Delete
              </Button>
            </div>
          </div>
        )}
      />

      {/* Create / edit */}
      <Sheet
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? 'Edit course' : 'New course'}
        description={form?.id ? form.code : 'Publish a course to this term’s GVAC catalogue'}
        width="sm:max-w-[560px]"
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button className="flex-1" loading={saving} onClick={handleSave}>
              {form?.id ? 'Save Changes' : 'Create Course'}
            </Button>
          </div>
        }
      >
        {form && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Code" required>
                <TextInput
                  value={form.code}
                  onChange={(e) => patch({ code: e.target.value })}
                  placeholder="GVAC101"
                  maxLength={20}
                />
              </Field>
              <Field label="Title" required className="col-span-2">
                <TextInput
                  value={form.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder="AI & Machine Learning"
                  maxLength={140}
                />
              </Field>
            </div>

            <Field label="Short description" hint="One line shown on the course card.">
              <TextInput
                value={form.shortDescription ?? ''}
                onChange={(e) => patch({ shortDescription: e.target.value })}
                maxLength={180}
              />
            </Field>

            <Field label="Full description">
              <TextArea
                value={form.description ?? ''}
                onChange={(e) => patch({ description: e.target.value })}
                rows={4}
                maxLength={2000}
              />
            </Field>

            <Field label="Cover image">
              {form.imageUrl ? (
                <div className="flex items-center gap-3 rounded-xl border border-[hsl(var(--border))] p-2.5">
                  <OptimizedImage src={form.imageUrl} alt="" width={120} height={72} className="w-20 h-12 rounded-lg" />
                  <Button size="sm" variant="ghost" onClick={() => patch({ imageUrl: null, imageFileId: null })}>
                    Remove
                  </Button>
                </div>
              ) : (
                <Upload
                  folder="gvac-courses"
                  compact
                  accept="image/jpeg,image/png,image/webp"
                  label="Course cover"
                  onComplete={(result) => {
                    patch({ imageUrl: result.url, imageFileId: result.fileId })
                    toast.success('Image uploaded')
                  }}
                />
              )}
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Category" required>
                <Select
                  value={form.category}
                  onChange={(e) => patch({ category: e.target.value })}
                  options={GVAC_CATEGORIES.map((value) => ({ value, label: value }))}
                />
              </Field>
              <Field label="Department">
                <TextInput
                  value={form.department ?? ''}
                  onChange={(e) => patch({ department: e.target.value })}
                  placeholder="Open to all"
                />
              </Field>
            </div>

            <Field label="Faculty coordinator">
              <Select
                value={form.facultyCoordinatorId ?? ''}
                onChange={(e) => patch({ facultyCoordinatorId: e.target.value || null })}
                options={[
                  { value: '', label: 'Unassigned' },
                  ...faculty.map((member) => ({
                    value: member.id,
                    label: member.department ? `${member.full_name} — ${member.department}` : member.full_name,
                  })),
                ]}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Duration (weeks)" required>
                <TextInput
                  type="number"
                  min={1}
                  max={104}
                  value={form.durationWeeks}
                  onChange={(e) => patch({ durationWeeks: Number(e.target.value) })}
                />
              </Field>
              <Field label="Maximum seats" required>
                <TextInput
                  type="number"
                  min={0}
                  max={10000}
                  value={form.totalSeats}
                  onChange={(e) => patch({ totalSeats: Number(e.target.value) })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Schedule">
                <TextInput
                  value={form.schedule ?? ''}
                  onChange={(e) => patch({ schedule: e.target.value })}
                  placeholder="Mon & Wed, 3–5 PM"
                />
              </Field>
              <Field label="Venue">
                <TextInput
                  value={form.venue ?? ''}
                  onChange={(e) => patch({ venue: e.target.value })}
                  placeholder="Lab 204"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Registration starts">
                <TextInput
                  type="datetime-local"
                  value={form.registrationStart ?? ''}
                  onChange={(e) => patch({ registrationStart: e.target.value || null })}
                />
              </Field>
              <Field label="Preference deadline">
                <TextInput
                  type="datetime-local"
                  value={form.preferenceDeadline ?? ''}
                  onChange={(e) => patch({ preferenceDeadline: e.target.value || null })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Course start date">
                <TextInput
                  type="date"
                  value={form.courseStartDate ?? ''}
                  onChange={(e) => patch({ courseStartDate: e.target.value || null })}
                />
              </Field>
              <Field label="Course end date">
                <TextInput
                  type="date"
                  value={form.courseEndDate ?? ''}
                  onChange={(e) => patch({ courseEndDate: e.target.value || null })}
                />
              </Field>
            </div>

            <Field label="Status" required hint="Drafts are hidden from students.">
              <Select
                value={form.status}
                onChange={(e) => patch({ status: e.target.value })}
                options={STATUSES.map((value) => ({ value, label: COURSE_STATUS_META[value].label }))}
              />
            </Field>

            <div className="flex items-center gap-2 text-[11px] text-[hsl(var(--muted-foreground))] pt-1">
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              Courses without a cover image fall back to a branded placeholder.
            </div>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this course?"
        description={`“${pendingDelete?.title}” and all of its sessions, attendance and resources will be permanently removed.`}
        confirmLabel="Delete Course"
        tone="danger"
        loading={saving}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
