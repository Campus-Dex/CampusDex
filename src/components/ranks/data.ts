/**
 * CampusDex — Rank Progression data (all 50 levels).
 * The mock JSON `RANK_LEVELS` is derived from the 10 stages so the source of
 * truth stays DRY; XP thresholds come from the shared LEVEL_THRESHOLDS.
 */

import { LEVEL_THRESHOLDS } from '@/lib/constants'
import type { RankLevel, RankTier, Stage, StageKey, StagePalette } from './types'

export const TIER_NUMERALS = ['I', 'II', 'III', 'IV', 'V'] as const

export const STAGES: Stage[] = [
  { key: 'explorer',    name: 'Explorer',    levelStart: 1,  levelEnd: 5,  description: 'Navigation · Discovery · Adventure' },
  { key: 'contributor', name: 'Contributor', levelStart: 6,  levelEnd: 10, description: 'Helping · Community · Connection' },
  { key: 'achiever',    name: 'Achiever',    levelStart: 11, levelEnd: 15, description: 'Milestones · Success' },
  { key: 'leader',      name: 'Leader',      levelStart: 16, levelEnd: 20, description: 'Leadership · Responsibility' },
  { key: 'champion',    name: 'Champion',    levelStart: 21, levelEnd: 25, description: 'Victory · Competition' },
  { key: 'ambassador',  name: 'Ambassador',  levelStart: 26, levelEnd: 30, description: 'Networking · Influence' },
  { key: 'visionary',   name: 'Visionary',   levelStart: 31, levelEnd: 35, description: 'Innovation · Ideas' },
  { key: 'elite',       name: 'Elite',       levelStart: 36, levelEnd: 40, description: 'Crystal · Prestige' },
  { key: 'legend',      name: 'Legend',      levelStart: 41, levelEnd: 45, description: 'Legacy · Honor' },
  { key: 'sovereign',   name: 'Sovereign',   levelStart: 46, levelEnd: 50, description: 'Royalty · Ultimate Status' },
]

/** Distinct, dark-navy-friendly palette per stage. */
export const STAGE_PALETTES: Record<StageKey, StagePalette> = {
  explorer:    { from: '#3B82F6', to: '#1D4ED8', edge: '#93C5FD', glow: '#2F80FF', text: '#2563EB' },
  contributor: { from: '#4F6BFF', to: '#2536C7', edge: '#A5B4FC', glow: '#4F6BFF', text: '#4F46E5' },
  achiever:    { from: '#22D3EE', to: '#0E7490', edge: '#A5F3FC', glow: '#22D3EE', text: '#0891B2' },
  leader:      { from: '#A78BFA', to: '#6D28D9', edge: '#DDD6FE', glow: '#8B5CF6', text: '#7C3AED' },
  champion:    { from: '#FB923C', to: '#C2410C', edge: '#FED7AA', glow: '#F97316', text: '#EA580C' },
  ambassador:  { from: '#38BDF8', to: '#0369A1', edge: '#BAE6FD', glow: '#38BDF8', text: '#0284C7' },
  visionary:   { from: '#FBBF24', to: '#B45309', edge: '#FDE68A', glow: '#F59E0B', text: '#D97706' },
  elite:       { from: '#93C5FD', to: '#1E40AF', edge: '#E0F2FE', glow: '#60A5FA', text: '#2563EB' },
  legend:      { from: '#E879F9', to: '#9333EA', edge: '#F5D0FE', glow: '#D946EF', text: '#D946EF' },
  sovereign:   { from: '#FCD34D', to: '#92400E', edge: '#FEF08A', glow: '#EAB308', text: '#D97706' },
}

/** All 50 ranks (mock JSON), generated from the stages. */
export const RANK_LEVELS: RankLevel[] = STAGES.flatMap((s) =>
  Array.from({ length: 5 }, (_, i) => {
    const level = s.levelStart + i
    return {
      level,
      stage: s.key,
      tier: (i + 1) as RankTier,
      title: `${s.name} ${TIER_NUMERALS[i]}`,
      minXp: LEVEL_THRESHOLDS[level - 1] ?? 0,
    }
  }),
)

export function stageForLevel(level: number): Stage {
  const idx = Math.min(9, Math.max(0, Math.floor((level - 1) / 5)))
  return STAGES[idx]
}
