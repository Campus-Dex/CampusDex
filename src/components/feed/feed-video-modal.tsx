'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  X, 
  ArrowLeft,
  Heart, 
  MessageCircle, 
  Volume2, 
  VolumeX, 
  Play, 
  Pause, 
  ChevronDown
} from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'
import { formatRelativeTime, getInitials, cn } from '@/lib/utils'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { CommentSection } from './comment-section'
import type { PostWithAuthor } from '@/types/database'

interface PostWithStatus extends PostWithAuthor {
  user_has_saved?: boolean
  user_has_liked?: boolean
}

interface FeedVideoModalProps {
  post: PostWithStatus
  videoSrc: string
  isOpen: boolean
  initialTime?: number
  onClose: (lastTime?: number) => void
  onLikeToggle: (postId: string, liked: boolean) => void
  currentUserId?: string
  userRole?: string
  commentCount: number
  onCommentCountChange: (delta: number) => void
}

function formatDuration(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00'
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`
}

export function FeedVideoModal({
  post,
  videoSrc,
  isOpen,
  initialTime = 0,
  onClose,
  onLikeToggle,
  currentUserId,
  userRole,
  commentCount,
  onCommentCountChange,
}: FeedVideoModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const scrubberRef = useRef<HTMLDivElement>(null)
  
  const [isPlaying, setIsPlaying] = useState(true)
  const [isMuted, setIsMuted] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [showComments, setShowComments] = useState(false)
  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false)
  const [showCenterPlayIcon, setShowCenterPlayIcon] = useState<boolean | null>(null)
  const [showHeartBurst, setShowHeartBurst] = useState(false)
  const [isScrubbing, setIsScrubbing] = useState(false)
  const [isPortrait, setIsPortrait] = useState(true)
  // The comments panel exists at two breakpoints (side drawer / bottom sheet).
  // CSS alone would mount BOTH CommentSections and fire two of every request,
  // so pick the one to mount instead of hiding the loser.
  const [isDesktop, setIsDesktop] = useState(false)
  const lastTapRef = useRef<number>(0)
  const playIconTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const isLiked = Boolean(post.user_has_liked)
  const likeCount = post.like_count || 0
  const userMutedRef = useRef(false)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const sync = () => setIsDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  // Keep DOM video element muted property in sync with state
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted
    }
  }, [isMuted])

  const handleClose = useCallback(() => {
    const current = videoRef.current?.currentTime || 0
    onClose(current)
  }, [onClose])

  // Lock body scroll and set up keyboard navigation
  useEffect(() => {
    if (!isOpen) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid intercepting input fields inside comments
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return
      }

      if (e.key === 'Escape') {
        handleClose()
      } else if (e.code === 'Space') {
        e.preventDefault()
        togglePlay()
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault()
        toggleMute()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (videoRef.current) {
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5)
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (videoRef.current) {
          videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 5)
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, duration, handleClose])

  // Play video with audio ON when modal opens, resuming smoothly from initialTime
  useEffect(() => {
    if (isOpen && videoRef.current) {
      if (typeof initialTime === 'number' && initialTime > 0) {
        videoRef.current.currentTime = initialTime
        setCurrentTime(initialTime)
      } else {
        videoRef.current.currentTime = 0
      }
      const isMutedByUser = userMutedRef.current
      videoRef.current.muted = isMutedByUser
      setIsMuted(isMutedByUser)

      const playPromise = videoRef.current.play()
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true)
            if (typeof initialTime === 'number' && initialTime > 0 && videoRef.current) {
              videoRef.current.currentTime = initialTime
            }
            if (!userMutedRef.current && videoRef.current) {
              videoRef.current.muted = false
              setIsMuted(false)
            }
          })
          .catch(() => {
            // If browser strictly blocks unmuted initial play, start muted to keep playing
            if (videoRef.current && !userMutedRef.current) {
              videoRef.current.muted = true
              videoRef.current.play().then(() => {
                setIsPlaying(true)
                if (typeof initialTime === 'number' && initialTime > 0 && videoRef.current) {
                  videoRef.current.currentTime = initialTime
                }
                if (videoRef.current && !userMutedRef.current) {
                  videoRef.current.muted = false
                  setIsMuted(false)
                }
              }).catch(() => {})
            }
          })
      }
    }
  }, [isOpen, initialTime])

  const togglePlay = useCallback(() => {
    const v = videoRef.current
    if (!v) return

    if (v.paused) {
      v.play().catch(() => {})
      setIsPlaying(true)
      triggerCenterIcon(true)
    } else {
      v.pause()
      setIsPlaying(false)
      triggerCenterIcon(false)
    }
  }, [])

  const triggerCenterIcon = (playing: boolean) => {
    setShowCenterPlayIcon(playing)
    if (playIconTimeoutRef.current) clearTimeout(playIconTimeoutRef.current)
    playIconTimeoutRef.current = setTimeout(() => {
      setShowCenterPlayIcon(null)
    }, 700)
  }

  const toggleMute = useCallback(() => {
    if (!videoRef.current) return
    const newMuted = !videoRef.current.muted
    videoRef.current.muted = newMuted
    setIsMuted(newMuted)
    userMutedRef.current = newMuted // user explicitly toggled it
  }, [])

  const handleVideoTouchOrClick = (e: React.MouseEvent | React.TouchEvent) => {
    // If the browser initially muted autoplay and the user hasn't explicitly muted, unmute on touch!
    if (!userMutedRef.current && videoRef.current && videoRef.current.muted) {
      videoRef.current.muted = false
      setIsMuted(false)
    }

    // Don't trigger if clicked on controls or bottom overlay
    const target = e.target as HTMLElement
    if (target.closest('button') || target.closest('[data-control="true"]')) {
      return
    }

    const now = Date.now()
    const DOUBLE_TAP_THRESHOLD = 300

    if (now - lastTapRef.current < DOUBLE_TAP_THRESHOLD) {
      // Double tap detected -> Like video
      handleDoubleTapLike()
      lastTapRef.current = 0
    } else {
      lastTapRef.current = now
      // Delay single tap to differentiate double tap
      setTimeout(() => {
        if (Date.now() - lastTapRef.current >= DOUBLE_TAP_THRESHOLD && lastTapRef.current !== 0) {
          togglePlay()
        }
      }, DOUBLE_TAP_THRESHOLD)
    }
  }

  const handleDoubleTapLike = () => {
    setShowHeartBurst(true)
    setTimeout(() => setShowHeartBurst(false), 900)

    if (!isLiked) {
      onLikeToggle(post.id, true)
    }
  }

  const handleLikeClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    onLikeToggle(post.id, !isLiked)
  }

  const handleScrubberClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    if (!scrubberRef.current || !videoRef.current || duration === 0) return
    const rect = scrubberRef.current.getBoundingClientRect()
    const clickX = Math.max(0, Math.min(rect.width, e.clientX - rect.left))
    const percentage = clickX / rect.width
    const targetTime = percentage * duration
    videoRef.current.currentTime = targetTime
    setCurrentTime(targetTime)
  }

  if (!isOpen) return null

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0
  const authorName = post.profiles?.full_name || 'Campus Member'
  const authorUsername = post.profiles?.username || post.profiles?.roll_no || 'student'
  const authorAvatar = post.profiles?.avatar_url
  const hasMultipleLines = (post.content || '').length > 110 || (post.content || '').includes('\n')

  return createPortal(
    <div className="fixed inset-0 z-[70] bg-black/95 backdrop-blur-xl flex items-center justify-center select-none overflow-hidden animate-fade-in">
      {/* Background ambient video blur for cinema glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-25 filter blur-3xl scale-110">
        <video
          src={videoSrc}
          muted
          loop
          playsInline
          autoPlay
          className="w-full h-full object-cover"
        />
      </div>

      {/* Top Bar / Exit Header */}
      <div className="absolute top-0 inset-x-0 z-30 p-4 flex items-center justify-start pointer-events-auto bg-gradient-to-b from-black/80 via-black/40 to-transparent">
        <button
          onClick={handleClose}
          className="p-2 text-white hover:text-white/80 transition-transform active:scale-75 focus:outline-none"
          title="Exit video"
          aria-label="Exit video"
        >
          <ArrowLeft className="w-7 h-7 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] stroke-[2.5]" />
        </button>
      </div>

      {/* Main Container: Video stage + Optional side comments panel */}
      <div className="relative w-full h-full max-h-screen flex items-center justify-center p-0 sm:p-4">
        <div className="relative flex items-center justify-center w-full h-full max-w-5xl">
          {/* Video Player Container */}
          <div
            className={cn(
              "relative h-full w-full max-h-[100dvh] sm:max-h-[92vh] flex items-center justify-center bg-black sm:rounded-2xl overflow-hidden shadow-2xl transition-all duration-300",
              showComments ? "max-w-[420px] md:max-w-[480px]" : "max-w-[520px]",
              isPortrait ? "sm:aspect-[9/16] sm:max-w-[480px]" : "max-w-4xl"
            )}
            onClick={handleVideoTouchOrClick}
          >
            {/* The Actual Video */}
            <video
              ref={videoRef}
              src={videoSrc}
              loop
              playsInline
              muted={isMuted}
              className={cn(
                "w-full h-full cursor-pointer transition-all duration-200",
                isPortrait ? "object-cover" : "object-contain"
              )}
              onTimeUpdate={() => {
                if (videoRef.current && !isScrubbing) {
                  setCurrentTime(videoRef.current.currentTime)
                }
              }}
              onLoadedMetadata={() => {
                if (videoRef.current) {
                  setDuration(videoRef.current.duration)
                  const isVert = videoRef.current.videoHeight >= videoRef.current.videoWidth
                  setIsPortrait(isVert)
                  if (typeof initialTime === 'number' && initialTime > 0) {
                    videoRef.current.currentTime = initialTime
                    setCurrentTime(initialTime)
                  }
                }
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
            />

            {/* Center Animated Play / Pause Icon Pop */}
            <AnimatePresence>
              {showCenterPlayIcon !== null && (
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1.2, opacity: 0.95 }}
                  exit={{ scale: 1.5, opacity: 0 }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  className="absolute inset-0 pointer-events-none flex items-center justify-center z-20"
                >
                  {showCenterPlayIcon ? (
                    <Play className="w-16 h-16 fill-white text-white translate-x-1 drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]" />
                  ) : (
                    <Pause className="w-16 h-16 fill-white text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.95)]" />
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Double Tap Heart Burst Animation */}
            <AnimatePresence>
              {showHeartBurst && (
                <motion.div
                  initial={{ scale: 0, opacity: 0, rotate: -20 }}
                  animate={{ scale: [0, 1.3, 1.1], opacity: 1, rotate: 0 }}
                  exit={{ scale: 1.6, opacity: 0 }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  className="absolute inset-0 pointer-events-none flex items-center justify-center z-25"
                >
                  <div className="relative">
                    <Heart className="w-28 h-28 text-rose-500 fill-rose-500 drop-shadow-[0_0_35px_rgba(244,63,94,0.85)] animate-heart-beat" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Floating Action Bar (Right Side) */}
            <div 
              data-control="true"
              className="absolute right-3 bottom-24 sm:bottom-20 z-30 flex flex-col items-center gap-5 text-white pointer-events-auto"
              onClick={e => e.stopPropagation()}
            >
              {/* Like Button */}
              <button
                onClick={handleLikeClick}
                className="group flex flex-col items-center gap-1 focus:outline-none"
                title={isLiked ? 'Unlike' : 'Like'}
              >
                <div className="p-2 transition-transform duration-200 active:scale-75 group-hover:scale-110">
                  <Heart
                    className={cn(
                      "w-8 h-8 transition-all drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]",
                      isLiked 
                        ? "text-rose-500 fill-rose-500 drop-shadow-[0_0_12px_rgba(244,63,94,0.7)]" 
                        : "text-white stroke-[2.2] fill-transparent hover:text-white/90"
                    )}
                  />
                </div>
                <span className="text-xs font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">{likeCount}</span>
              </button>

              {/* Comment Button */}
              <button
                onClick={() => setShowComments(prev => !prev)}
                className="group flex flex-col items-center gap-1 focus:outline-none"
                title="View comments"
              >
                <div className="p-2 transition-transform duration-200 active:scale-75 group-hover:scale-110">
                  <MessageCircle 
                    className={cn(
                      "w-8 h-8 transition-all drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] stroke-[2.2]",
                      showComments ? "text-blue-400 fill-blue-500/20" : "text-white hover:text-white/90 fill-transparent"
                    )} 
                  />
                </div>
                <span className="text-xs font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">{commentCount}</span>
              </button>
            </div>

            {/* Bottom Overlay: Author Info, Caption, Audio Tag, and Timeline */}
            <div 
              data-control="true"
              className="absolute inset-x-0 bottom-0 z-20 pt-16 pb-3 px-4 bg-gradient-to-t from-black/95 via-black/60 to-transparent pointer-events-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="pr-14">
                {/* Author Header */}
                <div className="flex items-center gap-2.5 mb-2">
                  <Link 
                    href={`/profile/${post.profiles?.username || post.profiles?.roll_no || post.profiles?.id}`}
                    className="flex items-center gap-2 group"
                  >
                    <div className="w-9 h-9 rounded-full gradient-primary flex items-center justify-center text-white text-xs font-semibold ring-2 ring-white/20 group-hover:ring-blue-400 transition-all flex-shrink-0">
                      {authorAvatar ? (
                        <img src={authorAvatar} alt="" className="w-full h-full rounded-full object-cover" />
                      ) : (
                        getInitials(authorName)
                      )}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-white group-hover:text-blue-400 transition-colors flex items-center gap-1 leading-tight drop-shadow-sm">
                        {authorName}
                        {post.profiles?.is_verified && <VerifiedBadge type={post.profiles?.verification_type} />}
                      </span>
                      <span className="text-[11px] text-white/70">
                        @{authorUsername} · {formatRelativeTime(post.created_at || new Date().toISOString())}
                      </span>
                    </div>
                  </Link>
                </div>

                {/* Caption with Expand/Collapse */}
                <div className="mb-2.5">
                  <p className={cn(
                    "text-xs sm:text-sm text-white/95 leading-relaxed drop-shadow-sm whitespace-pre-wrap transition-all",
                    !isCaptionExpanded && "line-clamp-2"
                  )}>
                    {post.content}
                  </p>
                  {hasMultipleLines && (
                    <button
                      onClick={() => setIsCaptionExpanded(prev => !prev)}
                      className="text-[11px] font-bold text-white/80 hover:text-white mt-0.5 focus:outline-none underline-offset-2 hover:underline"
                    >
                      {isCaptionExpanded ? 'Show less' : '...more'}
                    </button>
                  )}
                </div>
              </div>

              {/* Timeline Progress Scrubber with Speaker in bottom right */}
              <div className="pt-2">
                <div
                  ref={scrubberRef}
                  onClick={handleScrubberClick}
                  className="group/bar relative w-full h-1.5 bg-white/20 hover:h-2.5 rounded-full cursor-pointer transition-all duration-150"
                >
                  <div
                    className="absolute left-0 top-0 bottom-0 bg-blue-500 rounded-full transition-all"
                    style={{ width: `${progressPercent}%` }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full shadow-md scale-0 group-hover/bar:scale-100 transition-transform"
                    style={{ left: `calc(${progressPercent}% - 6px)` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-white/70 font-medium tabular-nums mt-1.5">
                  <span>{formatDuration(currentTime)}</span>
                  <div className="flex items-center gap-2.5">
                    <span>{formatDuration(duration)}</span>
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="p-1 -mr-1 text-white hover:text-white/80 transition-transform active:scale-75 focus:outline-none"
                      title={isMuted ? 'Unmute' : 'Mute'}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                    >
                      {isMuted ? (
                        <VolumeX className="w-4 h-4 text-white/80 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Slide-out Comments Drawer */}
          <AnimatePresence>
            {showComments && isDesktop && (
              <motion.div
                initial={{ opacity: 0, x: 40, width: 0 }}
                animate={{ opacity: 1, x: 0, width: 380 }}
                exit={{ opacity: 0, x: 40, width: 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="flex flex-col h-full max-h-[92vh] bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-2xl ml-4 overflow-hidden"
              >
                <div className="p-4 border-b border-[hsl(var(--border)/0.6)] flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-[hsl(var(--foreground))]">Comments</h3>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] font-semibold">
                      {commentCount}
                    </span>
                  </div>
                  <button
                    onClick={() => setShowComments(false)}
                    className="p-1 rounded-lg hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 scrollbar-thin">
                  <CommentSection
                    postId={post.id}
                    currentUserId={currentUserId}
                    userRole={userRole}
                    onCommentCountChange={onCommentCountChange}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Mobile Slide-up Bottom Sheet for Comments */}
      <AnimatePresence>
        {showComments && !isDesktop && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 280 }}
            className="fixed inset-x-0 bottom-0 z-40 max-h-[75vh] bg-[hsl(var(--card))] rounded-t-3xl border-t border-[hsl(var(--border))] shadow-2xl flex flex-col"
          >
            {/* Sheet Handle */}
            <div className="pt-3 pb-2 flex flex-col items-center border-b border-[hsl(var(--border)/0.5)]">
              <div className="w-12 h-1.5 rounded-full bg-[hsl(var(--muted-foreground)/0.3)] mb-2" />
              <div className="w-full px-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-[hsl(var(--foreground))]">Comments</h3>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] font-semibold">
                    {commentCount}
                  </span>
                </div>
                <button
                  onClick={() => setShowComments(false)}
                  className="p-1 rounded-full hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 scrollbar-thin">
              <CommentSection
                postId={post.id}
                currentUserId={currentUserId}
                userRole={userRole}
                onCommentCountChange={onCommentCountChange}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body
  )
}
