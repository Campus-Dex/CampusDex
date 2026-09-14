'use client'

import { useState } from 'react'
import { Folder, FileText, ChevronRight, ArrowLeft, Search } from 'lucide-react'
import type { ResourceRow } from '@/actions/academics'
import { MediaLightbox } from '@/components/ui/media-lightbox'
import { cn } from '@/lib/utils'

/**
 * PYQs as folders: course chips → one folder per subject → that subject's papers.
 * The student's own course is selected by default when it has folders.
 */
export function PyqFolders({ resources, myCourse }: { resources: ResourceRow[]; myCourse: string | null }) {
  const courses = [...new Set(resources.map(r => r.course))]
  const [course, setCourse] = useState<string>(myCourse && courses.includes(myCourse) ? myCourse : '')
  const [q, setQ] = useState('')
  const [folder, setFolder] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  if (resources.length === 0) {
    return (
      <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
        <FileText className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
        <p className="text-xs text-[hsl(var(--muted-foreground))]">Previous year question papers will show up here once an admin uploads them.</p>
      </div>
    )
  }

  const inCourse = resources.filter(r => !course || r.course === course)
  const needle = q.trim().toLowerCase()

  // Folder key is subject; rows without one (shouldn't happen for PYQs) fall back to the title.
  const subjectOf = (r: ResourceRow) => r.subject || r.title
  const folders = [...new Set(inCourse.map(subjectOf))]
    .filter(s => !needle || s.toLowerCase().includes(needle))
    .map(s => {
      const papers = inCourse.filter(r => subjectOf(r) === s)
      return { subject: s, count: papers.length, semester: papers[0].semester }
    })

  const papers = folder ? inCourse.filter(r => subjectOf(r) === folder) : []

  return (
    <div className="space-y-4">
      {folder ? (
        <>
          <button onClick={() => setFolder(null)} className="flex items-center gap-2 text-sm font-semibold text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]">
            <ArrowLeft className="w-4 h-4" /> All subjects
          </button>
          <div className="flex items-center gap-3">
            <Folder className="w-6 h-6 text-amber-500" />
            <div>
              <h2 className="font-bold">{folder}</h2>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">{papers.length} paper{papers.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden">
            {papers.map(r => (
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
                    {r.course} · Sem {r.semester}{r.exam_year ? ` · ${r.exam_year}` : ''}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[hsl(var(--muted-foreground))] shrink-0" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Search by subject, e.g. Multimedia Technology"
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
          {folders.length === 0 ? (
            <p className="p-5 text-xs text-[hsl(var(--muted-foreground))]">No subject matches “{q}”{course ? ` in ${course}` : ''}.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {folders.map(f => (
                <button
                  key={f.subject}
                  type="button"
                  onClick={() => setFolder(f.subject)}
                  className="group flex items-center gap-3 p-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] card-hover text-left"
                >
                  <Folder className="w-8 h-8 text-amber-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{f.subject}</p>
                    <p className="text-xs text-[hsl(var(--muted-foreground))]">Sem {f.semester} · {f.count} paper{f.count === 1 ? '' : 's'}</p>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0 text-[hsl(var(--muted-foreground))] group-hover:translate-x-0.5 transition-transform" />
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {open && <MediaLightbox src={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
