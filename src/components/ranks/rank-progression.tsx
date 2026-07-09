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
    document.body.style.backgroundColor = '#081326'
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
        className="mb-8 text-center"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7DB0FF]">
          <Sparkles className="h-3.5 w-3.5" /> Progression
        </span>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-5xl">
          Ranks <span className="text-[#2F80FF]">&amp;</span> Levels
        </h1>
        <p className="mt-2 text-sm font-medium uppercase tracking-[0.25em] text-white/40">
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

      <p className="mt-8 text-center text-xs text-white/30">
        Every rank evolves — a base badge earns a star, then wings, a laurel, and finally a crown.
      </p>
    </div>
  )
}
