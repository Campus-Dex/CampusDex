import { redirect } from 'next/navigation'
import { getSessionContext, buildNav } from '@/lib/rbac'
import { AppShell } from './app-shell'
import { PendingApproval } from './pending-approval'

/**
 * Tenant-aware application shell.
 *
 * This route group is fully driven by the RBAC layer: the session is resolved
 * once, the navigation is assembled from the caller's permissions + leadership,
 * and pending users are parked on an approval screen. Nothing here is
 * role-hardcoded — a student who becomes a club president simply gains nav
 * entries on their next request.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getSessionContext()
  if (!ctx) redirect('/login')

  // Faculty/students awaiting institution-admin approval can't use the app yet.
  if (!ctx.isActive) {
    return (
      <PendingApproval
        fullName={ctx.user.fullName}
        status={ctx.user.status}
      />
    )
  }

  const navGroups = buildNav(ctx)

  return (
    <AppShell
      navGroups={navGroups}
      user={{
        fullName: ctx.user.fullName,
        email: ctx.user.email,
        avatarUrl: ctx.user.avatarUrl,
        role: ctx.user.role,
      }}
    >
      {children}
    </AppShell>
  )
}
