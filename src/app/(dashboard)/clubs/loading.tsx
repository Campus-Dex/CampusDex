import { DashboardContainer } from '@/components/ui/dashboard-container'
import { CardGridSkeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <DashboardContainer title="Clubs" subtitle="Explore and join student clubs.">
      <CardGridSkeleton />
    </DashboardContainer>
  )
}
