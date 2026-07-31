import Link from 'next/link'
import { redirect } from 'next/navigation'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { Panel } from '@/components/gvac/controls'
import { GvacTimeline } from '@/components/gvac/timeline'
import { getStudentContext } from '@/actions/gvac'
import { isAdmin, isFaculty } from '@/lib/roles'
import { GvacSetupNotice } from '@/components/gvac/setup-notice'
import { daysUntilDeadline, isGvacProvisioned, isWindowOpen } from '@/lib/gvac'
import { GvacBackButton } from '@/components/gvac/back-button'
import { getSessionProfile, getSessionUser } from '@/lib/auth'
import { cn } from '@/lib/utils'
import {
  BookMarked,
  ChevronRight,
  GraduationCap,
  Layers,
  Megaphone,
} from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function GvacStudentDashboardPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()

  if (isAdmin(profile?.role)) redirect('/gvac/admin')
  if (isFaculty(profile?.role)) redirect('/gvac/faculty')

  const context = await getStudentContext()
  const { settings, submission, allocation, stage } = context

  if (!isGvacProvisioned(settings)) {
    return (
      <DashboardContainer>
        <GvacBackButton href="/gvac" label="Back to Portal" />
        <GvacSetupNotice />
      </DashboardContainer>
    )
  }

  const windowOpen = isWindowOpen(settings)
  const daysLeft = daysUntilDeadline(settings)

  const statCards = [
    {
      label: 'Available Courses',
      value: `${context.availableCourses} Courses`,
      sub: 'Open for selection',
      icon: BookMarked,
      tone: 'text-blue-500 bg-blue-500/10 dark:bg-blue-500/20 dark:text-blue-400',
      glow: 'bg-blue-500',
      href: '/gvac/preferences',
    },
    {
      label: 'Your Preferences',
      value: submission
        ? `${submission.choices?.length ?? 0} of ${settings?.required_preferences ?? 4} Selected`
        : 'Not Submitted',
      sub: submission ? 'Preferences locked' : 'Action required',
      icon: Layers,
      tone: submission
        ? 'text-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/20 dark:text-emerald-400'
        : 'text-amber-500 bg-amber-500/10 dark:bg-amber-500/20 dark:text-amber-400',
      glow: submission ? 'bg-emerald-500' : 'bg-amber-500',
      href: '/gvac/preferences',
    },
    {
      label: 'Allocated Course',
      value: allocation?.course?.code ?? 'Pending Allocation',
      sub: allocation?.course?.title ?? (stage === 'under_review' ? 'Seat review in progress' : 'Awaiting window closure'),
      icon: GraduationCap,
      tone: allocation?.course
        ? 'text-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/20 dark:text-emerald-400'
        : 'text-violet-500 bg-violet-500/10 dark:bg-violet-500/20 dark:text-violet-400',
      glow: allocation?.course ? 'bg-emerald-500' : 'bg-violet-500',
      href: '/gvac/my-courses',
    },
  ]

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac" label="Back to GVAC Options" />}
      title="GVAC Dashboard"
      subtitle={`${settings?.academic_term ?? 'Current Term'} · Status: ${windowOpen ? 'Preference window open' : 'Window closed'}`}
    >
      {/* Announcement Callout */}
      {settings?.announcement && (
        <div className="glass rounded-3xl p-4 sm:p-5 flex items-start gap-3.5 border-l-4 border-l-blue-500 bg-gradient-to-r from-blue-500/10 via-blue-500/5 to-transparent shadow-sm animate-fade-in">
          <Megaphone className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[hsl(var(--foreground))] font-medium leading-relaxed">
            {settings.announcement}
          </p>
        </div>
      )}

      {/* 3 Summary Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {statCards.map((card, index) => (
          <Link
            key={card.label}
            href={card.href}
            className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.6)] shadow-md hover:shadow-xl hover:scale-[1.02] transition-all flex flex-col justify-between group relative overflow-hidden"
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            {/* Ambient Background Glow */}
            <div
              className={cn(
                'w-28 h-28 rounded-full blur-3xl absolute -top-8 -right-8 opacity-20 pointer-events-none group-hover:opacity-40 transition-opacity',
                card.glow
              )}
            />

            <div className="flex items-center justify-between gap-3 mb-3 relative z-10">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                {card.label}
              </span>
              <div
                className={cn(
                  'w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-110',
                  card.tone
                )}
              >
                <card.icon className="w-5 h-5" />
              </div>
            </div>

            <div className="relative z-10">
              <p className="text-2xl sm:text-3xl font-black tracking-tight text-[hsl(var(--foreground))] truncate">
                {card.value}
              </p>
              <div className="flex items-center justify-between gap-2 mt-1.5">
                <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium truncate">
                  {card.sub}
                </p>
                <ChevronRight className="w-4 h-4 text-[hsl(var(--muted-foreground))] group-hover:text-blue-500 group-hover:translate-x-1 transition-all shrink-0" />
              </div>
            </div>
          </Link>
        ))}
      </div>

      {/* Course Stage Timeline */}
      <Panel
        title="Course Timeline"
        description="Where you are in this term's GVAC cycle"
        bodyClassName="p-5 sm:p-6"
      >
        <GvacTimeline stage={stage} />
      </Panel>
    </DashboardContainer>
  )
}
