import { cn } from '@/lib/utils'
import {
  COURSE_STATUS_META,
  getPriorityMeta,
  getStatusMeta,
  seatUtilisation,
  seatsLeft,
  type GvacStatus,
} from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'

/** Status chip for a student's GVAC state. */
export function GvacStatusBadge({
  status,
  className,
  size = 'md',
}: {
  status: GvacStatus | string
  className?: string
  size?: 'sm' | 'md'
}) {
  const meta = getStatusMeta(status)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg font-semibold whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs',
        meta.className,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  )
}

/** Status chip for a course's lifecycle. */
export function CourseStatusBadge({ status, className }: { status: string; className?: string }) {
  const meta = COURSE_STATUS_META[status] ?? COURSE_STATUS_META.draft
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap',
        meta.className,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  )
}

/**
 * Priority chip — 🟢 P1 through 🟠 P4. The emoji carries the same information
 * as the colour so the ranking survives a monochrome print or colour-blindness.
 */
export function PriorityBadge({
  rank,
  className,
  compact = false,
}: {
  rank: number
  className?: string
  compact?: boolean
}) {
  const meta = getPriorityMeta(rank)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[11px] font-bold whitespace-nowrap',
        meta.chip,
        className
      )}
    >
      <span aria-hidden="true">{meta.emoji}</span>
      {compact ? `P${rank}` : meta.label}
    </span>
  )
}

/** Seat availability with a fill meter — the number people actually scan for. */
export function SeatMeter({
  course,
  className,
  showLabel = true,
}: {
  course: Pick<GvacCourse, 'total_seats' | 'allocated_seats'>
  className?: string
  showLabel?: boolean
}) {
  const left = seatsLeft(course)
  const pct = seatUtilisation(course)
  const full = left === 0
  const tight = !full && course.total_seats > 0 && left / course.total_seats <= 0.2

  return (
    <div className={cn('space-y-1.5', className)}>
      {showLabel && (
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="text-[hsl(var(--muted-foreground))] font-medium">Seats</span>
          <span className="font-bold tabular-nums">
            <span className={full ? 'text-red-500' : tight ? 'text-amber-500' : 'text-emerald-500'}>{left}</span>
            <span className="text-[hsl(var(--muted-foreground))] font-medium"> / {course.total_seats} left</span>
          </span>
        </div>
      )}
      <div
        className="h-1.5 rounded-full bg-[hsl(var(--muted))] overflow-hidden"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${pct}% of seats allocated`}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500 ease-out',
            full ? 'bg-red-500' : tight ? 'bg-amber-500' : 'bg-emerald-500'
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

/** Compact "Seats Left / Full" pill used inside the allocation panel. */
export function SeatsLeftPill({ course }: { course: Pick<GvacCourse, 'total_seats' | 'allocated_seats'> }) {
  const left = seatsLeft(course)
  return (
    <div className="text-right shrink-0">
      <p className="text-[10px] uppercase tracking-wider text-[hsl(var(--muted-foreground))] font-semibold">
        Seats Left
      </p>
      <p className={cn('text-xl font-black tabular-nums leading-tight', left === 0 ? 'text-red-500' : 'text-emerald-500')}>
        {left}
      </p>
    </div>
  )
}
