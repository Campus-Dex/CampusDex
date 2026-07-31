'use client'

import { cn } from '@/lib/utils'
import { OptimizedImage } from '@/components/ui/optimized-image'
import { CourseStatusBadge, PriorityBadge, SeatMeter } from '@/components/gvac/badges'
import { Button } from '@/components/gvac/controls'
import { formatDuration, isCourseFull, seatsLeft } from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'
import { BookOpen, Check, Clock, GraduationCap, Layers, Plus, Users } from 'lucide-react'

interface CourseCardProps {
  course: GvacCourse
  /** 1–4 when the course sits in the student's preference list. */
  selectedRank?: number | null
  onToggle?: (course: GvacCourse) => void
  onViewDetails?: (course: GvacCourse) => void
  /** Selection is impossible — window closed, list full, or course full. */
  disabled?: boolean
  disabledReason?: string
  showStatus?: boolean
  index?: number
}

export function CourseCard({
  course,
  selectedRank,
  onToggle,
  onViewDetails,
  disabled,
  disabledReason,
  showStatus,
  index = 0,
}: CourseCardProps) {
  const full = isCourseFull(course)
  const selected = Boolean(selectedRank)
  const blocked = disabled && !selected

  return (
    <article
      className={cn(
        'glass rounded-2xl overflow-hidden flex flex-col group card-hover animate-fade-in p-4 relative border border-[hsl(var(--border)/0.6)] shadow-sm',
        selected && 'ring-2 ring-blue-500/60 shadow-[0_8px_30px_-12px_rgba(59,130,246,0.4)]'
      )}
      style={{ animationDelay: `${Math.min(index, 12) * 0.04}s`, opacity: 0 }}
    >
      {/* Header Badges */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px] font-bold uppercase tracking-wider">
            {course.category}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
            {course.code}
          </span>
          {showStatus && <CourseStatusBadge status={course.status} />}
          {full && !selected && (
            <span className="px-2 py-0.5 rounded-md bg-red-500/10 text-red-600 dark:text-red-400 text-[10px] font-bold uppercase tracking-wider">
              Full
            </span>
          )}
        </div>

        {selectedRank && (
          <PriorityBadge rank={selectedRank} />
        )}
      </div>

      {/* Body */}
      <div className="flex flex-col flex-1 gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold tracking-tight leading-snug line-clamp-2">{course.title}</h3>
          {course.short_description && (
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1.5 line-clamp-2 leading-relaxed">
              {course.short_description}
            </p>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <GraduationCap className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))] shrink-0" />
            <dt className="sr-only">Faculty coordinator</dt>
            <dd className="truncate font-medium">{course.coordinator?.full_name ?? 'To be assigned'}</dd>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <Clock className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))] shrink-0" />
            <dt className="sr-only">Duration</dt>
            <dd className="truncate font-medium">{formatDuration(course.duration_weeks)}</dd>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <Users className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))] shrink-0" />
            <dt className="sr-only">Total seats</dt>
            <dd className="truncate font-medium tabular-nums">{course.total_seats} seats</dd>
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))] shrink-0" />
            <dt className="sr-only">Available seats</dt>
            <dd className="truncate font-bold tabular-nums">
              <span className={full ? 'text-red-500' : 'text-emerald-500'}>{seatsLeft(course)}</span> available
            </dd>
          </div>
        </dl>

        <SeatMeter course={course} showLabel={false} />

        <div className="flex items-center gap-2 mt-auto pt-1">
          <Button variant="secondary" size="sm" className="flex-1" onClick={() => onViewDetails?.(course)}>
            View Details
          </Button>

          {onToggle && (
            <Button
              size="sm"
              variant={selected ? 'success' : 'primary'}
              className="flex-1"
              disabled={blocked || (full && !selected)}
              title={blocked ? disabledReason : undefined}
              icon={selected ? Check : Plus}
              onClick={() => onToggle(course)}
            >
              {selected ? 'Selected' : 'Select'}
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}
