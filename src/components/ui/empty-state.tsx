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
      className={cn("bg-transparent border-none shadow-none py-16 px-6 text-center animate-fade-in flex flex-col items-center justify-center w-full max-w-md mx-auto my-auto min-h-[280px]", className)}
      style={{ animationDelay: `${delay}s`, opacity: 0 }}
    >
      {Icon && (
        <div className="mb-3.5 text-blue-500 flex items-center justify-center">
          <Icon className="w-10 h-10 stroke-[2]" />
        </div>
      )}
      <h3 className="text-lg sm:text-xl font-extrabold tracking-tight mb-1.5 text-[hsl(var(--foreground))]">{title}</h3>
      <p className="text-[hsl(var(--muted-foreground))] text-xs sm:text-sm max-w-sm mx-auto mb-5 font-medium leading-relaxed">
        {description}
      </p>
      {action && <div>{action}</div>}
    </div>
  )
}
