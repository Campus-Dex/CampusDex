'use client'

import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { LEVEL_THRESHOLDS } from '@/lib/constants'
import { RankBadge } from './rank-badge'
import { StageGlyph } from './stage-icons'
import { STAGE_PALETTES, TIER_NUMERALS } from './data'
import type { RankTier, Stage } from './types'

export interface StageCardProps {
  stage: Stage
  index: number
  currentLevel?: number
  selected: { stage: string; tier: RankTier } | null
  onSelect: (stage: string, tier: RankTier) => void
}

export function StageCard({ stage, index, currentLevel, selected, onSelect }: StageCardProps) {
  const p = STAGE_PALETTES[stage.key]

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: Math.min(index * 0.05, 0.3) }}
      aria-label={`${stage.name}, levels ${stage.levelStart} to ${stage.levelEnd}`}
      className="relative overflow-hidden rounded-[24px] border border-[hsl(var(--border))] bg-card/60 backdrop-blur-xl transition-colors hover:border-[hsl(var(--border))]/80 hover:bg-card/80"
    >
      {/* Stage tint */}
      <div className="pointer-events-none absolute -left-10 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full opacity-[0.06] blur-3xl" style={{ background: p.glow }} />

      <div className="relative flex flex-col gap-5 p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-6">
        {/* Left — stage identity */}
        <div className="flex items-center gap-4 lg:w-56 lg:shrink-0 lg:border-r lg:border-[hsl(var(--border))]/80 lg:pr-6">
          <div
            className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border sm:h-16 sm:w-16"
            style={{
              borderColor: `${p.edge}44`,
              background: `linear-gradient(145deg, ${p.from}12, ${p.to}06)`,
              boxShadow: `0 0 20px -6px ${p.glow}30`,
              color: p.text,
            }}
          >
            <StageGlyph stage={stage.key} size={30} className="drop-shadow" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg font-black tracking-wider uppercase" style={{ color: p.text }}>
              {stage.name}
            </h3>
            <p className="text-[10px] font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider mt-0.5">Levels {stage.levelStart} – {stage.levelEnd}</p>
            <p className="mt-1 hidden text-[11px] text-[hsl(var(--muted-foreground))]/80 sm:block">{stage.description}</p>
          </div>
        </div>

        {/* Middle — five evolving badges */}
        <div
          className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 lg:grid lg:flex-1 lg:grid-cols-5 lg:gap-0 lg:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="list"
        >
          {TIER_NUMERALS.map((numeral, i) => {
            const tier = (i + 1) as RankTier
            const level = stage.levelStart + i
            const xp = LEVEL_THRESHOLDS[level - 1] ?? 0
            const isCurrent = currentLevel === level
            const isLocked = currentLevel !== undefined && currentLevel < level
            const isSelected = selected?.stage === stage.key && selected?.tier === tier

            return (
              <button
                key={numeral}
                type="button"
                role="listitem"
                onClick={() => onSelect(stage.key, tier)}
                aria-label={`${stage.name} ${numeral}, level ${level}, ${xp.toLocaleString()} XP${isCurrent ? ', your current rank' : isLocked ? ', locked' : ''}`}
                aria-pressed={isSelected}
                className={cn(
                  'group/badge relative flex w-[104px] shrink-0 snap-start flex-col items-center gap-2 rounded-2xl px-2 py-3 text-center outline-none transition-all sm:w-[116px] lg:w-auto',
                  'focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
                  isCurrent ? 'bg-[hsl(var(--muted))]' : 'hover:bg-[hsl(var(--muted))]/40',
                  'lg:border-r lg:border-dashed lg:border-[hsl(var(--border))]/60 lg:rounded-none lg:px-4 last:border-r-0'
                )}
                style={{ '--tw-ring-color': p.glow } as React.CSSProperties}
              >
                {isCurrent && (
                  <span
                    className="absolute right-2 top-2 rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-white bg-blue-600 shadow-sm"
                  >
                    You
                  </span>
                )}
                <RankBadge stage={stage.key} tier={tier} size={96} locked={isLocked} current={isCurrent} selected={isSelected} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[hsl(var(--foreground))] mt-1.5">{stage.name} {numeral}</p>
                  <p className="mt-0.5 text-[10px] font-semibold tabular-nums text-[hsl(var(--muted-foreground))]">{xp.toLocaleString()} XP</p>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </motion.section>
  )
}
