import { FileQuestion } from 'lucide-react'
import { DashboardContainer } from '@/components/ui/dashboard-container'

// ponytail: no PYQ data source yet — add a table + admin upload like `classes`.
export default function AcademicsPyqsPage() {
  return (
    <DashboardContainer title="Previous Year Questions">
      <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
        <FileQuestion className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
        <p className="text-sm font-semibold text-[hsl(var(--foreground))]">No papers yet</p>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
          Previous year question papers will show up here once an admin uploads them.
        </p>
      </div>
    </DashboardContainer>
  )
}
