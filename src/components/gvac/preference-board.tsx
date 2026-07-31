'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { OptimizedImage } from '@/components/ui/optimized-image'
import { GvacStatusBadge, PriorityBadge } from '@/components/gvac/badges'
import { Button } from '@/components/gvac/controls'
import { formatGvacDate, getPriorityMeta, isCourseFull, seatsLeft, stageStatus } from '@/lib/gvac'
import type { GvacCourse, GvacStudentContext, GvacSubmission } from '@/types/gvac'
import { ArrowDown, ArrowUp, BookOpen, CheckCircle2, GripVertical, Lock, Send, Trash2 } from 'lucide-react'

interface PreferenceBoardProps {
  selected: GvacCourse[]
  required: number
  locked?: boolean
  submitting?: boolean
  dirty?: boolean
  submission?: GvacSubmission | GvacStudentContext['submission']
  stage?: string
  allocation?: any
  canEditPreferences?: boolean
  onWithdraw?: () => void
  onReorder: (next: GvacCourse[]) => void
  onRemove: (courseId: string) => void
  onSubmit: () => void
}

/**
 * The ranked preference list.
 *
 * Reordering is available three ways on purpose: pointer drag (fastest),
 * arrow buttons (keyboard and touch), and remove/re-add. Drag-and-drop alone
 * is unusable with a keyboard and unreliable on touch, and this is the single
 * decision the whole module is built around.
 */
export function PreferenceBoard({
  selected,
  required,
  locked,
  submitting,
  dirty,
  submission,
  stage,
  allocation,
  canEditPreferences,
  onWithdraw,
  onReorder,
  onRemove,
  onSubmit,
}: PreferenceBoardProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  const complete = selected.length === required
  const slots = Array.from({ length: required }, (_, i) => selected[i] ?? null)

  const move = (from: number, to: number) => {
    if (to < 0 || to >= selected.length || from === to) return
    const next = [...selected]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    onReorder(next)
  }

  return (
    <div id="preference-board-container" className="glass rounded-3xl overflow-hidden border border-[hsl(var(--border)/0.6)] shadow-lg lg:sticky lg:top-4">
      {/* Single Unified Header */}
      <header className="px-5 py-4 border-b border-[hsl(var(--border)/0.4)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold tracking-tight">My Preferences</h2>
              {submission && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  Submitted
                </span>
              )}
            </div>
            <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">
              {submission
                ? `Submitted ${formatGvacDate(submission.submitted_at, true)} · ${canEditPreferences ? 'Editable until deadline' : 'Editing closed'}`
                : 'Ranked highest to lowest — drag to reorder'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {stage && <GvacStatusBadge status={stageStatus(stage as any, allocation)} />}
            {canEditPreferences && onWithdraw && submission && (
              <button
                onClick={onWithdraw}
                className="text-[11px] font-bold text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-colors px-2 py-1 rounded-lg hover:bg-red-500/10"
              >
                Withdraw
              </button>
            )}
            {!submission && (
              <div className="text-right shrink-0">
                <p className="text-[10px] uppercase tracking-wider text-[hsl(var(--muted-foreground))] font-bold">
                  Selected
                </p>
                <p className="text-lg font-black tabular-nums leading-tight">
                  <span className={complete ? 'text-emerald-500' : 'text-blue-500'}>{selected.length}</span>
                  <span className="text-[hsl(var(--muted-foreground))] font-bold"> / {required}</span>
                </p>
              </div>
            )}
          </div>
        </div>

        {!submission && (
          <div
            className="mt-3 h-1.5 rounded-full bg-[hsl(var(--muted))] overflow-hidden"
            role="progressbar"
            aria-valuenow={selected.length}
            aria-valuemin={0}
            aria-valuemax={required}
            aria-label={`${selected.length} of ${required} preferences selected`}
          >
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500 ease-out',
                complete ? 'bg-emerald-500' : 'bg-blue-500'
              )}
              style={{ width: `${(selected.length / required) * 100}%` }}
            />
          </div>
        )}
      </header>

      {/* Slots */}
      <ol className="p-3 space-y-2">
        {slots.map((course, index) => {
          const rank = index + 1
          const meta = getPriorityMeta(rank)

          if (!course) {
            return (
              <li
                key={`empty-${rank}`}
                className="rounded-xl border-2 border-dashed border-[hsl(var(--border))] px-3.5 py-3.5 flex items-center gap-3"
              >
                <span
                  className={cn(
                    'w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 opacity-50',
                    meta.chip
                  )}
                >
                  {rank}
                </span>
                <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">
                  Preference {rank} — pick a course from the catalogue
                </p>
              </li>
            )
          }

          const full = isCourseFull(course)

          return (
            <li
              key={course.id}
              draggable={!locked}
              onDragStart={() => setDragIndex(index)}
              onDragEnd={() => {
                setDragIndex(null)
                setOverIndex(null)
              }}
              onDragOver={(e) => {
                e.preventDefault()
                setOverIndex(index)
              }}
              onDrop={(e) => {
                e.preventDefault()
                if (dragIndex !== null) move(dragIndex, index)
                setDragIndex(null)
                setOverIndex(null)
              }}
              className={cn(
                'rounded-xl border bg-[hsl(var(--card))] px-3 py-2.5 flex items-center gap-2.5 transition-all duration-200',
                'border-[hsl(var(--border))]',
                !locked && 'cursor-grab active:cursor-grabbing hover:border-blue-500/40',
                dragIndex === index && 'opacity-40',
                overIndex === index && dragIndex !== null && dragIndex !== index && 'ring-2 ring-blue-500/50 scale-[1.01]'
              )}
            >
              {!locked && (
                <GripVertical className="w-4 h-4 text-[hsl(var(--muted-foreground))] shrink-0" aria-hidden="true" />
              )}

              <span
                className={cn(
                  'w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 border',
                  meta.chip
                )}
                aria-label={meta.label}
              >
                {rank}
              </span>

              <div className="w-9 h-9 rounded-lg overflow-hidden bg-blue-500/10 shrink-0 hidden sm:block">
                {course.image_url ? (
                  <OptimizedImage src={course.image_url} alt="" width={72} height={72} className="w-full h-full" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <BookOpen className="w-4 h-4 text-blue-500/50" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate leading-tight">{course.title}</p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate mt-0.5">
                  {course.code} ·{' '}
                  <span className={full ? 'text-red-500 font-semibold' : ''}>
                    {full ? 'Full' : `${seatsLeft(course)} seats left`}
                  </span>
                </p>
              </div>

              {!locked && (
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={() => move(index, index - 1)}
                    disabled={index === 0}
                    aria-label={`Move ${course.title} up`}
                    className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] disabled:opacity-25 disabled:pointer-events-none transition-colors"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => move(index, index + 1)}
                    disabled={index === selected.length - 1}
                    aria-label={`Move ${course.title} down`}
                    className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] disabled:opacity-25 disabled:pointer-events-none transition-colors"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => onRemove(course.id)}
                    aria-label={`Remove ${course.title}`}
                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ol>

      {/* Submit */}
      <footer className="px-3 pb-3">
        {locked ? (
          <div className="flex items-center gap-2 px-3.5 py-3 rounded-xl bg-[hsl(var(--muted)/0.5)] text-xs text-[hsl(var(--muted-foreground))] font-medium">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            Editing is locked — the preference window is closed.
          </div>
        ) : (
          <>
            <Button
              className="w-full"
              icon={Send}
              disabled={!complete || !dirty}
              loading={submitting}
              onClick={onSubmit}
            >
              {complete ? 'Submit Preferences' : `Select ${required - selected.length} more`}
            </Button>
            <p className="text-[11px] text-[hsl(var(--muted-foreground))] text-center mt-2 leading-relaxed">
              {complete && !dirty
                ? 'Your preferences are saved. Reorder or swap a course to resubmit.'
                : `Exactly ${required} preferences are required. You can edit until the deadline.`}
            </p>
          </>
        )}
      </footer>
    </div>
  )
}

/** Read-only rendering of a submitted preference list. */
export function SubmittedPreferenceList({
  choices,
  className,
}: {
  choices: { rank: number; course?: { id: string; title: string; code: string } | null }[]
  className?: string
}) {
  return (
    <ol className={cn('space-y-2', className)}>
      {[...choices]
        .sort((a, b) => a.rank - b.rank)
        .map((choice) => (
          <li
            key={choice.rank}
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.4)]"
          >
            <PriorityBadge rank={choice.rank} compact />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold truncate">{choice.course?.title ?? 'Course removed'}</p>
              {choice.course?.code && (
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">{choice.course.code}</p>
              )}
            </div>
          </li>
        ))}
    </ol>
  )
}
