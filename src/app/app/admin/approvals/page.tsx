import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSessionContext, PERMISSIONS } from '@/lib/rbac'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { ClipboardCheck } from 'lucide-react'
import { ApprovalRow } from './approval-row'
import type { CampusEvent } from '@/types/tenancy'

/**
 * Event approval queue. Guarded at the page boundary (EVENT_APPROVE) and again
 * per-action in `decideEventAction`, with the DB approval trigger as the final
 * authority. RLS scopes the queue to the approver's institution.
 */
export default async function ApprovalsPage() {
  const ctx = await getSessionContext()
  if (!ctx) redirect('/login')
  if (!ctx.can(PERMISSIONS.EVENT_APPROVE)) redirect('/dashboard')

  const supabase = await createClient()
  const { data } = await supabase
    .schema('app')
    .from('events')
    .select('id, title, description, venue, start_date, is_flagship, club_id')
    .eq('status', 'pending_approval')
    .order('start_date', { ascending: true })

  const events = (data ?? []) as Pick<
    CampusEvent,
    'id' | 'title' | 'description' | 'venue' | 'start_date' | 'is_flagship' | 'club_id'
  >[]

  return (
    <DashboardContainer title="Pending Approvals" subtitle="Events awaiting your review">
      {events.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="All clear" description="No events are waiting for approval." />
      ) : (
        <div className="space-y-3">
          {events.map((e) => (
            <ApprovalRow
              key={e.id}
              event={{
                id: e.id,
                title: e.title,
                venue: e.venue,
                startDate: e.start_date,
                isFlagship: e.is_flagship,
              }}
            />
          ))}
        </div>
      )}
    </DashboardContainer>
  )
}
