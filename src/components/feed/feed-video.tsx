'use client'

import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * A feed video that plays while it is on screen and pauses when it scrolls off.
 * Enhanced with CampusDex interactive tap-to-watch full video overlay.
 */
export function FeedVideo({
  src,
  poster,
  className,
  onOpenModal,
  isModalOpen = false,
  resumeTime,
}: {
  src: string
  poster?: string
  className?: string
  onOpenModal?: (currentTime: number) => void
  isModalOpen?: boolean
  resumeTime?: number
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [isMuted, setIsMuted] = useState(true)
  // Set when the viewer pressed pause, cleared when they press play.
  const pausedByViewer = useRef(false)
  // Distinguishes our own scroll-away pause from theirs, since both fire 'pause'.
  const pausingOurselves = useRef(false)

  // When modal opens/closes, synchronize video playback and continuity position
  useEffect(() => {
    const el = ref.current
    if (!el) return

    if (isModalOpen) {
      pausingOurselves.current = true
      el.pause()
    } else {
      if (typeof resumeTime === 'number' && !isNaN(resumeTime) && resumeTime >= 0) {
        el.currentTime = resumeTime
      }
      if (!pausedByViewer.current) {
        el.play().catch(() => {})
      }
    }
  }, [isModalOpen, resumeTime])

  useEffect(() => {
    const el = ref.current
    if (!el) return

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (pausedByViewer.current || isModalOpen) return
          el.play().catch(() => {})
        } else if (!el.paused) {
          pausingOurselves.current = true
          el.pause()
        }
      },
      { threshold: 0.5 }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [isModalOpen])

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation()
    const el = ref.current
    if (!el) return
    const nextMuted = !el.muted
    el.muted = nextMuted
    setIsMuted(nextMuted)
  }

  const handleOpen = () => {
    const current = ref.current?.currentTime || 0
    onOpenModal?.(current)
  }

  return (
    <div 
      className={cn("relative group overflow-hidden cursor-pointer bg-black select-none", className)}
      onClick={handleOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          handleOpen()
        }
      }}
      title="Tap to watch full video"
    >
      <video
        ref={ref}
        src={src}
        poster={poster}
        muted={isMuted}
        loop
        playsInline
        preload="metadata"
        onPause={() => {
          if (pausingOurselves.current) pausingOurselves.current = false
          else pausedByViewer.current = true
        }}
        onPlay={() => {
          pausedByViewer.current = false
        }}
        className="w-full h-full object-contain max-h-[600px] pointer-events-none"
      />

      {/* Bottom Mute/Unmute Button */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center">
        <button
          type="button"
          onClick={toggleMute}
          className="p-1.5 text-white hover:text-white/80 transition-transform active:scale-75 focus:outline-none"
          title={isMuted ? 'Unmute' : 'Mute'}
          aria-label={isMuted ? 'Unmute video' : 'Mute video'}
        >
          {isMuted ? (
            <VolumeX className="w-6 h-6 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]" />
          ) : (
            <Volume2 className="w-6 h-6 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]" />
          )}
        </button>
      </div>
    </div>
  )
}

