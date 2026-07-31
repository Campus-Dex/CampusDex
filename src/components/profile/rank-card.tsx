'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { motion, useInView } from 'framer-motion'
import { Trophy, ArrowUpRight } from 'lucide-react'
import { getStageTitle, LEVEL_THRESHOLDS } from '@/lib/constants'
import { RankBadge } from '@/components/ranks/rank-badge'
import { stageForLevel } from '@/components/ranks/data'
import type { RankTier } from '@/components/ranks/types'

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

  const currentStage = stageForLevel(level)
  const tier = (((level - 1) % 5) + 1) as RankTier

  const rankCount = useCountUp(actualRank ?? 0, inView)
  
  // Calculate relative XP for the current level to display consistent progress text
  const currentThreshold = LEVEL_THRESHOLDS[level - 1] || 0
  const nextThreshold = LEVEL_THRESHOLDS[level] || LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1]
  const relativeXP = Math.max(0, xpPoints - currentThreshold)
  const relativeNextLevelXP = Math.max(1, nextThreshold - currentThreshold)
  const relativeXPCount = useCountUp(relativeXP, inView)

  const progress = Math.min(100, Math.max(0, xpProgress))
  // Standing is public — it's derived from the same leaderboard everyone can
  // already browse, so a visitor sees it too. Only the XP-to-next-stage
  // breakdown below stays owner-only.
  const topPercent =
    actualRank && totalUsers ? Math.max(1, Math.round((actualRank / totalUsers) * 100)) : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="w-full h-fit"
    >
      <Link
        ref={ref}
        href="/ranks"
        className="group relative flex flex-col overflow-hidden rounded-[18px] sm:rounded-[22px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3 sm:p-5.5 transition-colors hover:border-[hsl(var(--ring)/0.5)] shadow-sm"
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
        <div className="relative z-10 flex items-center justify-between gap-2 mb-1 sm:mb-2">
          <p className="text-[11px] sm:text-xs font-bold text-[hsl(var(--muted-foreground))] transition-colors group-hover:text-[hsl(var(--foreground))]">
            {isOwnProfile ? 'Your Rank' : 'Global Rank'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[hsl(var(--muted-foreground))] opacity-0 -translate-x-1 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100" />
          </div>
        </div>

        {/* Body — horizontal side-by-side on all viewports */}
        <div className="relative z-10 flex flex-row items-center justify-between gap-3 sm:gap-6 py-1">
          {/* Left: Badge + Rank + Stage */}
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            {/* Rank Badge Container */}
            <div className="relative shrink-0 h-[80px] w-[80px] sm:h-[100px] sm:w-[100px] flex items-center justify-center overflow-visible">
              <motion.div
                animate={{ y: [0, -3, 0] }}
                transition={{ duration: 3, ease: 'easeInOut', repeat: Infinity }}
                className="relative flex items-center justify-center scale-125 sm:scale-135 origin-center"
              >
                <RankBadge stage={currentStage.key} tier={tier} size={95} />
              </motion.div>
            </div>

            {/* Rank + stage */}
            <div className="min-w-0 text-left">
              <div className="flex items-baseline gap-0.5">
                <span className="text-lg sm:text-2xl font-black text-[hsl(var(--muted-foreground))] leading-none">#</span>
                <span className="text-2xl sm:text-4xl font-black leading-none tracking-tight text-[hsl(var(--foreground))] tabular-nums">
                  {actualRank ? rankCount : '—'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs sm:text-sm font-bold text-blue-500">
                {getStageTitle(level)}
              </p>
              {topPercent !== null && (
                <p className="mt-0.5 text-[10px] sm:text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                  Top {topPercent}% of {totalUsers?.toLocaleString()}
                </p>
              )}
            </div>
          </div>

          {/* Right: XP Progress toward next stage */}
          {isOwnProfile && (
            <div className="min-w-0 flex-1 max-w-[165px] sm:max-w-none pl-3.5 sm:pl-6 sm:pr-1 border-l border-[hsl(var(--border)/0.5)]">
              <div className="mb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3">
                <p className="truncate text-[10px] sm:text-xs font-bold text-[hsl(var(--muted-foreground))]">
                  Next Stage: <span className="text-[hsl(var(--foreground))] font-extrabold sm:text-sm">{getStageTitle(level + 1)}</span>
                </p>
                <p className="shrink-0 whitespace-nowrap text-[10px] sm:text-xs font-black tabular-nums text-blue-500">
                  {relativeXPCount.toLocaleString()} / {relativeNextLevelXP.toLocaleString()} XP
                </p>
              </div>
              <div className="h-1.5 sm:h-2.5 w-full overflow-hidden rounded-full bg-[hsl(var(--muted))]">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: `linear-gradient(90deg, #2563eb, #3b82f6, #60a5fa)` }}
                  initial={{ width: 0 }}
                  animate={inView ? { width: `${progress}%` } : {}}
                  transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                />
              </div>
            </div>
          )}
        </div>
      </Link>
    </motion.div>
  )
}
