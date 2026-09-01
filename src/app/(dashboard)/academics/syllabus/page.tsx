import { BookOpen } from 'lucide-react'
import { DashboardContainer } from '@/components/ui/dashboard-container'

// ponytail: no syllabus data source yet — add a table + admin upload like `classes`.
export default function AcademicsSyllabusPage() {
  return (
    <DashboardContainer title="Syllabus">
      <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
        <BookOpen className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
        <p className="text-sm font-semibold text-[hsl(var(--foreground))]">Syllabus not uploaded yet</p>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
          Your syllabus will show up here once an admin uploads it. Check back soon.
        </p>
      </div>
    </DashboardContainer>
  )
}
