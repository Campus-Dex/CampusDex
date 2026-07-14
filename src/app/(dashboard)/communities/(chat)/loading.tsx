import { DashboardContainer } from '@/components/ui/dashboard-container'
import { CardGridSkeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <DashboardContainer title="Communities" subtitle="Connect with your campus communities.">
      <CardGridSkeleton />
    </DashboardContainer>
  )
}
