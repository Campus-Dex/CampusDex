import { DashboardContainer } from '@/components/ui/dashboard-container'
import { StatCardSkeleton, ListSkeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <DashboardContainer title="Admin Dashboard" subtitle="Manage users, clubs, events, and content.">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        {[...Array(4)].map((_, i) => <StatCardSkeleton key={i} />)}
      </div>
      <ListSkeleton />
    </DashboardContainer>
  )
}
