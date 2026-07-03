import { DashboardContainer } from '@/components/ui/dashboard-container'
import { Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <DashboardContainer title="Settings" subtitle="Manage your account and preferences.">
      <div className="glass rounded-2xl p-6 space-y-5">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-8 w-16 rounded-lg" />
          </div>
        ))}
      </div>
    </DashboardContainer>
  )
}
