'use client'

import { useState, useEffect } from 'react'
import { fetchMyTimetable } from '@/actions/classes'
import { MediaLightbox } from '@/components/ui/media-lightbox'
import { isPdfUrl, pdfThumbnailUrl } from '@/lib/media'
import { CalendarDays, Loader2, Maximize2 } from 'lucide-react'

/** The timetable of the class an admin put this student in. Own profile only —
 *  fetchMyTimetable reads the session, so it can never return another student's. */
export function TimetableTab() {
  const [data, setData] = useState<{ name?: string; imageUrl?: string | null } | null>(null)
  const [zoom, setZoom] = useState(false)

  useEffect(() => {
    fetchMyTimetable().then(setData).catch(() => setData({}))
  }, [])

  if (!data) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--muted-foreground))]" />
      </div>
    )
  }

  if (!data.name || !data.imageUrl) {
    return (
      <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
        <CalendarDays className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
        <p className="text-sm font-semibold text-[hsl(var(--foreground))]">
          {data.name ? 'Timetable not uploaded yet' : 'No class yet'}
        </p>
        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
          {data.name
            ? `The timetable for ${data.name} hasn't been uploaded. Check back soon.`
            : "You haven't been added to a class. Ask an admin to add you, then your timetable shows up here."}
        </p>
      </div>
    )
  }

  const thumb = isPdfUrl(data.imageUrl) ? pdfThumbnailUrl(data.imageUrl, 1) : data.imageUrl

  return (
    <div className="max-w-3xl mx-auto space-y-2">
      <h3 className="text-sm font-bold ml-2 text-[hsl(var(--muted-foreground))] uppercase tracking-wider">
        {data.name}
      </h3>

      {/* A timetable is unreadable at phone width, so the image is a tap target
          for the same pinch-zoom lightbox the feed uses. */}
      <button
        type="button"
        onClick={() => setZoom(true)}
        className="group relative block w-full rounded-2xl overflow-hidden border border-[hsl(var(--border)/0.5)] bg-card shadow-sm"
      >
        <img src={thumb} alt="Class timetable" className="w-full h-auto" />
        <span className="absolute top-3 right-3 p-2 rounded-full bg-black/50 text-white opacity-80 group-hover:opacity-100 transition-opacity">
          <Maximize2 className="w-4 h-4" />
        </span>
      </button>
      <p className="text-xs text-[hsl(var(--muted-foreground))] text-center">Tap the timetable to zoom in</p>

      {zoom && <MediaLightbox src={data.imageUrl} onClose={() => setZoom(false)} />}
    </div>
  )
}
