import { getSessionContext } from '@/lib/rbac'
import { createClient } from '@/lib/supabase/server'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { ROLE_LABELS } from '@/lib/rbac/roles'
import * as Lucide from 'lucide-react'

/**
 * Role-adaptive home. All counts are produced by RLS-scoped queries, so each
 * role automatically sees the right slice: a super admin sees the platform, an
 * org admin their organization, an institution admin/faculty/student their
 * institution — from the SAME code, no per-role branching on the data.
 */

async function count(table: string, filter?: (q: any) => any) {
  const supabase = await createClient()
  let q = supabase.schema('app').from(table).select('id', { count: 'exact', head: true })
  if (filter) q = filter(q)
  const { count } = await q
  return count ?? 0
}

function StatTile({ icon, label, value }: { icon: string; label: string; value: number | string }) {
  const Cmp = (Lucide as Record<string, unknown>)[icon] as React.ComponentType<{ className?: string }> | undefined
  const Icon = Cmp ?? Lucide.Circle
  return (
    <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-[hsl(var(--muted-foreground))]">{label}</span>
        <Icon className="w-5 h-5 text-[hsl(var(--primary))]" />
      </div>
      <div className="mt-3 text-3xl font-black tracking-tight">{value}</div>
    </div>
  )
}

export default async function DashboardPage() {
  const ctx = await getSessionContext()
  if (!ctx) return null

  const nowIso = new Date().toISOString()

  // Counts are RLS-scoped to the caller's tenant automatically.
  const [clubs, upcoming, certificates] = await Promise.all([
    count('clubs'),
    count('events', (q) => q.gte('start_date', nowIso).neq('status', 'draft')),
    count('certificates'),
  ])

  const isPlatform = ctx.isSuperAdmin
  const isOrg = ctx.user.role === 'organization_admin'
  const isAdminLike = isPlatform || isOrg || ctx.user.role === 'institution_admin'

  const tiles: { icon: string; label: string; value: number }[] = []
  if (isPlatform) tiles.push({ icon: 'Globe', label: 'Organizations', value: await count('organizations') })
  if (isPlatform || isOrg) tiles.push({ icon: 'Building', label: 'Institutions', value: await count('institutions') })
  if (isAdminLike) tiles.push({ icon: 'IdCard', label: 'People', value: await count('users') })
  tiles.push({ icon: 'Users', label: 'Clubs', value: clubs })
  tiles.push({ icon: 'CalendarDays', label: 'Upcoming Events', value: upcoming })
  tiles.push({ icon: 'Award', label: isAdminLike ? 'Certificates Issued' : 'My Certificates', value: certificates })

  return (
    <DashboardContainer
      title={`Welcome, ${ctx.user.fullName.split(' ')[0]}`}
      subtitle={`${ROLE_LABELS[ctx.user.role]} dashboard`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {tiles.map((t) => (
          <StatTile key={t.label} {...t} />
        ))}
      </div>

      {ctx.clubRoles.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
            Your leadership
          </h2>
          <div className="flex flex-wrap gap-2">
            {ctx.clubRoles.map((c) => (
              <span
                key={c.clubId}
                className="rounded-full bg-[hsl(var(--muted))] px-3 py-1 text-xs font-medium"
              >
                {c.role.replace('_', ' ')}
              </span>
            ))}
          </div>
        </section>
      )}
    </DashboardContainer>
  )
}
