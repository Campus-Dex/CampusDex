import Link from 'next/link'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { Panel } from '@/components/gvac/controls'
import { CourseStatusBadge, SeatMeter } from '@/components/gvac/badges'
import { getAdminStats, listAdminCourses } from '@/actions/gvac-admin'
import { getGvacSettings } from '@/actions/gvac'
import { GvacSetupNotice } from '@/components/gvac/setup-notice'
import { formatGvacDate, isGvacProvisioned, isWindowOpen, seatUtilisation } from '@/lib/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { cn } from '@/lib/utils'
import {
  ArrowRight,
  BookMarked,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  GraduationCap,
  Hourglass,
  LayoutGrid,
  Plus,
  Settings2,
  Users,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function GvacAdminDashboardPage() {
  const [stats, courses, settings] = await Promise.all([getAdminStats(), listAdminCourses(), getGvacSettings()])

  if (!isGvacProvisioned(settings)) {
    return (
      <DashboardContainer>
        <GvacBackButton href="/gvac/admin" label="Back to Administration" />
        <GvacSetupNotice canFix />
      </DashboardContainer>
    )
  }

  const windowOpen = isWindowOpen(settings)
  const utilisation = stats.totalSeats ? Math.round((stats.allocatedSeats / stats.totalSeats) * 100) : 0

  const tiles = [
    {
      label: 'Courses',
      value: stats.totalCourses,
      sub: `${stats.activeCourses} active courses`,
      icon: BookMarked,
      tone: 'bg-blue-500/10 text-blue-500 dark:bg-blue-500/20 dark:text-blue-400',
      glow: 'bg-blue-500',
    },
    {
      label: 'Submissions',
      value: stats.submissions,
      sub: `${stats.pending} awaiting allocation`,
      icon: ClipboardList,
      tone: 'bg-violet-500/10 text-violet-500 dark:bg-violet-500/20 dark:text-violet-400',
      glow: 'bg-violet-500',
    },
    {
      label: 'Allocated',
      value: stats.allocated,
      sub: `${stats.waitlisted} waitlisted students`,
      icon: GraduationCap,
      tone: 'bg-emerald-500/10 text-emerald-500 dark:bg-emerald-500/20 dark:text-emerald-400',
      glow: 'bg-emerald-500',
    },
    {
      label: 'Seat Utilisation',
      value: `${utilisation}%`,
      sub: `${stats.allocatedSeats} / ${stats.totalSeats} total seats`,
      icon: LayoutGrid,
      tone: 'bg-amber-500/10 text-amber-500 dark:bg-amber-500/20 dark:text-amber-400',
      glow: 'bg-amber-500',
    },
  ]

  const shortcuts = [
    {
      href: '/gvac/admin/requests',
      label: 'Preference Requests',
      description: 'Review student choices & allocate',
      icon: ClipboardList,
      tone: 'bg-blue-500/10 text-blue-500',
    },
    {
      href: '/gvac/admin/courses',
      label: 'Course Management',
      description: 'Create, edit & publish courses',
      icon: BookMarked,
      tone: 'bg-indigo-500/10 text-indigo-500',
    },
    {
      href: '/gvac/admin/allocations',
      label: 'Allocations',
      description: 'Allocated & waitlisted roster',
      icon: GraduationCap,
      tone: 'bg-emerald-500/10 text-emerald-500',
    },
    {
      href: '/gvac/admin/settings',
      label: 'Settings',
      description: 'Preference window & rules',
      icon: Settings2,
      tone: 'bg-slate-500/10 text-slate-500',
    },
  ]

  const demand = [...courses]
    .sort((a, b) => seatUtilisation(b) - seatUtilisation(a))
    .slice(0, 5)

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="GVAC Dashboard"
      subtitle={`${settings?.academic_term ?? 'Current Term'} · Preference window ${windowOpen ? 'open' : 'closed'}`}
      action={
        <Link
          href="/gvac/admin/requests"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-blue-500/25 transition-all active:scale-95 shrink-0 w-full sm:w-auto"
        >
          <span>Allocate Students</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      }
    >
      {/* Preference Window Banner */}
      <div
        className={cn(
          'glass rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-l-4 shadow-sm transition-all relative overflow-hidden',
          windowOpen
            ? 'border-l-emerald-500 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent'
            : 'border-l-amber-500 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent'
        )}
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            className={cn(
              'w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm relative',
              windowOpen ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'
            )}
          >
            {windowOpen ? <CalendarClock className="w-5 h-5" /> : <Hourglass className="w-5 h-5" />}
            <span
              className={cn(
                'absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[hsl(var(--background))]',
                windowOpen ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
              )}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm sm:text-base font-black tracking-tight">
                Preference window is {windowOpen ? 'Open' : 'Closed'}
              </p>
              <span
                className={cn(
                  'text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full tracking-wider',
                  windowOpen
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                )}
              >
                {windowOpen ? 'Live' : 'Inactive'}
              </span>
            </div>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
              {settings?.preference_deadline
                ? `Deadline: ${formatGvacDate(settings.preference_deadline, true)}`
                : 'No deadline configured'}
              {' · '}
              <span className="font-semibold text-[hsl(var(--foreground))]">
                {settings?.required_preferences ?? 4}
              </span>{' '}
              preferences required
            </p>
          </div>
        </div>
        <Link
          href="/gvac/admin/settings"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-500/10 hover:bg-blue-500 hover:text-white text-blue-500 transition-all text-xs font-bold shrink-0 self-start sm:self-auto"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Manage Window</span>
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {tiles.map((tile, index) => (
          <div
            key={tile.label}
            className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.6)] shadow-md hover:shadow-xl hover:scale-[1.02] transition-all relative overflow-hidden group flex flex-col justify-between"
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            {/* Soft Ambient Background Glow */}
            <div
              className={cn(
                'w-28 h-28 rounded-full blur-3xl absolute -top-8 -right-8 opacity-25 pointer-events-none group-hover:opacity-40 transition-opacity',
                tile.glow
              )}
            />

            <div className="flex items-center justify-between gap-3 mb-4 relative z-10">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                {tile.label}
              </span>
              <div
                className={cn(
                  'w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-110',
                  tile.tone
                )}
              >
                <tile.icon className="w-5 h-5" />
              </div>
            </div>

            <div className="relative z-10">
              <p className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums text-[hsl(var(--foreground))]">
                {tile.value}
              </p>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1.5 font-medium truncate">
                {tile.sub}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Main Dashboard Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 items-start">
        {/* Seat Utilisation (Left Column - 3 cols) */}
        <div className="lg:col-span-3">
          <Panel
            title="Seat Utilisation"
            description="Courses closest to seat capacity"
            action={
              <Link
                href="/gvac/admin/reports"
                className="inline-flex items-center gap-1 text-xs font-bold text-blue-500 hover:text-blue-600 hover:underline"
              >
                <span>All reports</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            }
            bodyClassName="p-4"
          >
            {demand.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto shadow-sm">
                  <BookMarked className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[hsl(var(--foreground))]">No courses created yet</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 max-w-sm mx-auto">
                    Create GVAC courses to start accepting student preferences and managing seat allocations.
                  </p>
                </div>
                <Link
                  href="/gvac/admin/courses"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600 transition-colors shadow-sm mt-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create First Course</span>
                </Link>
              </div>
            ) : (
              <ul className="space-y-3">
                {demand.map((course) => (
                  <li
                    key={course.id}
                    className="rounded-2xl bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.6)] p-3.5 transition-colors border border-[hsl(var(--border)/0.4)]"
                  >
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold truncate">{course.title}</p>
                        <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                          <span className="font-semibold">{course.code}</span> · {course.coordinator?.full_name ?? 'No coordinator'}
                        </p>
                      </div>
                      <CourseStatusBadge status={course.status} />
                    </div>
                    <SeatMeter course={course} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {/* Quick Actions & Directory (Right Column - 2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          {/* Quick Actions */}
          <Panel title="Quick Actions" description="Fast access to core tools" bodyClassName="p-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {shortcuts.map((shortcut) => (
                <Link
                  key={shortcut.href}
                  href={shortcut.href}
                  className="flex items-center gap-3.5 p-3 rounded-2xl bg-[hsl(var(--muted)/0.3)] hover:bg-blue-500/10 border border-transparent hover:border-blue-500/20 transition-all group"
                >
                  <div
                    className={cn(
                      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105',
                      shortcut.tone
                    )}
                  >
                    <shortcut.icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-bold text-[hsl(var(--foreground))] group-hover:text-blue-500 transition-colors">
                      {shortcut.label}
                    </p>
                    <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                      {shortcut.description}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[hsl(var(--muted-foreground))] group-hover:text-blue-500 group-hover:translate-x-1 transition-all shrink-0" />
                </Link>
              ))}
            </div>
          </Panel>

          {/* Students Directory Shortcut */}
          <Link
            href="/gvac/admin/students"
            className="block glass rounded-3xl p-4 sm:p-5 border border-[hsl(var(--border)/0.6)] shadow-md hover:shadow-lg hover:border-violet-500/30 transition-all group"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-violet-500/10 text-violet-500 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-sm sm:text-base text-[hsl(var(--foreground))] group-hover:text-violet-500 transition-colors">
                    Student Directory
                  </h4>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                    View preference status for all cohort students
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[hsl(var(--muted-foreground))] group-hover:text-violet-500 group-hover:translate-x-1 transition-all shrink-0" />
            </div>
          </Link>
        </div>
      </div>
    </DashboardContainer>
  )
}

