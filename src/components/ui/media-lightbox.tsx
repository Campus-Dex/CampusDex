'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, ZoomIn, ZoomOut } from 'lucide-react'
import { cn } from '@/lib/utils'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5

export function clampZoom(z: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100))
}

export const isPdfUrl = (url: string) => url.split('?')[0].toLowerCase().endsWith('.pdf')

const touchDistance = (touches: React.TouchList) =>
  Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)

/**
 * Full-screen viewer for a single post image or PDF. Panning is the scroll container's
 * job (works with touch for free), so zoom only has to change the image width.
 */
export function MediaLightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(MIN_ZOOM)
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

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

  // PDFs get the browser's own viewer full-bleed; it already has zoom and paging.
  if (isPdfUrl(src)) {
    return createPortal(
      <div className="fixed inset-0 z-[60] bg-black flex flex-col animate-fade-in">
        <div className="flex items-center justify-end p-2 shrink-0">
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <object data={`${src}#view=FitH`} type="application/pdf" className="flex-1 w-full">
          <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-4">
            <p className="text-gray-400">Your browser does not support inline PDFs.</p>
            <a href={src} target="_blank" rel="noreferrer" className="px-4 py-2 bg-[hsl(var(--primary))] text-white rounded-lg font-medium">
              Download PDF
            </a>
          </div>
        </object>
      </div>,
      document.body
    )
  }

  const zoomed = zoom > MIN_ZOOM

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black/95 flex flex-col animate-fade-in">
      {/* Controls */}
      <div className="flex items-center justify-end gap-1 p-3 text-white shrink-0">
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

      {/* Image / pan area */}
      <div
        className="flex-1 flex overflow-auto overscroll-contain p-2 scrollbar-thin"
        onClick={e => { if (e.target === e.currentTarget) onClose() }}
        onTouchStart={e => { if (e.touches.length === 2) pinch.current = { dist: touchDistance(e.touches), zoom } }}
        onTouchMove={e => {
          if (e.touches.length === 2 && pinch.current) {
            setZoom(clampZoom(pinch.current.zoom * (touchDistance(e.touches) / pinch.current.dist)))
          }
        }}
        onTouchEnd={e => { if (e.touches.length < 2) pinch.current = null }}
      >
        {/* m-auto, not justify-center: flex centering clips the overflowing edge */}
        <img
          src={src}
          alt=""
          onClick={() => setZoom(z => (z > MIN_ZOOM ? MIN_ZOOM : 2.5))}
          style={zoomed ? { width: `${zoom * 100}%`, maxWidth: 'none' } : undefined}
          className={cn('m-auto object-contain select-none', zoomed ? 'cursor-zoom-out' : 'max-w-full max-h-full cursor-zoom-in')}
        />
      </div>
    </div>,
    document.body
  )
}
