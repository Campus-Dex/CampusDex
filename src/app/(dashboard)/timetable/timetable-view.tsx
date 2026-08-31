'use client'

import { useState } from 'react'
import { MediaLightbox } from '@/components/ui/media-lightbox'
import { isPdfUrl, pdfThumbnailUrl } from '@/lib/media'
import { Maximize2 } from 'lucide-react'

/** A timetable is unreadable at phone width, so the image is a tap target for
 *  the same pinch-zoom lightbox the feed uses. PDFs render page 1 as an image —
 *  Android Chrome shows a blank frame for an embedded <object>. */
export function TimetableView({ src }: { src: string }) {
  const [open, setOpen] = useState(false)
  const thumb = isPdfUrl(src) ? pdfThumbnailUrl(src, 1) : src

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block w-full rounded-2xl overflow-hidden border border-[hsl(var(--border)/0.5)] bg-card shadow-sm"
      >
        <img src={thumb} alt="Class timetable" className="w-full h-auto" />
        <span className="absolute top-3 right-3 p-2 rounded-full bg-black/50 text-white opacity-80 group-hover:opacity-100 transition-opacity">
          <Maximize2 className="w-4 h-4" />
        </span>
      </button>
      <p className="text-xs text-[hsl(var(--muted-foreground))] text-center">Tap the timetable to zoom in</p>

      {open && <MediaLightbox src={src} onClose={() => setOpen(false)} />}
    </>
  )
}
