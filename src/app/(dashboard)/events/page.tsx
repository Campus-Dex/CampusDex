import { fetchEvents } from '@/actions/events'
import { fetchClubs } from '@/actions/clubs'
import { getSessionRole } from '@/lib/auth'
import { EventsClient } from './events-client'
import type { EventWithOrganizer } from '@/types/database'

export const dynamic = 'force-dynamic'

export default async function EventsPage() {
  const [eventsResult, clubsResult, userRole] = await Promise.all([
    fetchEvents('all'),
    fetchClubs(),
    getSessionRole(),
  ])

  const initialEvents = (eventsResult.events || []) as EventWithOrganizer[]
  const initialClubs = clubsResult.clubs || []

  return (
    <EventsClient 
      initialEvents={initialEvents} 
      clubs={initialClubs} 
      userRole={userRole} 
    />
  )
}
