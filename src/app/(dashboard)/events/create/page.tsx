import { CreateEventView } from '@/components/events/create-event-view'
import { fetchClubs } from '@/actions/clubs'
import { getUserRole } from '@/actions/auth'
import { redirect } from 'next/navigation'
import { isAdmin, isClubLeader } from '@/lib/roles'

export default async function CreateEventPage() {
  const role = await getUserRole()
  if (!isAdmin(role) && !isClubLeader(role)) {
    redirect('/events')
  }

  const { clubs } = await fetchClubs()
  return <CreateEventView clubs={clubs || []} />
}
