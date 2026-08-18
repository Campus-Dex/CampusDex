import { fetchEvents } from '@/actions/events'
import { fetchClubs } from '@/actions/clubs'
import { getSessionProfile } from '@/lib/auth'
import { EventsClient } from './events-client'
import type { EventWithOrganizer } from '@/types/database'
import { canCreateEvents } from '@/lib/roles'

export const dynamic = 'force-dynamic'

export default async function EventsPage() {
  const [eventsResult, clubsResult, profile] = await Promise.all([
    fetchEvents('all'),
    fetchClubs(),
    getSessionProfile(),
  ])

  const initialEvents = (eventsResult.events || []) as EventWithOrganizer[]
  const initialClubs = clubsResult.clubs || []

  return (
    <EventsClient 
      initialEvents={initialEvents} 
      clubs={initialClubs} 
      userRole={profile?.role ?? null}
      canCreate={canCreateEvents(profile)}
    />
  )
}
