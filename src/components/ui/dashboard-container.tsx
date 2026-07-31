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
  backButton?: React.ReactNode
}

export function DashboardContainer({ children, className, title, subtitle, description, action, actions, compactHeader, backButton }: DashboardContainerProps) {
  const displaySubtitle = subtitle || description
  const displayAction = action || actions
  return (
    <div className={cn("max-w-7xl mx-auto w-full animate-fade-in", compactHeader ? "space-y-2.5 sm:space-y-3.5" : "space-y-6", className)}>
      {(title || displayAction || backButton) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 w-full">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              {backButton}
              {title && (
                typeof title === 'string' ? (
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{title}</h1>
                ) : (
                  title
                )
              )}
            </div>
            {displaySubtitle && <p className="text-[hsl(var(--muted-foreground))] text-xs sm:text-sm mt-1">{displaySubtitle}</p>}
          </div>
          {displayAction && <div className="shrink-0 w-full sm:w-auto flex flex-wrap items-center gap-2">{displayAction}</div>}
        </div>
      )}
      <div className={cn("w-full", compactHeader ? "space-y-3 sm:space-y-4" : "space-y-6")}>
        {children}
      </div>
    </div>
  )
}
