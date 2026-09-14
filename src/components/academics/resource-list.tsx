'use client'

import { useState } from 'react'
import { FileText, ChevronRight, Search } from 'lucide-react'
import type { ResourceRow } from '@/actions/academics'
import { MediaLightbox } from '@/components/ui/media-lightbox'
import { cn } from '@/lib/utils'

/** Subject search + course chips + file list. The student's own course is selected by default when it has files. */
export function ResourceList({ resources, myCourse, emptyText, searchPlaceholder }: { resources: ResourceRow[]; myCourse: string | null; emptyText: string; searchPlaceholder: string }) {
  const courses = [...new Set(resources.map(r => r.course))]
  const [course, setCourse] = useState<string>(myCourse && courses.includes(myCourse) ? myCourse : '')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const needle = q.trim().toLowerCase()
  const shown = resources.filter(r => (!course || r.course === course) && (!needle || r.title.toLowerCase().includes(needle)))

  if (resources.length === 0) {
    return (
      <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
        <FileText className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
        <p className="text-xs text-[hsl(var(--muted-foreground))]">{emptyText}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
        />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-0.5">
        {['', ...courses].map(c => (
          <button
            key={c}
            onClick={() => setCourse(c)}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-all',
              course === c ? 'gradient-primary text-white border-transparent' : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))]'
            )}
          >
            {c || 'All courses'}
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden">
        {shown.length === 0 && (
          <p className="p-5 text-xs text-[hsl(var(--muted-foreground))]">No match for “{q}”{course ? ` in ${course}` : ''}.</p>
        )}
        {shown.map(r => (
          <button
            key={r.id}
            type="button"
            onClick={() => setOpen(r.file_url)}
            className="w-full text-left px-5 py-3.5 border-b border-[hsl(var(--border)/0.3)] last:border-0 flex items-center gap-3 hover:bg-[hsl(var(--muted)/0.3)] transition-colors"
          >
            <FileText className="w-4 h-4 text-blue-500 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate">{r.title}</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {r.course}{r.semester ? ` · Sem ${r.semester}` : ''}{r.exam_year ? ` · ${r.exam_year}` : ''}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-[hsl(var(--muted-foreground))] shrink-0" />
          </button>
        ))}
      </div>
      {open && <MediaLightbox src={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
