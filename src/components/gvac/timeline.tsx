import { cn } from '@/lib/utils'
import { TIMELINE_STEPS, timelineProgress } from '@/lib/gvac'
import type { GvacStudentStage } from '@/types/gvac'
import { Check } from 'lucide-react'

/**
 * The five-step GVAC journey. Horizontal on desktop, vertical on mobile —
 * a five-node horizontal rail at 375px is unreadable, and this is the one
 * component a student checks most often.
 */
export function GvacTimeline({ stage, className }: { stage: GvacStudentStage; className?: string }) {
  const progress = timelineProgress(stage)

  return (
    <ol className={cn('flex flex-col sm:flex-row sm:items-start gap-0 sm:gap-1', className)} aria-label="GVAC progress">
      {TIMELINE_STEPS.map((step, index) => {
        const done = index < progress
        const current = index === progress
        const upcoming = index > progress

        return (
          <li key={step.key} className="flex sm:flex-col sm:items-center gap-3 sm:gap-2 flex-1 min-w-0 relative">
            {/* Connector */}
            <div className="flex flex-col sm:flex-row items-center sm:w-full shrink-0 sm:absolute sm:top-3.5 sm:left-1/2 sm:-z-0">
              <span
                className={cn(
                  'hidden sm:block h-0.5 w-full transition-colors duration-500',
                  index === TIMELINE_STEPS.length - 1 && 'sm:hidden',
                  done ? 'bg-blue-500' : 'bg-[hsl(var(--border))]'
                )}
              />
            </div>

            <div className="flex sm:flex-col items-center gap-3 sm:gap-2 relative z-10">
              <div className="flex flex-col items-center">
                <span
                  className={cn(
                    'w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-all duration-300 border-2',
                    done && 'bg-blue-500 border-blue-500 text-white',
                    current && 'bg-blue-500/15 border-blue-500 text-blue-600 dark:text-blue-400 animate-pulse-glow',
                    upcoming && 'bg-[hsl(var(--card))] border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]'
                  )}
                  aria-current={current ? 'step' : undefined}
                >
                  {done ? <Check className="w-3.5 h-3.5" /> : index + 1}
                </span>
                {/* Vertical connector (mobile) */}
                {index < TIMELINE_STEPS.length - 1 && (
                  <span
                    className={cn(
                      'sm:hidden w-0.5 h-7 transition-colors duration-500',
                      done ? 'bg-blue-500' : 'bg-[hsl(var(--border))]'
                    )}
                  />
                )}
              </div>

              <p
                className={cn(
                  'text-xs font-semibold leading-tight sm:text-center pb-7 sm:pb-0 sm:px-1',
                  done || current ? 'text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))]'
                )}
              >
                {step.label}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
