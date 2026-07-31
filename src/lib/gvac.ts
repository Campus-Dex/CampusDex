/**
 * GVAC domain layer — the single source of truth for status vocabulary,
 * badge styling, seat maths and window rules.
 *
 * Why this file exists: "is the student allowed to edit preferences?" and
 * "what colour is Priority 2?" are asked from a dozen components across three
 * role modules. Answering them inline is how those answers drift apart.
 */

import type {
  GvacAllocation,
  GvacCourse,
  GvacSettings,
  GvacStudentStage,
  GvacSubmission,
} from '@/types/gvac'
import { isAdmin, isFaculty } from '@/lib/roles'

// ─── Status vocabulary ──────────────────────────────────────────────────────

/** The full institutional status list, as displayed to users. */
export const GVAC_STATUS = {
  DRAFT: 'draft',
  PREFERENCE_SUBMITTED: 'preference_submitted',
  PENDING_REVIEW: 'pending_review',
  UNDER_REVIEW: 'under_review',
  MANUALLY_ALLOCATED: 'manually_allocated',
  AUTO_ALLOCATED: 'auto_allocated',
  OVERRIDE_ALLOCATED: 'override_allocated',
  WAITLISTED: 'waitlisted',
  REJECTED: 'rejected',
  COURSE_ACTIVE: 'course_active',
  COURSE_COMPLETED: 'course_completed',
} as const

export type GvacStatus = (typeof GVAC_STATUS)[keyof typeof GVAC_STATUS]

interface StatusMeta {
  label: string
  /** Tailwind classes for the badge chip — tinted, never saturated fills. */
  className: string
  /** Bare accent colour for dots, icons and meters. */
  dot: string
}

const STATUS_META: Record<GvacStatus, StatusMeta> = {
  [GVAC_STATUS.DRAFT]: {
    label: 'Draft',
    className: 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]',
    dot: 'bg-[hsl(var(--muted-foreground))]',
  },
  [GVAC_STATUS.PREFERENCE_SUBMITTED]: {
    label: 'Preference Submitted',
    className: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
    dot: 'bg-blue-500',
  },
  [GVAC_STATUS.PENDING_REVIEW]: {
    label: 'Pending Review',
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  [GVAC_STATUS.UNDER_REVIEW]: {
    label: 'Under Review',
    className: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    dot: 'bg-violet-500',
  },
  [GVAC_STATUS.MANUALLY_ALLOCATED]: {
    label: 'Manually Allocated',
    className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  [GVAC_STATUS.AUTO_ALLOCATED]: {
    label: 'Auto Allocated',
    className: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
    dot: 'bg-teal-500',
  },
  [GVAC_STATUS.OVERRIDE_ALLOCATED]: {
    label: 'Override Allocated',
    className: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
    dot: 'bg-orange-500',
  },
  [GVAC_STATUS.WAITLISTED]: {
    label: 'Waitlisted',
    className: 'bg-yellow-500/10 text-yellow-700 dark:text-yellow-400',
    dot: 'bg-yellow-500',
  },
  [GVAC_STATUS.REJECTED]: {
    label: 'Rejected',
    className: 'bg-red-500/10 text-red-600 dark:text-red-400',
    dot: 'bg-red-500',
  },
  [GVAC_STATUS.COURSE_ACTIVE]: {
    label: 'Course Active',
    className: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    dot: 'bg-sky-500',
  },
  [GVAC_STATUS.COURSE_COMPLETED]: {
    label: 'Course Completed',
    className: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    dot: 'bg-indigo-500',
  },
}

export function getStatusMeta(status: GvacStatus | string): StatusMeta {
  return STATUS_META[status as GvacStatus] ?? STATUS_META[GVAC_STATUS.DRAFT]
}

/** Course lifecycle labels (separate vocabulary from the student journey). */
export const COURSE_STATUS_META: Record<string, StatusMeta> = {
  draft: STATUS_META[GVAC_STATUS.DRAFT],
  open: {
    label: 'Open for Preferences',
    className: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  closed: {
    label: 'Preferences Closed',
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  allocating: {
    label: 'Allocating',
    className: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    dot: 'bg-violet-500',
  },
  active: STATUS_META[GVAC_STATUS.COURSE_ACTIVE],
  completed: STATUS_META[GVAC_STATUS.COURSE_COMPLETED],
  archived: {
    label: 'Archived',
    className: 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]',
    dot: 'bg-[hsl(var(--muted-foreground))]',
  },
}

// ─── Preference priority palette ────────────────────────────────────────────
// 🟢 P1 / 🔵 P2 / 🟡 P3 / 🟠 P4 — the allocation panel leans on this hard, so
// the mapping lives here and nowhere else.

export interface PriorityMeta {
  label: string
  emoji: string
  chip: string
  ring: string
  bar: string
  text: string
}

export const PRIORITY_META: Record<number, PriorityMeta> = {
  1: {
    label: 'Priority 1',
    emoji: '🟢',
    chip: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    ring: 'ring-emerald-500/40',
    bar: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  2: {
    label: 'Priority 2',
    emoji: '🔵',
    chip: 'bg-blue-500/12 text-blue-600 dark:text-blue-400 border-blue-500/30',
    ring: 'ring-blue-500/40',
    bar: 'bg-blue-500',
    text: 'text-blue-600 dark:text-blue-400',
  },
  3: {
    label: 'Priority 3',
    emoji: '🟡',
    chip: 'bg-yellow-500/12 text-yellow-700 dark:text-yellow-400 border-yellow-500/30',
    ring: 'ring-yellow-500/40',
    bar: 'bg-yellow-500',
    text: 'text-yellow-700 dark:text-yellow-400',
  },
  4: {
    label: 'Priority 4',
    emoji: '🟠',
    chip: 'bg-orange-500/12 text-orange-600 dark:text-orange-400 border-orange-500/30',
    ring: 'ring-orange-500/40',
    bar: 'bg-orange-500',
    text: 'text-orange-600 dark:text-orange-400',
  },
}

export function getPriorityMeta(rank: number): PriorityMeta {
  return PRIORITY_META[rank] ?? PRIORITY_META[4]
}

export const GVAC_CATEGORIES = [
  'Technology',
  'Data & AI',
  'Management',
  'Design',
  'Communication',
  'Entrepreneurship',
  'Health & Wellness',
  'Languages',
  'General',
] as const

export const REQUIRED_PREFERENCES = 4

// ─── Provisioning ───────────────────────────────────────────────────────────

/**
 * True when a query failed because the GVAC tables don't exist yet — i.e.
 * migration 150 has not been applied to this database.
 *
 * PostgREST reports it as PGRST205 ("Could not find the table … in the schema
 * cache"); Postgres itself uses 42P01. Distinguishing this from a real failure
 * matters: an unprovisioned module should render a setup notice, not spray
 * red errors into the console on every page load.
 */
export function isSchemaMissing(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  if (error.code === 'PGRST205' || error.code === '42P01') return true
  return /schema cache|relation .* does not exist/i.test(error.message ?? '')
}

/**
 * The migration seeds exactly one `gvac_settings` row, so its absence is a
 * reliable single signal that the module is not (fully) provisioned.
 */
export function isGvacProvisioned(settings: GvacSettings | null | undefined): boolean {
  return Boolean(settings)
}

// ─── Seat maths ─────────────────────────────────────────────────────────────

export function seatsLeft(course: Pick<GvacCourse, 'total_seats' | 'allocated_seats'>): number {
  return Math.max(0, (course.total_seats ?? 0) - (course.allocated_seats ?? 0))
}

export function isCourseFull(course: Pick<GvacCourse, 'total_seats' | 'allocated_seats'>): boolean {
  return seatsLeft(course) <= 0
}

/** Fill percentage, clamped to 0–100 so a stale counter can't overflow a bar. */
export function seatUtilisation(course: Pick<GvacCourse, 'total_seats' | 'allocated_seats'>): number {
  if (!course.total_seats) return 0
  return Math.min(100, Math.round(((course.allocated_seats ?? 0) / course.total_seats) * 100))
}

/** Green while there is room, amber when nearly full, red at capacity. */
export function seatToneClass(course: Pick<GvacCourse, 'total_seats' | 'allocated_seats'>): string {
  const left = seatsLeft(course)
  if (left === 0) return 'text-red-500'
  if (course.total_seats > 0 && left / course.total_seats <= 0.2) return 'text-amber-500'
  return 'text-emerald-500'
}

// ─── Window rules ───────────────────────────────────────────────────────────

/**
 * The preference window is open only when an admin has switched it on AND the
 * deadline (if set) has not passed. Both conditions are re-checked server-side
 * before any write — this is the UX half of that rule.
 */
export function isWindowOpen(settings: GvacSettings | null | undefined): boolean {
  if (!settings?.preference_window_open) return false
  if (settings.preference_deadline && new Date(settings.preference_deadline) < new Date()) {
    return false
  }
  if (settings.preference_opens_at && new Date(settings.preference_opens_at) > new Date()) {
    return false
  }
  return true
}

/**
 * Editing is allowed while the window is open and the student has not been
 * allocated. Once a seat is held, changing preferences would be meaningless.
 */
export function canEditPreferences(
  settings: GvacSettings | null | undefined,
  allocation: GvacAllocation | null | undefined
): boolean {
  if (!isWindowOpen(settings)) return false
  if (allocation && allocation.status !== 'rejected') return false
  return settings?.allow_preference_edit !== false
}

/** Whole days until the deadline; negative once it has passed. */
export function daysUntilDeadline(settings: GvacSettings | null | undefined): number | null {
  if (!settings?.preference_deadline) return null
  const diff = new Date(settings.preference_deadline).getTime() - Date.now()
  return Math.ceil(diff / 86_400_000)
}

// ─── Student journey ────────────────────────────────────────────────────────

/** Collapses submission + allocation + window into one displayable stage. */
export function deriveStage(
  settings: GvacSettings | null | undefined,
  submission: GvacSubmission | null | undefined,
  allocation: GvacAllocation | null | undefined
): GvacStudentStage {
  if (allocation) {
    if (allocation.status === 'waitlisted') return 'waitlisted'
    if (allocation.status === 'rejected') return 'rejected'
    if (allocation.status === 'completed') return 'completed'
    if (allocation.course?.status === 'active') return 'active'
    return 'allocated'
  }
  if (submission) {
    return submission.status === 'under_review' ? 'under_review' : 'submitted'
  }
  return isWindowOpen(settings) ? 'window_open' : 'window_closed'
}

/** The badge shown for a student's overall GVAC state. */
export function stageStatus(
  stage: GvacStudentStage,
  allocation?: GvacAllocation | null
): GvacStatus {
  switch (stage) {
    case 'submitted':
      return GVAC_STATUS.PREFERENCE_SUBMITTED
    case 'under_review':
      return GVAC_STATUS.UNDER_REVIEW
    case 'waitlisted':
      return GVAC_STATUS.WAITLISTED
    case 'rejected':
      return GVAC_STATUS.REJECTED
    case 'completed':
      return GVAC_STATUS.COURSE_COMPLETED
    case 'active':
      return GVAC_STATUS.COURSE_ACTIVE
    case 'allocated':
      if (allocation?.allocation_type === 'auto') return GVAC_STATUS.AUTO_ALLOCATED
      if (allocation?.allocation_type === 'override') return GVAC_STATUS.OVERRIDE_ALLOCATED
      return GVAC_STATUS.MANUALLY_ALLOCATED
    default:
      return GVAC_STATUS.DRAFT
  }
}

export const TIMELINE_STEPS = [
  { key: 'window', label: 'Preference Window Open' },
  { key: 'submitted', label: 'Preferences Submitted' },
  { key: 'review', label: 'Under Review' },
  { key: 'allocated', label: 'Course Allocated' },
  { key: 'started', label: 'Course Starts' },
] as const

/** Index of the furthest completed timeline step (-1 = nothing yet). */
export function timelineProgress(stage: GvacStudentStage): number {
  switch (stage) {
    case 'window_closed':
      return -1
    case 'window_open':
      return 0
    case 'submitted':
      return 1
    case 'under_review':
    case 'waitlisted':
      return 2
    case 'allocated':
    case 'rejected':
      return 3
    case 'active':
    case 'completed':
      return 4
    default:
      return 0
  }
}

// ─── Role gates (UX only — RLS is the real control) ─────────────────────────

export function canManageGvac(role?: string | null): boolean {
  return isAdmin(role)
}

export function canCoordinateGvac(role?: string | null): boolean {
  return isFaculty(role) || isAdmin(role)
}

/** Everyone else — students, club leaders, plain users — takes courses. */
export function isGvacStudent(role?: string | null): boolean {
  return !isAdmin(role) && !isFaculty(role)
}

/** Landing route for a role, used by the module's index redirect. */
export function gvacHomeFor(role?: string | null): string {
  if (isAdmin(role)) return '/gvac/admin'
  if (isFaculty(role)) return '/gvac/faculty'
  return '/gvac'
}

// ─── Formatting ─────────────────────────────────────────────────────────────

export function formatGvacDate(value?: string | null, withTime = false): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  })
}

export function formatDuration(weeks?: number | null): string {
  if (!weeks) return '—'
  return weeks === 1 ? '1 week' : `${weeks} weeks`
}

export function attendanceTone(percentage: number): string {
  if (percentage >= 75) return 'text-emerald-500'
  if (percentage >= 60) return 'text-amber-500'
  return 'text-red-500'
}
