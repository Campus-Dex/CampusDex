'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, ZoomIn, ZoomOut } from 'lucide-react'
import { cn } from '@/lib/utils'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5
const MAX_PDF_PAGES = 50

export function clampZoom(z: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100))
}

export const isPdfUrl = (url: string) => url.split('?')[0].toLowerCase().endsWith('.pdf')

/**
 * ImageKit rasterises one page of a document at this path. Pages past the end
 * return 400, which is how the viewer below discovers the page count.
 */
export const pdfThumbnailUrl = (url: string, page = 1, width = 1200) =>
  `${url.split('?')[0]}/ik-thumbnail.jpg?tr=w-${width},pg-${page}`

const touchDistance = (touches: React.TouchList) =>
  Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)

/**
 * Full-screen viewer for a post image or PDF. PDFs render as page images rather
 * than an embedded <object>: Android Chrome has no PDF plugin and shows a blank
 * frame there. Panning is the scroll container's job, so zoom only sets a width.
 */
export function MediaLightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(MIN_ZOOM)
  const [pageCount, setPageCount] = useState(1)
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)
  const isPdf = isPdfUrl(src)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleEscape)
    }
  }, [onClose])

  const pages = isPdf
    ? Array.from({ length: pageCount }, (_, i) => pdfThumbnailUrl(src, i + 1))
    : [src]

  const zoomed = zoom > MIN_ZOOM

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/95 flex flex-col animate-fade-in">
      {/* Controls */}
      <div className="flex items-center justify-end gap-1 p-3 text-white shrink-0">
        {isPdf && (
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors mr-auto"
          >
            Open original PDF
          </a>
        )}
        <button
          onClick={() => setZoom(z => clampZoom(z - 0.5))}
          disabled={zoom <= MIN_ZOOM}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 transition-colors"
          title="Zoom out"
        >
          <ZoomOut className="w-5 h-5" />
        </button>
        <span className="text-xs font-semibold tabular-nums w-12 text-center">{Math.round(zoom * 100)}%</span>
        <button
          onClick={() => setZoom(z => clampZoom(z + 0.5))}
          disabled={zoom >= MAX_ZOOM}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 transition-colors"
          title="Zoom in"
        >
          <ZoomIn className="w-5 h-5" />
        </button>
        <button
          onClick={onClose}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors ml-1"
          title="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Page(s) / pan area */}
      <div
        className="flex-1 flex flex-col gap-3 overflow-auto overscroll-contain p-2 scrollbar-thin"
        onClick={e => { if (e.target === e.currentTarget) onClose() }}
        onTouchStart={e => { if (e.touches.length === 2) pinch.current = { dist: touchDistance(e.touches), zoom } }}
        onTouchMove={e => {
          if (e.touches.length === 2 && pinch.current) {
            setZoom(clampZoom(pinch.current.zoom * (touchDistance(e.touches) / pinch.current.dist)))
          }
        }}
        onTouchEnd={e => { if (e.touches.length < 2) pinch.current = null }}
      >
        {pages.map((pageSrc, i) => (
          /* mx-auto, not justify-center: flex centering clips the overflowing edge */
          <img
            key={pageSrc}
            src={pageSrc}
            alt={isPdf ? `Page ${i + 1}` : ''}
            // Load the next page only once this one is known to exist; a 400 means
            // we ran past the end of the document, so stop asking for more.
            onLoad={() => { if (isPdf && i + 1 === pageCount && pageCount < MAX_PDF_PAGES) setPageCount(pageCount + 1) }}
            onError={() => { if (isPdf && i > 0) setPageCount(i) }}
            onClick={() => setZoom(z => (z > MIN_ZOOM ? MIN_ZOOM : 2.5))}
            style={zoomed ? { width: `${zoom * 100}%`, maxWidth: 'none' } : undefined}
            className={cn(
              'mx-auto object-contain select-none shrink-0',
              pages.length === 1 && 'my-auto',
              zoomed ? 'cursor-zoom-out' : 'max-w-full max-h-full cursor-zoom-in'
            )}
          />
        ))}
      </div>
    </div>,
    document.body
  )
}
