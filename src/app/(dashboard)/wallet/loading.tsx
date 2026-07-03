import { DashboardContainer } from '@/components/ui/dashboard-container'
import { StatCardSkeleton, ListSkeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <DashboardContainer title="Wallet" subtitle="Track your campus points and transactions.">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        {[...Array(3)].map((_, i) => <StatCardSkeleton key={i} />)}
      </div>
      <ListSkeleton />
    </DashboardContainer>
  )
}
