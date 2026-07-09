'use client'

import { useId } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import type { RankTier, StageKey } from './types'
import { STAGE_PALETTES } from './data'
import { StageGlyph } from './stage-icons'

/* ---------------- geometry helpers ---------------- */
type Pt = [number, number]
const f = (n: number) => Math.round(n * 100) / 100
function unit(from: Pt, to: Pt): Pt {
  const dx = from[0] - to[0], dy = from[1] - to[1]
  const l = Math.hypot(dx, dy) || 1
  return [dx / l, dy / l]
}
/** Rounded flat-top hexagon path. */
function roundedHexPath(cx: number, cy: number, r: number, cr: number) {
  const h = (r * Math.sqrt(3)) / 2
  const pts: Pt[] = [
    [cx - r / 2, cy - h], [cx + r / 2, cy - h], [cx + r, cy],
    [cx + r / 2, cy + h], [cx - r / 2, cy + h], [cx - r, cy],
  ]
  const n = pts.length
  let d = ''
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n]
    const v1 = unit(p0, p1), v2 = unit(p2, p1)
    const a: Pt = [p1[0] + v1[0] * cr, p1[1] + v1[1] * cr]
    const b: Pt = [p1[0] + v2[0] * cr, p1[1] + v2[1] * cr]
    d += (i === 0 ? `M ${f(a[0])} ${f(a[1])} ` : `L ${f(a[0])} ${f(a[1])} `)
    d += `Q ${f(p1[0])} ${f(p1[1])} ${f(b[0])} ${f(b[1])} `
  }
  return d + 'Z'
}
function starPath(cx: number, cy: number, r: number) {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r
    const a = ((-90 + i * 36) * Math.PI) / 180
    d += (i ? 'L' : 'M') + f(cx + Math.cos(a) * rr) + ' ' + f(cy + Math.sin(a) * rr) + ' '
  }
  return d + 'Z'
}

const HEX = roundedHexPath(60, 62, 32, 6)
const HEX_INNER = roundedHexPath(60, 62, 26, 5)
const WING = 'M78 58 C 92 50 104 52 114 47 C 108 55 110 58 102 60 C 106 63 103 67 96 65 C 98 69 93 71 88 68 C 85 64 80 61 78 60 Z'
const CROWN = 'M42 37 L45 22 L52 31 L60 17 L68 31 L75 22 L78 37 Z'
type Pt3 = [number, number, number]
const RIGHT_LEAVES: Pt3[] = [[86, 84, -55], [90.5, 76, -42], [93, 68, -28], [93, 59, -12], [90.5, 50, 6], [85, 43, 24]]

export interface RankBadgeProps {
  stage: StageKey
  tier: RankTier
  size?: number
  locked?: boolean
  /** The viewer's current rank — shows a persistent highlight. */
  current?: boolean
  /** Actively selected — emits pulse + sparkles. */
  selected?: boolean
  className?: string
}

export function RankBadge({ stage, tier, size = 84, locked = false, current = false, selected = false, className }: RankBadgeProps) {
  const rawId = useId()
  const id = rawId.replace(/[:]/g, '')
  const p = STAGE_PALETTES[stage]

  const showStar = tier === 2 || tier === 4 || tier === 5
  const showWings = tier === 3
  const showLaurel = tier >= 4
  const showCrown = tier >= 5
  const glowStrength = 0.3 + tier * 0.09 // brighter for higher tiers

  const glyphSize = Math.round(size * 0.24)

  return (
    <div
      className={cn('group relative', locked && 'opacity-[0.85]', className)}
      style={{ width: size, height: size }}
    >

      <div className="relative h-full w-full transition-transform duration-[250ms] ease-out group-hover:-translate-y-[6%] group-hover:scale-[1.05]">
        <svg viewBox="0 0 120 120" className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id={`face-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={p.from} />
              <stop offset="100%" stopColor={p.to} />
            </linearGradient>
            <linearGradient id={`edge-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={p.edge} />
              <stop offset="55%" stopColor={p.from} />
              <stop offset="100%" stopColor={p.to} />
            </linearGradient>
            <linearGradient id={`orn-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={p.edge} />
              <stop offset="100%" stopColor={p.glow} />
            </linearGradient>
            <radialGradient id={`gloss-${id}`} cx="0.5" cy="0.12" r="0.85">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
              <stop offset="55%" stopColor="#ffffff" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Wings (III) */}
          {showWings && stage !== 'explorer' && !(stage === 'contributor' && tier === 3) && (
            <g fill={`url(#orn-${id})`} opacity="0.92">
              <path d={WING} />
              <path d={WING} transform="translate(120,0) scale(-1,1)" />
            </g>
          )}

          {/* Laurel (IV, V) */}
          {showLaurel && stage !== 'explorer' && !(stage === 'contributor' && (tier === 4 || tier === 5)) && (
            <g>
              {[1, -1].map((side) => (
                <g key={side} transform={side === -1 ? 'translate(120,0) scale(-1,1)' : undefined}>
                  <path d="M83 88 Q 98 66 83 42" fill="none" stroke={`url(#orn-${id})`} strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
                  {RIGHT_LEAVES.map(([lx, ly, rot], i) => (
                    <ellipse key={i} cx={lx} cy={ly} rx="6" ry="2.7" transform={`rotate(${rot} ${lx} ${ly})`} fill={`url(#orn-${id})`} />
                  ))}
                </g>
              ))}
            </g>
          )}

          {stage === 'explorer' ? (
            <image
              href={
                tier === 2 
                  ? "/explorer_2.png" 
                  : tier === 3 
                    ? "/explorer_3.png" 
                    : tier === 4
                      ? "/explorer_4.png"
                      : tier === 5
                        ? "/explorer_5.png"
                        : "/explorer_1.png"
              }
              x={tier === 3 ? "6" : tier === 4 ? "13" : tier === 5 ? "8" : "22"}
              y={tier === 3 ? "8" : tier === 4 ? "15" : tier === 5 ? "10" : "24"}
              width={tier === 3 ? "108" : tier === 4 ? "94" : tier === 5 ? "104" : "76"}
              height={tier === 3 ? "108" : tier === 4 ? "94" : tier === 5 ? "104" : "76"}
            />
          ) : stage === 'contributor' ? (
            <image
              href={
                tier === 5
                  ? "/contributor_5.png"
                  : tier === 4
                    ? "/contributor_4.png"
                    : tier === 3
                      ? "/contributor_3.png"
                      : tier === 2
                        ? "/contributor_2.png"
                        : "/contributor_1.png"
              }
              x={tier === 3 ? "6" : tier === 4 ? "13" : tier === 5 ? "8" : "22"}
              y={tier === 3 ? "8" : tier === 4 ? "15" : tier === 5 ? "10" : "24"}
              width={tier === 3 ? "108" : tier === 4 ? "94" : tier === 5 ? "104" : "76"}
              height={tier === 3 ? "108" : tier === 4 ? "94" : tier === 5 ? "104" : "76"}
            />
          ) : (
            <>
              {/* Hex face */}
              <path d={HEX} fill={`url(#face-${id})`} stroke={`url(#edge-${id})`} strokeWidth="1.8" strokeLinejoin="round" />
              
              {/* Central circular ring matching the reference mockup */}
              <circle cx="60" cy="62" r="21" fill="rgba(0, 0, 0, 0.35)" />
              <circle cx="60" cy="62" r="21" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeOpacity="0.85" />
              <circle cx="60" cy="62" r="19" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />

              {/* Inner metallic rim + top gloss (3D lighting) */}
              <path d={HEX_INNER} fill="none" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1" />
              <path d={HEX} fill={`url(#gloss-${id})`} />
            </>
          )}

          {/* Crown (V) */}
          {showCrown && stage !== 'explorer' && !(stage === 'contributor' && tier === 5) && (
            <g fill={`url(#orn-${id})`} stroke={p.edge} strokeWidth="0.6" strokeLinejoin="round">
              <path d={CROWN} />
              <circle cx="45" cy="21" r="2.3" />
              <circle cx="60" cy="16" r="2.6" />
              <circle cx="75" cy="21" r="2.3" />
            </g>
          )}

          {/* Star pip (II+) */}
          {showStar && stage !== 'explorer' && !(stage === 'contributor' && (tier === 2 || tier === 4 || tier === 5)) && (
            <g>
              <path d={starPath(60, 93, 5.5)} fill={`url(#orn-${id})`} stroke={p.edge} strokeWidth="0.5" strokeLinejoin="round" />
            </g>
          )}

          {/* Sparkles (selected) */}
          {selected &&
            [[30, 34], [92, 40], [40, 96], [88, 92]].map(([sx, sy], i) => (
              <motion.circle
                key={i}
                cx={sx}
                cy={sy}
                r="2"
                fill="#fff"
                initial={{ opacity: 0, scale: 0 }}
                animate={{ opacity: [0, 1, 0], scale: [0, 1.4, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.35, ease: 'easeInOut' }}
              />
            ))}
        </svg>

        {/* Themed glyph (crisp Lucide / custom SVG) */}
        {stage !== 'explorer' && stage !== 'contributor' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ transform: `translateY(${size * 0.0167}px)` }}>
            <StageGlyph stage={stage} size={glyphSize} className="text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]" />
          </div>
        )}
      </div>
    </div>
  )
}
