import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getSessionUser } from '@/lib/auth'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { SignInActivity } from '@/components/settings/signin-activity'

/**
 * A user's own sign-in attempts, successful and failed.
 *
 * Like /settings/logins, the route carries NO user identifier — not a path
 * segment, not a query string — so whose activity renders comes only from the
 * session cookie and there is no link to edit to reach another account.
 */
export default async function SignInActivityPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  return (
    <DashboardContainer
      title="Sign-in activity"
      subtitle="Every successful and failed attempt to sign in to your account"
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
          If you see a sign-in you don&apos;t recognise, change your password straight away.
        </p>
        <SignInActivity />
      </div>
    </DashboardContainer>
  )
}
