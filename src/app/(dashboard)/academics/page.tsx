import Link from 'next/link'
import { BookOpen, FileQuestion, ChevronRight } from 'lucide-react'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { TimetableTab } from '@/components/profile/timetable-tab'

const options = [
  { href: '/academics/syllabus', label: 'Syllabus', icon: BookOpen, description: 'Subject-wise syllabus.' },
  { href: '/academics/pyqs', label: "PYQ's", icon: FileQuestion, description: 'Previous year question papers.' },
]

export default function AcademicsPage() {
  return (
    <DashboardContainer title="Academics">
      <section className="space-y-3">
        <h2 className="text-lg font-bold tracking-tight text-[hsl(var(--foreground))]">Time Table</h2>
        <TimetableTab />
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {options.map(({ href, label, icon: Icon, description }) => (
          <Link
            key={href}
            href={href}
            prefetch={true}
            className="group flex items-center gap-4 p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] card-hover"
          >
            <div className="w-12 h-12 shrink-0 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Icon className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold text-sm text-[hsl(var(--foreground))]">{label}</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{description}</p>
            </div>
            <ChevronRight className="w-4 h-4 shrink-0 text-[hsl(var(--muted-foreground))] group-hover:translate-x-0.5 transition-transform" />
          </Link>
        ))}
      </div>
    </DashboardContainer>
  )
}
