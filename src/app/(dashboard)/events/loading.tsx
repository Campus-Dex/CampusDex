import { DashboardContainer } from '@/components/ui/dashboard-container'
import { CardGridSkeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <DashboardContainer title="Events" subtitle="Discover and register for campus events.">
      <CardGridSkeleton />
    </DashboardContainer>
  )
}
