'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

export function GvacBackButton({ href, label }: { href?: string; label?: string }) {
  return (
    <Link
      href={href || '/gvac'}
      aria-label={label || 'Go back'}
      className="inline-flex items-center justify-center w-9 h-9 rounded-xl glass border border-[hsl(var(--border)/0.5)] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--accent))] hover:text-[hsl(var(--accent-foreground))] transition-all shrink-0 shadow-sm"
    >
      <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
    </Link>
  )
}
