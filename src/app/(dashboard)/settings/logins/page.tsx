import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getSessionUser } from '@/lib/auth'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { LoginHistory } from '@/components/settings/login-history'

/**
 * A user's own sign-in history.
 *
 * The route takes NO user identifier — not a path segment, not a query string.
 * Whose history is shown comes only from the session cookie, so there is
 * nothing in the URL to edit in order to read somebody else's account. The
 * action behind it (`getMyLoginHistory`) is scoped the same way.
 */
export default async function LoginHistoryPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  return (
    <DashboardContainer
      title="Where you've logged in"
      subtitle="Devices and locations that have signed in to your account"
      className="max-w-3xl"
      backButton={
        <Link
          href="/settings"
          className="w-10 h-10 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] shadow-sm hover:shadow-md hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--foreground))] transition-all inline-flex items-center justify-center cursor-pointer shrink-0"
          title="Back to Settings"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
      }
    >
      <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] animate-fade-in">
        <p className="text-xs text-[hsl(var(--muted-foreground))] mb-4">
          If you don&apos;t recognise one of these sign-ins, change your password straight away.
        </p>
        <LoginHistory />
      </div>
    </DashboardContainer>
  )
}
