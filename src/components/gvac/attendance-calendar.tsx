'use client'

import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { GvacAttendanceStatus } from '@/types/gvac'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

const DAY_TONE: Record<GvacAttendanceStatus, string> = {
  present: 'bg-emerald-500 text-white',
  late: 'bg-amber-500 text-white',
  absent: 'bg-red-500 text-white',
  excused: 'bg-blue-500 text-white',
}

/**
 * Month grid of attendance. Marked days carry both a colour and a tooltip/label
 * so status is never conveyed by hue alone.
 */
export function AttendanceCalendar({
  days,
  className,
}: {
  /** ISO date → status. Days absent from the map had no session. */
  days: Record<string, GvacAttendanceStatus>
  className?: string
}) {
  const [cursor, setCursor] = useState(() => {
    const marked = Object.keys(days).sort()
    const anchor = marked.length ? new Date(marked[marked.length - 1]) : new Date()
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  })

  const cells = useMemo(() => {
    const year = cursor.getFullYear()
    const month = cursor.getMonth()
    const first = new Date(year, month, 1)
    const daysInMonth = new Date(year, month + 1, 0).getDate()

    const leading = Array.from({ length: first.getDay() }, () => null)
    const dates = Array.from({ length: daysInMonth }, (_, i) => {
      const date = new Date(year, month, i + 1)
      // Local ISO date — `toISOString()` would shift IST days across midnight.
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`
      return { date, key, day: i + 1, status: days[key] }
    })
    return [...leading, ...dates]
  }, [cursor, days])

  const label = cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const today = new Date()
  const isToday = (day: number) =>
    today.getFullYear() === cursor.getFullYear() &&
    today.getMonth() === cursor.getMonth() &&
    today.getDate() === day

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          aria-label="Previous month"
          className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <p className="text-xs font-bold tracking-tight">{label}</p>
        <button
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          aria-label="Next month"
          className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((weekday, i) => (
          <div
            key={i}
            className="text-center text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] py-1"
            aria-hidden="true"
          >
            {weekday}
          </div>
        ))}

        {cells.map((cell, index) =>
          cell === null ? (
            <div key={`pad-${index}`} />
          ) : (
            <div
              key={cell.key}
              title={cell.status ? `${cell.key}: ${cell.status}` : undefined}
              className={cn(
                'aspect-square rounded-lg flex items-center justify-center text-[11px] font-bold tabular-nums transition-colors',
                cell.status
                  ? DAY_TONE[cell.status]
                  : 'bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))]',
                isToday(cell.day) && !cell.status && 'ring-1 ring-blue-500'
              )}
            >
              {cell.day}
              {cell.status && <span className="sr-only"> — {cell.status}</span>}
            </div>
          )
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
        {(
          [
            ['present', 'Present'],
            ['absent', 'Absent'],
          ] as [GvacAttendanceStatus, string][]
        ).map(([status, text]) => (
          <span key={status} className="flex items-center gap-1.5 text-[10px] font-semibold text-[hsl(var(--muted-foreground))]">
            <span className={cn('w-2.5 h-2.5 rounded-sm', DAY_TONE[status])} />
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}
