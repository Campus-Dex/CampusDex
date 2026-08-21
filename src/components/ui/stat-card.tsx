import { cn } from '@/lib/utils'
import { LucideIcon } from 'lucide-react'
import Link from 'next/link'

interface StatCardProps {
  title: string
  value: string | number
  icon: LucideIcon
  colorClass: string
  delay?: number
  subtitle?: string
  href?: string
  onClick?: () => void
}

export function StatCard({ title, value, icon: Icon, colorClass, delay = 0, subtitle, href, onClick }: StatCardProps) {
  const className = cn(
    "glass rounded-2xl p-5 card-hover animate-fade-in flex flex-col",
    (href || onClick) && "cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))]"
  )
  const style = { animationDelay: `${delay}s`, opacity: 0 }

  const body = (
    <>
      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center mb-4", colorClass.replace('text-', 'bg-').replace('-400', '-500/20'))}>
        <Icon className={cn("w-5 h-5", colorClass)} />
      </div>
      <p className="text-3xl font-black tracking-tight">{value}</p>
      <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 font-medium uppercase tracking-wider">{title}</p>
      {subtitle && <p className="text-xs text-[hsl(var(--muted-foreground))]/70 mt-1.5">{subtitle}</p>}
    </>
  )

  if (href) return <Link href={href} className={className} style={style}>{body}</Link>
  if (onClick) return <button type="button" onClick={onClick} className={className} style={style}>{body}</button>
  return <div className={className} style={style}>{body}</div>
}
