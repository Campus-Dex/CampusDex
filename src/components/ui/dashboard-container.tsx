import { cn } from '@/lib/utils'

interface DashboardContainerProps {
  children: React.ReactNode
  className?: string
  title?: string | React.ReactNode
  subtitle?: string
  description?: string
  action?: React.ReactNode
  actions?: React.ReactNode
  compactHeader?: boolean
}

export function DashboardContainer({ children, className, title, subtitle, description, action, actions, compactHeader }: DashboardContainerProps) {
  const displaySubtitle = subtitle || description
  const displayAction = action || actions
  return (
    <div className={cn("max-w-7xl mx-auto w-full animate-fade-in", compactHeader ? "space-y-2.5 sm:space-y-3.5" : "space-y-6", className)}>
      {(title || displayAction) && (
        <div className="flex items-start justify-between gap-4 w-full">
          <div className="min-w-0">
            {title && <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{title}</h1>}
            {displaySubtitle && <p className="text-[hsl(var(--muted-foreground))] text-xs sm:text-sm mt-1">{displaySubtitle}</p>}
          </div>
          {displayAction && <div className="shrink-0">{displayAction}</div>}
        </div>
      )}
      <div className={cn("w-full", compactHeader ? "space-y-3 sm:space-y-4" : "space-y-6")}>
        {children}
      </div>
    </div>
  )
}
