'use client'

import { useEffect, useRef } from 'react'

/**
 * A feed video that plays while it is on screen and pauses when it scrolls off.
 *
 * Three things this has to get right, none of them obvious:
 *
 *   * It starts MUTED. Every browser blocks autoplay with sound, so an unmuted
 *     autoplay does not "mostly work" — it never starts at all. The native
 *     controls carry the volume slider, so unmuting stays one tap away.
 *
 *   * A video the viewer paused themselves stays paused. Scrolling past and
 *     back must not restart something they deliberately stopped, which is the
 *     single most irritating way to get this feature wrong.
 *
 *   * It honours prefers-reduced-motion. Autoplaying video is motion, and for
 *     some people that setting is a medical need rather than a preference.
 */
export function FeedVideo({ src, poster, className }: {
  src: string
  poster?: string
  className?: string
}) {
  const ref = useRef<HTMLVideoElement>(null)
  // Set when the viewer pressed pause, cleared when they press play.
  const pausedByViewer = useRef(false)
  // Distinguishes our own scroll-away pause from theirs, since both fire 'pause'.
  const pausingOurselves = useRef(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    // Not just "don't autoplay" — with reduced motion the video simply behaves
    // as a normal one the viewer starts themselves.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (pausedByViewer.current) return
          // Rejects when the browser refuses (an unmuted video, a background
          // tab, a rapid scroll that interrupts the play). None of those are
          // errors worth surfacing — the poster stays up and the viewer taps.
          el.play().catch(() => {})
        } else if (!el.paused) {
          pausingOurselves.current = true
          el.pause()
        }
      },
      // Half on screen: a video peeking in at the edge of the viewport should
      // not start, and the one the viewer is actually looking at should.
      { threshold: 0.5 },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      controls
      muted
      loop
      playsInline
      preload="metadata"
      onPause={() => {
        if (pausingOurselves.current) pausingOurselves.current = false
        else pausedByViewer.current = true
      }}
      onPlay={() => { pausedByViewer.current = false }}
      className={className}
    />
  )
}
