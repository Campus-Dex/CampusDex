import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSessionContext, PERMISSIONS } from '@/lib/rbac'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Users } from 'lucide-react'
import type { Club } from '@/types/tenancy'

/**
 * Clubs directory. The query is RLS-scoped, so a user only ever sees clubs in
 * institutions they belong to (or, for org admins, across their org). No
 * institution_id filter is written in application code — the database enforces
 * isolation, and doing it in one place removes a whole class of leak bugs.
 */
export default async function ClubsPage() {
  const ctx = await getSessionContext()
  const supabase = await createClient()

  const { data } = await supabase
    .schema('app')
    .from('clubs')
    .select('id, name, slug, description, logo_url, category, member_count, status')
    .eq('status', 'active')
    .order('member_count', { ascending: false })

  const clubs = (data ?? []) as Pick<
    Club,
    'id' | 'name' | 'slug' | 'description' | 'logo_url' | 'category' | 'member_count' | 'status'
  >[]

  const canCreate = ctx?.can(PERMISSIONS.CLUB_CREATE)

  return (
    <DashboardContainer
      title="Clubs"
      subtitle="Student-led organizations at your institution"
      action={
        canCreate ? (
          <Link
            href="/app/admin/clubs"
            className="rounded-xl bg-[hsl(var(--primary))] px-4 py-2.5 text-sm font-semibold text-[hsl(var(--primary-foreground))]"
          >
            Manage clubs
          </Link>
        ) : undefined
      }
    >
      {clubs.length === 0 ? (
        <EmptyState icon={Users} title="No clubs yet" description="Clubs will appear here once created." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {clubs.map((club) => (
            <Link
              key={club.id}
              href={`/app/clubs/${club.slug}`}
              className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 hover:border-[hsl(var(--primary)/0.5)] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[hsl(var(--muted))] flex items-center justify-center text-lg font-bold overflow-hidden">
                  {club.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={club.logo_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    club.name.charAt(0)
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold truncate">{club.name}</div>
                  {club.category && (
                    <div className="text-xs text-[hsl(var(--muted-foreground))]">{club.category}</div>
                  )}
                </div>
              </div>
              {club.description && (
                <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))] line-clamp-2">{club.description}</p>
              )}
              <div className="mt-3 text-xs text-[hsl(var(--muted-foreground))]">
                {club.member_count} member{club.member_count === 1 ? '' : 's'}
              </div>
            </Link>
          ))}
        </div>
      )}
    </DashboardContainer>
  )
}
