'use client'

import { Modal } from '@/components/ui/modal'
import { OptimizedImage } from '@/components/ui/optimized-image'
import { CourseStatusBadge, SeatMeter } from '@/components/gvac/badges'
import { Button } from '@/components/gvac/controls'
import { formatDuration, formatGvacDate, isCourseFull } from '@/lib/gvac'
import type { GvacCourse } from '@/types/gvac'
import { BookOpen, CalendarDays, Check, Clock, GraduationCap, MapPin, Plus, Tag, Users } from 'lucide-react'

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-2.5 py-2 border-b border-[hsl(var(--border)/0.3)] last:border-0">
      <Icon className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
      <div className="min-w-0 flex-1 flex items-baseline justify-between gap-3">
        <span className="text-xs text-[hsl(var(--muted-foreground))] font-medium">{label}</span>
        <span className="text-xs font-bold text-right">{value}</span>
      </div>
    </div>
  )
}

export function CourseDetailsModal({
  course,
  onClose,
  selectedRank,
  onToggle,
  toggleDisabled,
  toggleDisabledReason,
}: {
  course: GvacCourse | null
  onClose: () => void
  selectedRank?: number | null
  onToggle?: (course: GvacCourse) => void
  toggleDisabled?: boolean
  toggleDisabledReason?: string
}) {
  if (!course) return null
  const selected = Boolean(selectedRank)
  const full = isCourseFull(course)

  return (
    <Modal isOpen={Boolean(course)} onClose={onClose} title={course.title} maxWidth="max-w-lg">
      <div className="space-y-4">
        <div className="relative aspect-[16/7] rounded-xl overflow-hidden bg-gradient-to-br from-blue-500/15 to-purple-500/10">
          {course.image_url ? (
            <OptimizedImage src={course.image_url} alt="" width={800} height={350} className="w-full h-full" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <BookOpen className="w-10 h-10 text-blue-500/40" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[11px] font-bold uppercase tracking-wider">
            {course.code}
          </span>
          <CourseStatusBadge status={course.status} />
        </div>

        {course.description ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))] leading-relaxed whitespace-pre-line">
            {course.description}
          </p>
        ) : (
          course.short_description && (
            <p className="text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">{course.short_description}</p>
          )
        )}

        <SeatMeter course={course} />

        <div className="rounded-xl bg-[hsl(var(--muted)/0.4)] px-3.5 py-1">
          <DetailRow icon={GraduationCap} label="Faculty Coordinator" value={course.coordinator?.full_name ?? 'To be assigned'} />
          <DetailRow icon={Tag} label="Category" value={course.category} />
          <DetailRow icon={Clock} label="Duration" value={formatDuration(course.duration_weeks)} />
          <DetailRow icon={Users} label="Seats" value={`${course.allocated_seats} / ${course.total_seats} filled`} />
          {course.schedule && <DetailRow icon={CalendarDays} label="Schedule" value={course.schedule} />}
          {course.venue && <DetailRow icon={MapPin} label="Venue" value={course.venue} />}
          <DetailRow icon={CalendarDays} label="Course Starts" value={formatGvacDate(course.course_start_date)} />
          <DetailRow icon={CalendarDays} label="Preference Deadline" value={formatGvacDate(course.preference_deadline, true)} />
        </div>

        {onToggle && (
          <Button
            variant={selected ? 'success' : 'primary'}
            className="w-full"
            icon={selected ? Check : Plus}
            disabled={(toggleDisabled && !selected) || (full && !selected)}
            title={toggleDisabled ? toggleDisabledReason : undefined}
            onClick={() => {
              onToggle(course)
              onClose()
            }}
          >
            {selected
              ? `Remove from Preference ${selectedRank}`
              : full
                ? 'No Seats Available'
                : 'Add to My Preferences'}
          </Button>
        )}
      </div>
    </Modal>
  )
}
