'use client'

import Link from 'next/link'
import { getInitials } from '@/lib/utils'
import { ChevronRight } from 'lucide-react'
import type { ClubWithLeader } from '@/types/database'

interface ClubCardProps {
  club: ClubWithLeader
  index: number
  isLeaderOrAdmin?: boolean
}

export function ClubCard({ club, index }: ClubCardProps) {
  return (
    <Link
      href={`/clubs/${club.id}`}
      className="glass rounded-3xl p-4 sm:p-5 border border-[hsl(var(--border)/0.5)] shadow-sm hover:shadow-md hover:border-blue-500/30 transition-all duration-200 block group bg-[hsl(var(--card))] animate-fade-in"
      style={{ opacity: 0, animationDelay: `${index * 0.04}s` }}
    >
      <div className="flex items-center gap-4">
        {/* Left Avatar */}
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xl sm:text-2xl font-black shadow-md overflow-hidden shrink-0">
          {club.logo_url ? (
            <img src={club.logo_url} alt={club.name} className="w-full h-full object-cover" />
          ) : (
            getInitials(club.name)
          )}
        </div>

        {/* Center Details */}
        <div className="flex-1 min-w-0 space-y-1">
          <h3 className="font-extrabold text-base sm:text-lg text-[hsl(var(--foreground))] group-hover:text-blue-500 transition-colors line-clamp-2 leading-snug break-words">
            {club.name}
          </h3>

          {club.tagline && (
            <p className="text-xs text-[hsl(var(--muted-foreground))] line-clamp-2 leading-relaxed font-medium">
              {club.tagline}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-[hsl(var(--muted-foreground))]">
            <span className="font-medium">{club.member_count} {club.member_count === 1 ? 'member' : 'members'}</span>
            {club.category && (
              <span className="px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[11px] font-bold">
                {club.category}
              </span>
            )}
          </div>
        </div>

        {/* Right Chevron */}
        <ChevronRight className="w-5 h-5 text-[hsl(var(--muted-foreground))] group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0 ml-1" />
      </div>
    </Link>
  )
}
