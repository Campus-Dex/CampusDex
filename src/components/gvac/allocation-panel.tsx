'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Sheet } from '@/components/gvac/sheet'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { Button, Field, Select, TextArea, TextInput } from '@/components/gvac/controls'
import { GvacStatusBadge, PriorityBadge, SeatsLeftPill } from '@/components/gvac/badges'
import { Skeleton } from '@/components/ui/skeleton'
import { getPriorityMeta, isCourseFull, seatsLeft, stageStatus, deriveStage } from '@/lib/gvac'
import { allocateStudent, getAllocationCandidate, revokeAllocation, waitlistStudent } from '@/actions/gvac-admin'
import type { GvacAllocation, GvacCourse, GvacSubmission } from '@/types/gvac'
import { AlertTriangle, Check, Clock, Sparkles, Undo2, UserRoundX } from 'lucide-react'

interface Candidate {
  student: any
  submission: GvacSubmission | null
  allocation: GvacAllocation | null
}

/**
 * Manual allocation — the module's primary workflow.
 *
 * The panel puts the student's own four choices first, marks the highest one
 * that still has a seat as *recommended*, and only then offers the override
 * path (any course, mandatory written reason).
 */
export function AllocationPanel({
  studentId,
  allCourses,
  onClose,
  onChanged,
}: {
  studentId: string | null
  allCourses: GvacCourse[]
  onClose: () => void
  onChanged: () => void
}) {
  const [candidate, setCandidate] = useState<Candidate | null>(null)
  const [loading, setLoading] = useState(false)
  const [pendingCourse, setPendingCourse] = useState<{ course: GvacCourse; rank: number | null } | null>(null)
  const [working, setWorking] = useState(false)

  // Override form
  const [overrideOpen, setOverrideOpen] = useState(false)
  const [overrideSearch, setOverrideSearch] = useState('')
  const [overrideCourseId, setOverrideCourseId] = useState('')
  const [overrideReason, setOverrideReason] = useState('')

  useEffect(() => {
    if (!studentId) {
      setCandidate(null)
      return
    }
    let cancelled = false
    setLoading(true)
    setOverrideOpen(false)
    setOverrideCourseId('')
    setOverrideReason('')
    setOverrideSearch('')

    getAllocationCandidate(studentId)
      .then((data) => {
        if (!cancelled) setCandidate(data as Candidate)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [studentId])

  const choices = candidate?.submission?.choices ?? []

  /**
   * The recommendation: the student's highest-ranked preference that still has
   * a free seat. When preference 1 is full this is exactly the "automatically
   * recommend the next available preference" rule.
   */
  const recommendedRank = useMemo(() => {
    const open = choices.find((choice) => choice.course && !isCourseFull(choice.course))
    return open?.rank ?? null
  }, [choices])

  const overrideMatches = useMemo(() => {
    const term = overrideSearch.trim().toLowerCase()
    const chosen = new Set(choices.map((c) => c.course_id))
    return allCourses
      .filter((course) => !chosen.has(course.id))
      .filter((course) =>
        term ? course.title.toLowerCase().includes(term) || course.code.toLowerCase().includes(term) : true
      )
      .slice(0, 40)
  }, [allCourses, overrideSearch, choices])

  const refresh = async () => {
    if (!studentId) return
    setCandidate((await getAllocationCandidate(studentId)) as Candidate)
    onChanged()
  }

  const confirmAllocate = async () => {
    if (!studentId || !pendingCourse) return
    setWorking(true)
    const result = await allocateStudent({
      studentId,
      courseId: pendingCourse.course.id,
      allocationType: pendingCourse.rank ? 'manual' : 'override',
      preferenceRank: pendingCourse.rank,
      reason: pendingCourse.rank ? null : overrideReason,
    })
    setWorking(false)

    if (!result.success) {
      toast.error(result.error)
      return
    }
    toast.success(`Allocated to ${pendingCourse.course.title}`)
    setPendingCourse(null)
    setOverrideOpen(false)
    setOverrideReason('')
    setOverrideCourseId('')
    await refresh()
  }

  const handleWaitlist = async () => {
    if (!studentId) return
    setWorking(true)
    const result = await waitlistStudent(studentId)
    setWorking(false)
    if (!result.success) return toast.error(result.error)
    toast.success('Student moved to the waitlist')
    await refresh()
  }

  const handleRevoke = async () => {
    if (!studentId) return
    setWorking(true)
    const result = await revokeAllocation(studentId)
    setWorking(false)
    if (!result.success) return toast.error(result.error)
    toast.success('Allocation revoked')
    await refresh()
  }

  const student = candidate?.student
  const allocation = candidate?.allocation ?? null

  return (
    <>
      <Sheet
        open={Boolean(studentId)}
        onClose={onClose}
        title={student?.full_name ?? 'Allocate course'}
        description={student ? [student.roll_no, student.department, student.semester && `Sem ${student.semester}`].filter(Boolean).join(' · ') : undefined}
        width="sm:max-w-[520px]"
        footer={
          candidate && !loading ? (
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                icon={Clock}
                disabled={working || allocation?.status === 'waitlisted'}
                onClick={handleWaitlist}
              >
                Waitlist
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="flex-1"
                icon={allocation ? Undo2 : UserRoundX}
                disabled={working || !allocation}
                onClick={handleRevoke}
              >
                Revoke Allocation
              </Button>
            </div>
          ) : undefined
        }
      >
        {loading && (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-20 w-full rounded-xl" />
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        )}

        {!loading && candidate && (
          <>
            {/* Current allocation */}
            <section className="rounded-xl bg-[hsl(var(--muted)/0.45)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                  Current Allocation
                </h3>
                <GvacStatusBadge
                  size="sm"
                  status={stageStatus(deriveStage(null, candidate.submission, allocation), allocation)}
                />
              </div>

              {allocation?.course ? (
                <div className="space-y-1">
                  <p className="text-sm font-bold">{allocation.course.title}</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    {allocation.allocation_type === 'override'
                      ? 'Override allocation'
                      : allocation.allocation_type === 'auto'
                        ? `Auto-allocated from preference ${allocation.preference_rank ?? '—'}`
                        : `Manually allocated${allocation.preference_rank ? ` · preference ${allocation.preference_rank}` : ''}`}
                    {allocation.allocator?.full_name && ` · by ${allocation.allocator.full_name}`}
                  </p>
                  {allocation.reason && (
                    <p className="text-xs text-[hsl(var(--muted-foreground))] italic leading-relaxed pt-1">
                      “{allocation.reason}”
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">
                  {allocation?.status === 'waitlisted'
                    ? 'On the waitlist — no course assigned yet.'
                    : 'Not allocated yet. Pick one of the preferences below.'}
                </p>
              )}
            </section>

            {/* Submitted preferences */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                  Submitted Preferences
                </h3>
                {candidate.submission && (
                  <span className="text-[11px] text-[hsl(var(--muted-foreground))]">
                    {new Date(candidate.submission.submitted_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                )}
              </div>

              {choices.length === 0 && (
                <p className="text-xs text-[hsl(var(--muted-foreground))] py-4 text-center">
                  This student has not submitted any preferences.
                </p>
              )}

              {choices.map((choice) => {
                const course = choice.course
                if (!course) return null
                const meta = getPriorityMeta(choice.rank)
                const full = isCourseFull(course)
                const isCurrent = allocation?.course_id === course.id
                const recommended = choice.rank === recommendedRank && !isCurrent

                return (
                  <div
                    key={choice.id}
                    className={cn(
                      'rounded-xl border p-3.5 transition-all',
                      recommended
                        ? cn('border-transparent ring-2', meta.ring, 'bg-[hsl(var(--card))]')
                        : 'border-[hsl(var(--border))] bg-[hsl(var(--card))]',
                      full && !isCurrent && 'opacity-70'
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <PriorityBadge rank={choice.rank} />
                          {recommended && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-blue-500">
                              <Sparkles className="w-3 h-3" />
                              Recommended
                            </span>
                          )}
                          {isCurrent && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                              <Check className="w-3 h-3" />
                              Allocated
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold leading-snug">{course.title}</p>
                        <p className="text-[11px] text-[hsl(var(--muted-foreground))]">
                          {course.code} · {course.coordinator?.full_name ?? 'No coordinator'}
                        </p>
                      </div>

                      <SeatsLeftPill course={course} />
                    </div>

                    <div className="mt-3">
                      {full && !isCurrent ? (
                        <Button variant="secondary" size="sm" className="w-full" disabled icon={AlertTriangle}>
                          Full
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant={isCurrent ? 'secondary' : recommended ? 'success' : 'primary'}
                          className="w-full"
                          disabled={isCurrent || working}
                          onClick={() => setPendingCourse({ course, rank: choice.rank })}
                        >
                          {isCurrent ? 'Currently Allocated' : 'Allocate'}
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}

              {choices.length > 0 && recommendedRank === null && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 px-3.5 py-3 text-xs text-amber-600 dark:text-amber-400 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  Every submitted preference is full. Use an override allocation or move the student to the waitlist.
                </div>
              )}
            </section>

            {/* Override */}
            <section className="space-y-2.5">
              <button
                onClick={() => setOverrideOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left"
                aria-expanded={overrideOpen}
              >
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                  Override Allocation
                </h3>
                <span className="text-[11px] font-bold text-blue-500">{overrideOpen ? 'Hide' : 'Open'}</span>
              </button>

              {overrideOpen && (
                <div className="space-y-3 rounded-xl border border-dashed border-[hsl(var(--border))] p-3.5 animate-fade-in">
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))] leading-relaxed">
                    Allocate any course, including ones the student did not choose. The reason is recorded against
                    the allocation along with your name and the timestamp.
                  </p>

                  <Field label="Search course">
                    <TextInput
                      value={overrideSearch}
                      onChange={(e) => setOverrideSearch(e.target.value)}
                      placeholder="Course name or code"
                    />
                  </Field>

                  <Field label="Select course" required>
                    <Select
                      value={overrideCourseId}
                      onChange={(e) => setOverrideCourseId(e.target.value)}
                      options={[
                        { value: '', label: 'Choose a course…' },
                        ...overrideMatches.map((course) => ({
                          value: course.id,
                          label: `${course.code} — ${course.title} (${seatsLeft(course)} left)`,
                        })),
                      ]}
                    />
                  </Field>

                  <Field label="Reason" required hint="Mandatory — stored on the allocation record.">
                    <TextArea
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="e.g. Department requirement — student already holds credit for their listed preferences."
                      rows={3}
                    />
                  </Field>

                  <Button
                    className="w-full"
                    disabled={!overrideCourseId || !overrideReason.trim() || working}
                    onClick={() => {
                      const course = allCourses.find((c) => c.id === overrideCourseId)
                      if (!course) return
                      if (isCourseFull(course)) {
                        toast.error('That course is full.')
                        return
                      }
                      setPendingCourse({ course, rank: null })
                    }}
                  >
                    Allocate with Override
                  </Button>
                </div>
              )}
            </section>
          </>
        )}

      </Sheet>

      <ConfirmDialog
        open={Boolean(pendingCourse)}
        title={pendingCourse?.rank ? 'Confirm allocation' : 'Confirm override allocation'}
        description={
          pendingCourse
            ? `${student?.full_name ?? 'This student'} will be allocated to ${pendingCourse.course.title}${
                pendingCourse.rank ? ` (preference ${pendingCourse.rank}).` : ' outside their submitted preferences.'
              } They will be notified immediately.`
            : ''
        }
        confirmLabel="Allocate"
        tone={pendingCourse?.rank ? 'primary' : 'danger'}
        loading={working}
        onCancel={() => setPendingCourse(null)}
        onConfirm={confirmAllocate}
      />
    </>
  )
}
