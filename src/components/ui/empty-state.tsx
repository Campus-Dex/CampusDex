import { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: React.ReactNode
  className?: string
  delay?: number
}

export function EmptyState({ icon: Icon, title, description, action, className, delay = 0 }: EmptyStateProps) {
  return (
    <div 
      className={cn("bg-transparent border-none shadow-none py-12 px-6 text-center animate-fade-in flex flex-col items-center justify-center w-full max-w-md mx-auto", className)}
      style={{ animationDelay: `${delay}s`, opacity: 0 }}
    >
      {Icon && (
        <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mb-4 text-blue-500 shadow-sm">
          <Icon className="w-8 h-8 stroke-[2.25]" />
        </div>
      )}
      <h3 className="text-lg sm:text-xl font-extrabold tracking-tight mb-1.5">{title}</h3>
      <p className="text-[hsl(var(--muted-foreground))] text-xs sm:text-sm max-w-sm mx-auto mb-5 font-medium">
        {description}
      </p>
      {action && <div>{action}</div>}
    </div>
  )
}
