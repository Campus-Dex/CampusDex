'use client'

import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { EmptyState } from '@/components/ui/empty-state'
import { FilterBar } from '@/components/gvac/controls'
import { formatGvacDate } from '@/lib/gvac'
import type { GvacResource, GvacResourceType } from '@/types/gvac'
import { Download, ExternalLink, FileText, Film, Link2, Presentation, SearchX, Trash2 } from 'lucide-react'

const TYPE_META: Record<GvacResourceType, { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  pdf: { label: 'PDF', icon: FileText, tone: 'bg-red-500/10 text-red-500' },
  ppt: { label: 'Slides', icon: Presentation, tone: 'bg-orange-500/10 text-orange-500' },
  video: { label: 'Video', icon: Film, tone: 'bg-violet-500/10 text-violet-500' },
  link: { label: 'Link', icon: Link2, tone: 'bg-blue-500/10 text-blue-500' },
}

export function ResourceList({
  resources,
  onDelete,
  emptyTitle = 'No resources yet',
  emptyDescription = 'Your faculty coordinator has not uploaded any material for this course.',
}: {
  resources: GvacResource[]
  onDelete?: (resource: GvacResource) => void
  emptyTitle?: string
  emptyDescription?: string
}) {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase()
    return resources.filter((resource) => {
      if (type !== 'all' && resource.resource_type !== type) return false
      if (!term) return true
      return (
        resource.title.toLowerCase().includes(term) ||
        (resource.description ?? '').toLowerCase().includes(term)
      )
    })
  }, [resources, search, type])

  if (resources.length === 0) {
    return (
      <div className="glass rounded-2xl">
        <EmptyState icon={FileText} title={emptyTitle} description={emptyDescription} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search resources…"
        filters={[
          {
            key: 'type',
            label: 'Type',
            value: type,
            onChange: setType,
            options: [
              { value: 'all', label: 'All types' },
              ...Object.entries(TYPE_META).map(([value, meta]) => ({ value, label: meta.label })),
            ],
          },
        ]}
      />

      {visible.length === 0 ? (
        <div className="glass rounded-2xl">
          <EmptyState
            icon={SearchX}
            title="No matching resources"
            description="Try a different search term or resource type."
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visible.map((resource, index) => {
            const meta = TYPE_META[resource.resource_type] ?? TYPE_META.link
            const href = resource.file_url || resource.external_link || '#'
            const isExternal = !resource.file_url

            return (
              <li
                key={resource.id}
                className="glass rounded-2xl p-4 flex items-start gap-3.5 card-hover animate-fade-in"
                style={{ animationDelay: `${Math.min(index, 12) * 0.03}s`, opacity: 0 }}
              >
                <span className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', meta.tone)}>
                  <meta.icon className="w-4 h-4" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold leading-snug line-clamp-2">{resource.title}</p>
                  {resource.description && (
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2 leading-relaxed">
                      {resource.description}
                    </p>
                  )}
                  <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1.5 font-semibold uppercase tracking-wider">
                    {meta.label} · {formatGvacDate(resource.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={resource.file_url ? resource.title : undefined}
                    aria-label={`${isExternal ? 'Open' : 'Download'} ${resource.title}`}
                    className="p-2 rounded-lg hover:bg-blue-500/10 text-blue-500 transition-colors"
                  >
                    {isExternal ? <ExternalLink className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                  </a>

                  {onDelete && (
                    <button
                      onClick={() => onDelete(resource)}
                      aria-label={`Delete ${resource.title}`}
                      className="p-2 rounded-lg hover:bg-red-500/10 text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
