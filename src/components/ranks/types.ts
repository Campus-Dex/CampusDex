/**
 * CampusDex — Rank Progression types
 * ---------------------------------------------------------------------------
 * 10 stages × 5 tiers = 50 levels. A "tier" is the I–V position WITHIN a stage;
 * it drives how a badge visually evolves (base → star → wings → laurel → crown).
 */

export type StageKey =
  | 'explorer'
  | 'contributor'
  | 'achiever'
  | 'leader'
  | 'champion'
  | 'ambassador'
  | 'visionary'
  | 'elite'
  | 'legend'
  | 'sovereign'

/** Position within a stage: 1 = I … 5 = V. */
export type RankTier = 1 | 2 | 3 | 4 | 5

export interface StagePalette {
  /** Badge gradient (top → bottom). */
  from: string
  to: string
  /** Metallic rim / highlight color. */
  edge: string
  /** Outer glow color. */
  glow: string
  /** Accent text color (readable on dark navy). */
  text: string
}

export interface Stage {
  key: StageKey
  name: string
  levelStart: number
  levelEnd: number
  /** Short thematic tagline. */
  description: string
}

export interface RankLevel {
  level: number // 1..50
  stage: StageKey
  tier: RankTier // 1..5
  title: string // e.g. "Explorer III"
  minXp: number
}
