'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { motion, useInView } from 'framer-motion'
import { Star, Trophy, ArrowUpRight } from 'lucide-react'
import { getStageTitle } from '@/lib/constants'

/** Ease-out count-up that runs once the element scrolls into view. */
function useCountUp(target: number, active: boolean, duration = 1000) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!active) return
    let raf = 0
    const start = performance.now()
    const from = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(Math.round(from + (target - from) * eased))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, active, duration])
  return value
}

export interface RankCardProps {
  isOwnProfile: boolean
  actualRank: number | null
  totalUsers: number | null
  level: number
  xpPoints: number
  nextLevelXP: number
  xpProgress: number // 0..100
}

// Ring geometry.
const R = 46
const CIRC = 2 * Math.PI * R

export function RankCard({
  isOwnProfile,
  actualRank,
  totalUsers,
  level,
  xpPoints,
  nextLevelXP,
  xpProgress,
}: RankCardProps) {
  const ref = useRef<HTMLAnchorElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.4 })

  const rankCount = useCountUp(actualRank ?? 0, inView)
  const xpCount = useCountUp(xpPoints, inView)
  const progress = Math.min(100, Math.max(0, xpProgress))
  const topPercent =
    isOwnProfile && actualRank && totalUsers ? Math.max(1, Math.round((actualRank / totalUsers) * 100)) : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="w-full lg:w-80 shrink-0 h-fit"
    >
      <Link
        ref={ref}
        href="/ranks"
        className="group relative block overflow-hidden rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 sm:p-5 transition-colors hover:border-[hsl(var(--ring)/0.5)]"
      >
        {/* Tier-tinted ambient glow */}
        <div
          className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full opacity-25 blur-3xl transition-opacity duration-500 group-hover:opacity-45 bg-blue-500/20"
        />
        {/* Shimmer sweep */}
        <motion.div
          aria-hidden
          initial={{ x: '-150%' }}
          animate={{ x: '150%' }}
          transition={{ duration: 2.4, ease: 'easeInOut', repeat: Infinity, repeatDelay: 3.5 }}
          className="pointer-events-none absolute inset-y-0 -inset-x-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/10 to-transparent"
        />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-bold text-[hsl(var(--muted-foreground))] transition-colors group-hover:text-[hsl(var(--foreground))]">
            {isOwnProfile ? 'Your Rank' : 'Global Rank'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <ArrowUpRight className="h-4 w-4 text-[hsl(var(--muted-foreground))] opacity-0 -translate-x-1 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
          </div>
        </div>

        {/* Body — horizontal on mobile, centered column on desktop */}
        <div className="relative z-10 flex flex-row items-center gap-4 py-4 lg:flex-col lg:gap-4 lg:py-5">
          {/* Progress ring + floating badge */}
          <div className="relative shrink-0 h-[92px] w-[92px] lg:h-[112px] lg:w-[112px]">
            <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
              <defs>
                <linearGradient id="rankRing" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" />
                  <stop offset="100%" stopColor="#8b5cf6" />
                </linearGradient>
              </defs>
              <circle cx="55" cy="55" r={R} fill="none" strokeWidth="7" className="stroke-[hsl(var(--muted))]" />
              {isOwnProfile && (
                <motion.circle
                  cx="55"
                  cy="55"
                  r={R}
                  fill="none"
                  stroke="url(#rankRing)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={CIRC}
                  initial={{ strokeDashoffset: CIRC }}
                  animate={inView ? { strokeDashoffset: CIRC * (1 - progress / 100) } : {}}
                  transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                />
              )}
            </svg>

            {/* Center badge */}
            <div className="absolute inset-0 flex items-center justify-center">
              <motion.div
                animate={{ y: [0, -3, 0] }}
                transition={{ duration: 3, ease: 'easeInOut', repeat: Infinity }}
                className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] shadow-lg lg:h-[68px] lg:w-[68px]"
              >
                <div className="absolute inset-0 rounded-2xl opacity-30 blur-md bg-blue-500" />
                <Star className="relative h-6 w-6 lg:h-8 lg:w-8 drop-shadow text-blue-500" fill="currentColor" />
              </motion.div>
            </div>

            {/* Level bubble */}
            {isOwnProfile && (
              <motion.div
                initial={{ scale: 0 }}
                animate={inView ? { scale: 1 } : {}}
                transition={{ type: 'spring', stiffness: 400, damping: 18, delay: 0.5 }}
                className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-[hsl(var(--card))] text-[11px] font-black text-white shadow-sm lg:h-8 lg:w-8 lg:text-xs bg-blue-500"
              >
                {level}
              </motion.div>
            )}
          </div>

          {/* Rank + stage */}
          <div className="min-w-0 text-left lg:text-center">
            <div className="flex items-baseline gap-0.5 lg:justify-center">
              <span className="text-2xl font-black text-[hsl(var(--muted-foreground))] leading-none">#</span>
              <span className="text-4xl lg:text-5xl font-black leading-none tracking-tight text-[hsl(var(--foreground))] tabular-nums">
                {actualRank ? rankCount : '—'}
              </span>
            </div>
            {isOwnProfile && (
              <p className="mt-1.5 truncate text-sm font-bold text-blue-500">
                {getStageTitle(level)}
              </p>
            )}
            {topPercent !== null && (
              <p className="mt-0.5 text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                Top {topPercent}% of {totalUsers?.toLocaleString()}
              </p>
            )}
          </div>
        </div>

        {/* Footer: XP toward next stage */}
        {isOwnProfile && (
          <div className="relative z-10 mt-auto border-t border-[hsl(var(--border)/0.5)] pt-3.5">
            <div className="mb-2 flex items-end justify-between gap-2">
              <p className="truncate text-[11px] sm:text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                Next: <span className="text-[hsl(var(--foreground))]">{getStageTitle(level + 1)}</span>
              </p>
              <p className="shrink-0 whitespace-nowrap text-[10px] font-bold tabular-nums text-blue-500">
                {xpCount.toLocaleString()} / {nextLevelXP.toLocaleString()} XP
              </p>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--muted))]">
              <motion.div
                className="h-full rounded-full"
                style={{ background: `linear-gradient(90deg, #3b82f6, #8b5cf6)` }}
                initial={{ width: 0 }}
                animate={inView ? { width: `${progress}%` } : {}}
                transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
              />
            </div>
          </div>
        )}
      </Link>
    </motion.div>
  )
}
