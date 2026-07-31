'use client'

import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import type { LucideIcon } from 'lucide-react'

export interface Column<T> {
  key: string
  header: string
  /** Cell renderer; falls back to nothing if omitted. */
  render: (row: T) => React.ReactNode
  className?: string
  headerClassName?: string
  /** Hide below `lg` — for columns that are useful but not essential. */
  secondary?: boolean
}

interface DataTableProps<T> {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  loading?: boolean
  onRowClick?: (row: T) => void
  empty?: { icon: LucideIcon; title: string; description: string; action?: React.ReactNode }
  /**
   * Mobile presentation. A 9-column allocation table is unreadable on a phone
   * no matter how it scrolls, so pages supply a card layout instead.
   */
  renderCard?: (row: T) => React.ReactNode
  className?: string
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  loading,
  onRowClick,
  empty,
  renderCard,
  className,
}: DataTableProps<T>) {
  if (loading) return <TableSkeleton columns={columns.length} />

  if (rows.length === 0 && empty) {
    return (
      <div className="glass rounded-2xl">
        <EmptyState {...empty} />
      </div>
    )
  }

  return (
    <div className={className}>
      {/* Desktop / tablet */}
      <div className={cn('glass rounded-2xl overflow-hidden', renderCard && 'hidden md:block')}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-[hsl(var(--border)/0.5)]">
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={cn(
                      'text-left px-4 py-3 text-[10px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] whitespace-nowrap',
                      column.secondary && 'hidden lg:table-cell',
                      column.headerClassName
                    )}
                  >
                    {column.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  role={onRowClick ? 'button' : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            onRowClick(row)
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    'border-b border-[hsl(var(--border)/0.3)] last:border-0 transition-colors animate-fade-in',
                    onRowClick &&
                      'cursor-pointer hover:bg-blue-500/5 focus-visible:outline-none focus-visible:bg-blue-500/5'
                  )}
                  style={{ animationDelay: `${Math.min(index, 12) * 0.02}s`, opacity: 0 }}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        'px-4 py-3 align-middle',
                        column.secondary && 'hidden lg:table-cell',
                        column.className
                      )}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile */}
      {renderCard && (
        <div className="md:hidden space-y-2.5">
          {rows.map((row, index) => (
            <div
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className="animate-fade-in"
              style={{ animationDelay: `${Math.min(index, 12) * 0.03}s`, opacity: 0 }}
            >
              {renderCard(row)}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function TableSkeleton({ columns = 5, rows = 6 }: { columns?: number; rows?: number }) {
  return (
    <div className="glass rounded-2xl overflow-hidden" aria-busy="true" aria-label="Loading table">
      <div className="px-4 py-3 border-b border-[hsl(var(--border)/0.5)] flex gap-4">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-4 border-b border-[hsl(var(--border)/0.3)] last:border-0 flex gap-4 items-center">
          {Array.from({ length: columns }).map((_, j) => (
            <Skeleton key={j} className={cn('h-4', j === 0 ? 'flex-[1.5]' : 'flex-1')} />
          ))}
        </div>
      ))}
    </div>
  )
}
