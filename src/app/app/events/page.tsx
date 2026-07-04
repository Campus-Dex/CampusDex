import { createClient } from '@/lib/supabase/server'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { CalendarDays } from 'lucide-react'
import type { CampusEvent } from '@/types/tenancy'

const STATUS_STYLES: Record<string, string> = {
  approved: 'bg-emerald-500/15 text-emerald-600',
  ongoing: 'bg-blue-500/15 text-blue-600',
  completed: 'bg-slate-500/15 text-slate-500',
  pending_approval: 'bg-amber-500/15 text-amber-600',
  cancelled: 'bg-rose-500/15 text-rose-600',
}

/**
 * Events feed. RLS hides drafts from non-managers and scopes everything to the
 * caller's institution automatically — the page just renders what it's allowed
 * to read.
 */
export default async function EventsPage() {
  const supabase = await createClient()

  const { data } = await supabase
    .schema('app')
    .from('events')
    .select('id, title, description, banner_url, venue, start_date, status, registered_count, capacity')
    .neq('status', 'draft')
    .order('start_date', { ascending: true })

  const events = (data ?? []) as Pick<
    CampusEvent,
    'id' | 'title' | 'description' | 'banner_url' | 'venue' | 'start_date' | 'status' | 'registered_count' | 'capacity'
  >[]

  return (
    <DashboardContainer title="Events" subtitle="What's happening on campus">
      {events.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No events" description="Upcoming events will show up here." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((e) => (
            <div key={e.id} className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden">
              {e.banner_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.banner_url} alt="" className="w-full h-36 object-cover" />
              )}
              <div className="p-5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold">{e.title}</h3>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLES[e.status] ?? 'bg-[hsl(var(--muted))]'}`}>
                    {e.status.replace('_', ' ')}
                  </span>
                </div>
                {e.description && (
                  <p className="text-sm text-[hsl(var(--muted-foreground))] line-clamp-2">{e.description}</p>
                )}
                <div className="flex items-center gap-4 text-xs text-[hsl(var(--muted-foreground))] pt-1">
                  <span>{new Date(e.start_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                  {e.venue && <span>· {e.venue}</span>}
                  <span>
                    · {e.registered_count}
                    {e.capacity ? `/${e.capacity}` : ''} registered
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardContainer>
  )
}
