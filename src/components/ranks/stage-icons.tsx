/**
 * Stage glyphs — a distinct icon per stage (no icon reused).
 * Nine use Lucide (crisp at 32→128px); Sovereign uses a bespoke filled
 * royal crown so it reads as clearly above the Leader crown.
 */
import { Compass, Users, ShieldCheck, Crown, Trophy, Megaphone, Lightbulb, Gem, Star } from 'lucide-react'
import type { StageKey } from './types'

const LUCIDE: Partial<Record<StageKey, React.ComponentType<{ size?: number; strokeWidth?: number; className?: string; color?: string }>>> = {
  explorer: Compass,
  contributor: Users,
  achiever: ShieldCheck,
  leader: Crown,
  champion: Trophy,
  ambassador: Megaphone,
  visionary: Lightbulb,
  elite: Gem,
  legend: Star,
}

function RoyalCrown({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
      <path
        d="M3 8.5l3.2 3L12 5l5.8 6.5 3.2-3-1.6 10.2a1 1 0 0 1-1 .8H5.6a1 1 0 0 1-1-.8L3 8.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="3" cy="8.5" r="1.4" fill="currentColor" />
      <circle cx="21" cy="8.5" r="1.4" fill="currentColor" />
      <circle cx="12" cy="4.6" r="1.5" fill="currentColor" />
      <path d="M7.5 20h9" stroke="#00000030" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

export function StageGlyph({
  stage,
  size = 22,
  strokeWidth = 2.2,
  className,
}: {
  stage: StageKey
  size?: number
  strokeWidth?: number
  className?: string
}) {
  if (stage === 'explorer') {
    return (
      <img
        src="/explorer_1.png"
        alt="Explorer"
        style={{ width: size, height: size, objectFit: 'contain' }}
        className={className}
      />
    )
  }
  if (stage === 'sovereign') return <RoyalCrown size={size} className={className} />
  const Icon = LUCIDE[stage] ?? Star
  return <Icon size={size} strokeWidth={strokeWidth} className={className} />
}
