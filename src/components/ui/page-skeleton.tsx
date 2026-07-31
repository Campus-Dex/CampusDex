import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/**
 * Default route-level loading UI.
 *
 * Why every route needs one: without a `loading.tsx`, the App Router blocks on
 * the server and the browser keeps showing the *previous* page, frozen, for the
 * whole data waterfall — the single biggest reason navigation felt slow. With a
 * boundary, Next paints this instantly on click and streams the real content in
 * behind it, which is what makes a web app feel native.
 *
 * Deliberately generic and cheap: matching each page's exact layout would be a
 * maintenance burden that drifts, and the win is almost entirely in "something
 * appeared immediately", not in pixel-accurate mimicry.
 */
export function PageSkeleton({
  header = true,
  tiles = 0,
  variant = 'list',
  className,
}: {
  header?: boolean
  /** Render this many stat tiles above the body. */
  tiles?: number
  variant?: 'list' | 'grid' | 'table' | 'detail'
  className?: string
}) {
  return (
    <div
      className={cn('max-w-7xl mx-auto w-full space-y-6 animate-fade-in', className)}
      aria-busy="true"
      aria-label="Loading"
    >
      {header && (
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
      )}

      {tiles > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: tiles }).map((_, i) => (
            <div key={i} className="glass rounded-2xl p-5 space-y-3">
              <Skeleton className="h-9 w-9 rounded-xl" />
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-3 w-16" />
            </div>
          ))}
        </div>
      )}

      {variant === 'grid' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="glass rounded-2xl overflow-hidden">
              <Skeleton className="aspect-[16/9] w-full rounded-none" />
              <div className="p-4 space-y-3">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-3 w-full" />
                <div className="flex gap-2 pt-1">
                  <Skeleton className="h-8 flex-1 rounded-xl" />
                  <Skeleton className="h-8 flex-1 rounded-xl" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === 'list' && (
        <div className="glass rounded-2xl overflow-hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-4 px-5 py-4 border-b border-[hsl(var(--border)/0.3)] last:border-0"
            >
              <Skeleton className="w-11 h-11 rounded-xl shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-8 w-20 rounded-lg shrink-0 hidden sm:block" />
            </div>
          ))}
        </div>
      )}

      {variant === 'table' && (
        <div className="glass rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[hsl(var(--border)/0.5)] flex gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-3 flex-1" />
            ))}
          </div>
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="px-4 py-4 border-b border-[hsl(var(--border)/0.3)] last:border-0 flex gap-4 items-center"
            >
              {Array.from({ length: 5 }).map((_, j) => (
                <Skeleton key={j} className={cn('h-4', j === 0 ? 'flex-[1.5]' : 'flex-1')} />
              ))}
            </div>
          ))}
        </div>
      )}

      {variant === 'detail' && (
        <div className="space-y-4">
          <div className="glass rounded-2xl overflow-hidden">
            <Skeleton className="h-40 w-full rounded-none" />
            <div className="p-5 space-y-4">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 rounded-xl" />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
