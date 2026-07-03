import { DashboardContainer } from '@/components/ui/dashboard-container'
import { ListSkeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <DashboardContainer title="Leaderboard" subtitle="See who's leading the campus rankings.">
      <ListSkeleton />
    </DashboardContainer>
  )
}
