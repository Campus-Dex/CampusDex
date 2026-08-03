import { fetchClubs } from '@/actions/clubs'
import { getSessionRole } from '@/lib/auth'
import { ClubsClient } from './clubs-client'
import type { ClubWithLeader } from '@/types/database'

export const dynamic = 'force-dynamic'

export default async function ClubsPage() {
  const [clubsResult, userRole] = await Promise.all([
    fetchClubs(),
    getSessionRole(),
  ])

  const initialClubs = (clubsResult.clubs || []) as ClubWithLeader[]
  const initialJoinedClubIds = clubsResult.joinedClubIds || []

  return (
    <ClubsClient
      initialClubs={initialClubs}
      initialJoinedClubIds={initialJoinedClubIds}
      userRole={userRole}
    />
  )
}
