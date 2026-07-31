import { redirect } from 'next/navigation'
import { getSessionProfile, getSessionUser } from '@/lib/auth'
import { DashboardShell } from './dashboard-shell'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Both reads are request-cached, so the pages rendered inside this layout
  // reuse the same user/profile instead of re-querying Supabase per segment.
  const user = await getSessionUser()

  if (!user) {
    redirect('/portal')
  }

  const profile = await getSessionProfile()

  return <DashboardShell profile={profile}>{children}</DashboardShell>
}
