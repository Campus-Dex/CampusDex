'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'
import { StageCard } from './stage-card'
import { STAGES, stageForLevel } from './data'
import type { RankTier } from './types'

export interface RankProgressionProps {
  /** The viewer's current level (1–50), if known — highlights their rank. */
  currentLevel?: number
}

/**
 * The full CampusDex rank ladder — 10 stages, 50 levels — rendered as a
 * responsive vertical list of stage rows. Click/keyboard-select any badge to
 * see its pulse + sparkle treatment.
 */
export function RankProgression({ currentLevel }: RankProgressionProps) {
  const currentStage = currentLevel ? stageForLevel(currentLevel) : null
  const [selected, setSelected] = useState<{ stage: string; tier: RankTier } | null>(
    currentLevel && currentStage
      ? { stage: currentStage.key, tier: (((currentLevel - 1) % 5) + 1) as RankTier }
      : null,
  )

  useEffect(() => {
    const originalBg = document.body.style.backgroundColor
    document.body.style.backgroundColor = '#020813'
    return () => {
      document.body.style.backgroundColor = originalBg
    }
  }, [])

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">
      {/* Header */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="mb-12 text-center"
      >
        <div className="flex items-center justify-center gap-4 sm:gap-8">
          {/* Left flare */}
          <div className="hidden md:flex items-center gap-1.5 opacity-60">
            <div className="h-[1px] w-24 bg-gradient-to-r from-transparent to-blue-500" />
            <Sparkles className="h-4 w-4 text-blue-400" />
          </div>

          <h1 className="text-3xl font-black tracking-wider text-white sm:text-4xl lg:text-5xl uppercase">
            Ranks <span className="text-[#2F80FF]">&amp;</span> Levels
          </h1>

          {/* Right flare */}
          <div className="hidden md:flex items-center gap-1.5 opacity-60">
            <Sparkles className="h-4 w-4 text-blue-400" />
            <div className="h-[1px] w-24 bg-gradient-to-l from-transparent to-blue-500" />
          </div>
        </div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-[0.3em] text-slate-400">
          Grow · Contribute · Lead · Inspire
        </p>
      </motion.header>

      {/* Stage rows */}
      <div className="space-y-3 sm:space-y-4">
        {STAGES.map((stage, i) => (
          <StageCard
            key={stage.key}
            stage={stage}
            index={i}
            currentLevel={currentLevel}
            selected={selected}
            onSelect={(s, t) => setSelected((prev) => (prev?.stage === s && prev?.tier === t ? null : { stage: s, tier: t }))}
          />
        ))}
      </div>

      <p className="mt-8 text-center text-xs text-slate-500">
        Every rank evolves — a base badge earns a star, then wings, a laurel, and finally a crown.
      </p>
    </div>
  )
}
