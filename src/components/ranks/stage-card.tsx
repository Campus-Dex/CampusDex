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
      className="relative overflow-hidden rounded-[20px] glass transition-colors hover:border-[hsl(var(--border))]"
      style={{ boxShadow: `inset 0 1px 0 0 hsl(var(--border)/0.2)` }}
    >
      {/* Stage tint */}
      <div className="pointer-events-none absolute -left-10 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full opacity-[0.12] blur-3xl" style={{ background: p.glow }} />

      <div className="relative flex flex-col gap-5 p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-6">
        {/* Left — stage identity */}
        <div className="flex items-center gap-4 lg:w-60 lg:shrink-0">
          <div
            className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border sm:h-16 sm:w-16"
            style={{
              borderColor: `${p.edge}55`,
              background: `linear-gradient(145deg, ${p.from}2e, ${p.to}14)`,
              boxShadow: `0 0 24px -6px ${p.glow}80, inset 0 1px 0 0 ${p.edge}40`,
              color: p.text,
            }}
          >
            <StageGlyph stage={stage.key} size={30} className="drop-shadow" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xl font-bold tracking-tight sm:text-2xl" style={{ color: p.text }}>
              {stage.name}
            </h3>
            <p className="text-sm font-medium text-[hsl(var(--muted-foreground))]">Levels {stage.levelStart} – {stage.levelEnd}</p>
            <p className="mt-0.5 hidden text-xs text-[hsl(var(--muted-foreground))]/80 sm:block">{stage.description}</p>
          </div>
        </div>

        {/* Divider */}
        <div className="hidden h-16 w-px shrink-0 bg-[hsl(var(--border))/0.5] lg:block" />

        {/* Middle — five evolving badges (scrollable on small screens) */}
        <div
          className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 lg:grid lg:flex-1 lg:grid-cols-5 lg:gap-4 lg:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                  'group/badge relative flex w-[104px] shrink-0 snap-start flex-col items-center gap-2 rounded-2xl px-2 py-3 text-center outline-none transition-colors sm:w-[116px] lg:w-auto',
                  'focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
                  isCurrent ? 'bg-[hsl(var(--muted))]' : 'hover:bg-[hsl(var(--muted))/0.5]',
                )}
                style={{ '--tw-ring-color': p.glow } as React.CSSProperties}
              >
                {isCurrent && (
                  <span
                    className="absolute right-2 top-2 rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-[hsl(var(--background))]"
                    style={{ background: p.edge }}
                  >
                    You
                  </span>
                )}
                <RankBadge stage={stage.key} tier={tier} size={96} locked={isLocked} current={isCurrent} selected={isSelected} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[hsl(var(--foreground))]">{stage.name} {numeral}</p>
                  <p className="mt-0.5 text-[10px] font-medium tabular-nums text-[hsl(var(--muted-foreground))]">{xp.toLocaleString()} XP</p>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </motion.section>
  )
}
