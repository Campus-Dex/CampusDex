import { CreateEventView } from '@/components/events/create-event-view'
import { fetchClubs } from '@/actions/clubs'
import { getSessionProfile } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { canCreateEvents } from '@/lib/roles'

export default async function CreateEventPage() {
  const profile = await getSessionProfile()
  if (!canCreateEvents(profile)) {
    redirect('/events')
  }

  const { clubs } = await fetchClubs()
  return <CreateEventView clubs={clubs || []} />
}
