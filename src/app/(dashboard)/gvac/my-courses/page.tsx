import Link from 'next/link'
import { redirect } from 'next/navigation'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { OptimizedImage } from '@/components/ui/optimized-image'
import { Panel } from '@/components/gvac/controls'
import { CourseStatusBadge, GvacStatusBadge } from '@/components/gvac/badges'
import { getMyAllocation, getStudentContext } from '@/actions/gvac'
import { isAdmin, isFaculty } from '@/lib/roles'
import { formatDuration, formatGvacDate, stageStatus } from '@/lib/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { getSessionProfile, getSessionUser } from '@/lib/auth'
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  Clock,
  GraduationCap,
  Hourglass,
  MapPin,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

function InfoTile({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="rounded-xl bg-[hsl(var(--muted)/0.4)] p-3.5">
      <div className="flex items-center gap-1.5 mb-1.5">
        <Icon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
        <p className="text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">{label}</p>
      </div>
      <p className="text-sm font-bold leading-snug">{value}</p>
    </div>
  )
}

export default async function MyCoursesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()
  if (isAdmin(profile?.role)) redirect('/gvac/admin/allocations')
  if (isFaculty(profile?.role)) redirect('/gvac/faculty/courses')

  const [allocation, context] = await Promise.all([getMyAllocation(), getStudentContext()])
  const course = allocation?.course ?? null

  // Before allocation — the spec's explicit empty state.
  if (!course) {
    return (
      <DashboardContainer
        backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
        title="My Courses"
        subtitle="Your allocated GVAC course appears here."
      >
        <Panel>
          <EmptyState
            icon={allocation?.status === 'waitlisted' ? Hourglass : BookOpen}
            title={
              allocation?.status === 'waitlisted'
                ? 'You are on the waitlist'
                : 'No course has been allocated yet.'
            }
            description={
              allocation?.status === 'waitlisted'
                ? 'Every course you ranked was full. You will be notified the moment a seat opens up.'
                : context.submission
                  ? 'Your preferences are with the GVAC office. Allocation results will appear here.'
                  : 'Submit your four course preferences to enter the allocation round.'
            }
            action={
              !context.submission && context.canEditPreferences ? (
                <Link
                  href="/gvac/preferences"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 text-white text-sm font-bold hover:bg-blue-600 transition-colors"
                >
                  Select Preferences
                </Link>
              ) : undefined
            }
          />
        </Panel>
      </DashboardContainer>
    )
  }

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac" label="Back to GVAC" />}
      title="My Courses"
      subtitle="Your allocated GVAC course for this term."
    >
      <section className="glass rounded-2xl overflow-hidden animate-fade-in">
        <div className="relative h-36 sm:h-48 bg-gradient-to-br from-blue-500/20 via-blue-500/5 to-purple-500/15">
          {course.image_url ? (
            <OptimizedImage src={course.image_url} alt="" width={1280} height={400} className="w-full h-full" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <BookOpen className="w-12 h-12 text-blue-500/30" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-widest text-white/80">{course.code}</p>
              <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white truncate">{course.title}</h2>
            </div>
            <CourseStatusBadge status={course.status} className="bg-white/95 dark:bg-black/70 backdrop-blur-sm" />
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <span className="text-[11px] text-[hsl(var(--muted-foreground))] font-medium">
              {allocation?.allocation_type === 'override'
                ? 'Allocated by the GVAC office outside your preferences'
                : allocation?.preference_rank
                  ? `Allocated from your preference ${allocation.preference_rank}`
                  : 'Allocated by the GVAC office'}
              {' · '}
              {formatGvacDate(allocation?.allocated_at, true)}
            </span>
          </div>

          {allocation?.reason && (
            <p className="text-xs text-[hsl(var(--muted-foreground))] italic leading-relaxed rounded-xl bg-[hsl(var(--muted)/0.4)] px-3.5 py-3">
              “{allocation.reason}”
            </p>
          )}

          {course.description && (
            <p className="text-sm text-[hsl(var(--muted-foreground))] leading-relaxed whitespace-pre-line">
              {course.description}
            </p>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            <InfoTile icon={GraduationCap} label="Faculty Coordinator" value={course.coordinator?.full_name ?? 'To be assigned'} />
            <InfoTile icon={Clock} label="Course Duration" value={formatDuration(course.duration_weeks)} />
            <InfoTile icon={CalendarDays} label="Course Schedule" value={course.schedule ?? 'To be announced'} />
            <InfoTile icon={CalendarClock} label="Start Date" value={formatGvacDate(course.course_start_date)} />
            <InfoTile icon={CalendarClock} label="End Date" value={formatGvacDate(course.course_end_date)} />
            <InfoTile icon={MapPin} label="Venue" value={course.venue ?? 'To be announced'} />
          </div>
        </div>
      </section>
    </DashboardContainer>
  )
}
