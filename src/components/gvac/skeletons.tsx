import { Skeleton } from '@/components/ui/skeleton'
import { TableSkeleton } from '@/components/gvac/data-table'

export { TableSkeleton }

/** Header + stat tiles + two panels — the shape most GVAC pages settle into. */
export function GvacPageSkeleton({ tiles = 4, panels = 2 }: { tiles?: number; panels?: number }) {
  return (
    <div className="max-w-7xl mx-auto w-full space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>

      {tiles > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: tiles }).map((_, i) => (
            <div key={i} className="glass rounded-2xl p-5 space-y-3">
              <Skeleton className="h-9 w-9 rounded-xl" />
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
      )}

      {Array.from({ length: panels }).map((_, i) => (
        <div key={i} className="glass rounded-2xl p-5 space-y-4">
          <Skeleton className="h-4 w-40" />
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, j) => (
              <Skeleton key={j} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** Course catalogue: filter bar, card grid and the sticky preference board. */
export function GvacCatalogueSkeleton() {
  return (
    <div className="max-w-7xl mx-auto w-full space-y-6" aria-busy="true" aria-label="Loading courses">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex gap-2.5">
            <Skeleton className="h-11 flex-1 max-w-xs rounded-xl" />
            <Skeleton className="h-11 w-36 rounded-xl" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="glass rounded-2xl overflow-hidden">
                <Skeleton className="aspect-[16/9] w-full rounded-none" />
                <div className="p-4 space-y-3">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-3 w-3/4" />
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {Array.from({ length: 4 }).map((_, j) => (
                      <Skeleton key={j} className="h-3 w-full" />
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Skeleton className="h-8 flex-1 rounded-xl" />
                    <Skeleton className="h-8 flex-1 rounded-xl" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass rounded-2xl p-5 space-y-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-1.5 w-full rounded-full" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

/** Filter bar above a data table — the admin/faculty list pages. */
export function GvacTablePageSkeleton() {
  return (
    <div className="max-w-7xl mx-auto w-full space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Skeleton className="h-11 w-full max-w-xs rounded-xl" />
        <Skeleton className="h-11 w-32 rounded-xl" />
        <Skeleton className="h-11 w-32 rounded-xl" />
      </div>
      <TableSkeleton columns={6} rows={8} />
    </div>
  )
}
