'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CourseCard } from '@/components/gvac/course-card'
import { CourseDetailsModal } from '@/components/gvac/course-details-modal'
import { PreferenceBoard, SubmittedPreferenceList } from '@/components/gvac/preference-board'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { FilterBar, Panel } from '@/components/gvac/controls'
import { GvacStatusBadge, PriorityBadge } from '@/components/gvac/badges'
import { EmptyState } from '@/components/ui/empty-state'
import { submitPreferences, withdrawPreferences } from '@/actions/gvac'
import { formatGvacDate, isWindowOpen, stageStatus } from '@/lib/gvac'
import { cn } from '@/lib/utils'
import type { GvacCourse, GvacStudentContext } from '@/types/gvac'
import { BookOpen, CheckCircle2, Layers, Lock, SearchX } from 'lucide-react'

export function PreferencesClient({
  context,
  courses,
}: {
  context: GvacStudentContext
  courses: GvacCourse[]
}) {
  const router = useRouter()
  const required = context.settings?.required_preferences ?? 4
  const locked = !context.canEditPreferences

  // Seed the board from what was already submitted so an edit starts where
  // the student left off rather than from an empty list.
  const initial = useMemo(() => {
    const submitted = context.submission?.choices ?? []
    return submitted
      .slice()
      .sort((a, b) => a.rank - b.rank)
      .map((choice) => courses.find((c) => c.id === choice.course_id) ?? (choice.course as GvacCourse))
      .filter(Boolean) as GvacCourse[]
  }, [context.submission, courses])

  const [selected, setSelected] = useState<GvacCourse[]>(initial)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [activeTab, setActiveTab] = useState<'catalogue' | 'preferences'>('catalogue')
  const [details, setDetails] = useState<GvacCourse | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const selectedIds = useMemo(() => new Map(selected.map((c, i) => [c.id, i + 1])), [selected])

  /** True when the board differs from what is stored — gates the submit button. */
  const dirty = useMemo(() => {
    const submitted = (context.submission?.choices ?? [])
      .slice()
      .sort((a, b) => a.rank - b.rank)
      .map((c) => c.course_id)
    if (submitted.length !== selected.length) return true
    return selected.some((course, index) => course.id !== submitted[index])
  }, [context.submission, selected])

  const categories = useMemo(() => {
    const set = new Set(courses.map((c) => c.category).filter(Boolean))
    return ['all', ...Array.from(set).sort()]
  }, [courses])

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    return courses.filter((course) => {
      if (category === 'my_preferences') {
        if (!selectedIds.has(course.id)) return false
      } else if (category !== 'all' && course.category !== category) {
        return false
      }
      if (!term) return true
      return (
        course.title.toLowerCase().includes(term) ||
        course.code.toLowerCase().includes(term) ||
        (course.short_description ?? '').toLowerCase().includes(term) ||
        (course.coordinator?.full_name ?? '').toLowerCase().includes(term)
      )
    })
  }, [courses, search, category, selectedIds])

  const toggle = (course: GvacCourse) => {
    if (locked) return
    setSelected((current) => {
      if (current.some((c) => c.id === course.id)) {
        return current.filter((c) => c.id !== course.id)
      }
      if (current.length >= required) {
        toast.error(`You can select only ${required} preferences. Remove one first.`)
        return current
      }
      return [...current, course]
    })
  }

  const handleSubmit = async () => {
    setSubmitting(true)
    const result = await submitPreferences(selected.map((c) => c.id))
    setSubmitting(false)
    setConfirming(false)

    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success('Preferences submitted successfully')
    router.refresh()
  }

  const handleWithdraw = async () => {
    setSubmitting(true)
    const result = await withdrawPreferences()
    setSubmitting(false)
    setWithdrawing(false)

    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success('Submission withdrawn')
    setSelected([])
    router.refresh()
  }

  const windowOpen = isWindowOpen(context.settings)

  return (
    <div className="space-y-4">
      {/* Submission status banner */}
      {context.submission && (
        <section className="glass rounded-2xl p-5 animate-fade-in border-l-2 border-l-emerald-500">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold tracking-tight">Preferences Submitted Successfully</h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                  Submitted {formatGvacDate(context.submission.submitted_at, true)} ·{' '}
                  {context.canEditPreferences
                    ? 'You may still edit until the deadline.'
                    : 'Editing is now closed.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                Current Status
              </span>
              <GvacStatusBadge status={stageStatus(context.stage, context.allocation)} />
              {context.canEditPreferences && (
                <button
                  onClick={() => setWithdrawing(true)}
                  className="text-[11px] font-bold text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-colors px-2 py-1 rounded-lg hover:bg-red-500/10"
                >
                  Withdraw
                </button>
              )}
            </div>
          </div>

          {!context.canEditPreferences && context.submission.choices && (
            <div className="mt-4 pt-4 border-t border-[hsl(var(--border)/0.4)]">
              <SubmittedPreferenceList choices={context.submission.choices as any} />
            </div>
          )}
        </section>
      )}

      {/* Window closed and nothing submitted */}
      {!windowOpen && !context.submission && (
        <Panel>
          <EmptyState
            icon={Lock}
            title="The preference window is closed"
            description="Course preferences can only be submitted while the window is open. Watch your notifications for the next round."
          />
        </Panel>
      )}

      {(windowOpen || context.submission) && (
        <div className="space-y-4">
          {/* View Segmented Tabs Partition */}
          <div className="flex items-center gap-1.5 p-1 rounded-2xl glass border border-[hsl(var(--border)/0.6)] w-full sm:w-fit">
            <button
              type="button"
              onClick={() => setActiveTab('catalogue')}
              className={cn(
                'flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2',
                activeTab === 'catalogue'
                  ? 'bg-blue-500 text-white shadow-md'
                  : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)]'
              )}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>All Courses</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('preferences')
                const boardEl = document.getElementById('preference-board-container')
                if (boardEl) boardEl.scrollIntoView({ behavior: 'smooth' })
              }}
              className={cn(
                'flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2',
                activeTab === 'preferences'
                  ? 'bg-blue-500 text-white shadow-md'
                  : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)]'
              )}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>My Preferences</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            {/* Catalogue */}
            <div className={cn(
              'lg:col-span-2 space-y-4 order-1 lg:order-1',
              activeTab === 'preferences' && 'hidden lg:block'
            )}>
              <FilterBar
                search={search}
                onSearchChange={setSearch}
                searchPlaceholder="Search courses…"
                filters={[
                  {
                    key: 'category',
                    label: 'Category',
                    value: category,
                    onChange: setCategory,
                    options: [
                      { value: 'all', label: 'All categories' },
                      { value: 'my_preferences', label: '⭐️ My Preferences' },
                      ...categories
                        .filter((c) => c !== 'all')
                        .map((value) => ({
                          value,
                          label: value,
                        })),
                    ],
                  },
                ]}
              />

              {visible.length === 0 ? (
                <Panel>
                  <EmptyState
                    icon={courses.length === 0 ? BookOpen : SearchX}
                    title={
                      category === 'my_preferences' && selected.length === 0
                        ? 'No preferences selected yet'
                        : courses.length === 0
                          ? 'No courses published yet'
                          : 'No courses match your filters'
                    }
                    description={
                      category === 'my_preferences' && selected.length === 0
                        ? 'Select courses from the catalogue to add them to your preference ranking.'
                        : courses.length === 0
                          ? 'The GVAC office has not published this term’s catalogue. Check back soon.'
                          : 'Try a different search term or clear the category filter.'
                    }
                  />
                </Panel>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {visible.map((course, index) => (
                    <CourseCard
                      key={course.id}
                      course={course}
                      index={index}
                      selectedRank={selectedIds.get(course.id) ?? null}
                      onToggle={locked ? undefined : toggle}
                      onViewDetails={setDetails}
                      disabled={locked || selected.length >= required}
                      disabledReason={
                        locked ? 'The preference window is closed.' : `You have already selected ${required} courses.`
                      }
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Ranked board */}
            <div className={cn(
              'lg:col-span-1 order-2 lg:order-2',
              activeTab === 'catalogue' && 'hidden lg:block'
            )}>
              <PreferenceBoard
                selected={selected}
                required={required}
                locked={locked}
                submitting={submitting}
                dirty={dirty}
                submission={context.submission}
                stage={context.stage}
                allocation={context.allocation}
                canEditPreferences={context.canEditPreferences}
                onWithdraw={() => setWithdrawing(true)}
                onReorder={setSelected}
                onRemove={(id) => setSelected((current) => current.filter((c) => c.id !== id))}
                onSubmit={() => setConfirming(true)}
              />
            </div>
          </div>
        </div>
      )}

      <CourseDetailsModal
        course={details}
        onClose={() => setDetails(null)}
        selectedRank={details ? selectedIds.get(details.id) ?? null : null}
        onToggle={locked ? undefined : toggle}
        toggleDisabled={locked || selected.length >= required}
        toggleDisabledReason={locked ? 'The preference window is closed.' : `Only ${required} preferences allowed.`}
      />

      <ConfirmDialog
        open={confirming}
        title="Submit these preferences?"
        description={`Your ${required} choices will be sent to the GVAC office for allocation. You can edit them until the deadline, but not after.`}
        confirmLabel="Confirm & Submit"
        loading={submitting}
        onCancel={() => setConfirming(false)}
        onConfirm={handleSubmit}
      >
        <ol className="space-y-2 py-1">
          {selected.map((course, index) => (
            <li
              key={course.id}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)]"
            >
              <PriorityBadge rank={index + 1} compact />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{course.title}</p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">{course.code}</p>
              </div>
            </li>
          ))}
        </ol>
      </ConfirmDialog>

      <ConfirmDialog
        open={withdrawing}
        title="Withdraw your submission?"
        description="Your ranked preferences will be deleted and you will drop out of this allocation round. You can submit again while the window is open."
        confirmLabel="Withdraw"
        tone="danger"
        loading={submitting}
        onCancel={() => setWithdrawing(false)}
        onConfirm={handleWithdraw}
      />
    </div>
  )
}
