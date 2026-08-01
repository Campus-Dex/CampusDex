'use client'

import Link from 'next/link'
import { getInitials } from '@/lib/utils'
import { Users, ArrowRight, Shield } from 'lucide-react'
import type { ClubWithLeader } from '@/types/database'

interface ClubCardProps {
  club: ClubWithLeader
  index: number
  isLeaderOrAdmin?: boolean
}

export function ClubCard({ club, index, isLeaderOrAdmin }: ClubCardProps) {
  return (
    <div
      className="glass rounded-3xl overflow-hidden border border-[hsl(var(--border)/0.6)] shadow-md hover:shadow-xl transition-all duration-300 card-hover animate-fade-in flex flex-col justify-between group bg-[hsl(var(--card))]"
      style={{ opacity: 0, animationDelay: `${index * 0.05}s` }}
    >
      <div>
        {/* Banner Section */}
        <div className="h-28 sm:h-32 w-full relative overflow-hidden bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600">
          {club.banner_url && (
            <img src={club.banner_url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          )}
          <div className="absolute inset-0 bg-black/10" />
        </div>

        {/* Logo Badge Overlap */}
        <div className="px-5 relative flex justify-between items-end">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-lg sm:text-2xl font-black border-4 border-[hsl(var(--card))] shadow-lg overflow-hidden shrink-0 -mt-8 sm:-mt-10 relative z-10">
            {club.logo_url ? (
              <img src={club.logo_url} alt={club.name} className="w-full h-full object-cover" />
            ) : (
              getInitials(club.name)
            )}
          </div>
        </div>

        {/* Card Body */}
        <div className="p-5 pt-3 space-y-2.5">
          <div>
            <h3 className="font-black text-base sm:text-lg text-[hsl(var(--foreground))] group-hover:text-blue-500 transition-colors line-clamp-2 leading-snug">
              {club.name}
            </h3>
            {club.tagline && (
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2 leading-relaxed font-medium">
                {club.tagline}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] pt-1">
            <span className="flex items-center gap-1.5 font-bold text-[hsl(var(--foreground))]">
              <Users className="w-3.5 h-3.5 text-blue-500" />
              {club.member_count} {club.member_count === 1 ? 'member' : 'members'}
            </span>
            {club.category && (
              <span className="px-2.5 py-0.5 rounded-full bg-[hsl(var(--muted))] text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                {club.category}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card Action Footer */}
      <div className="p-5 pt-0 mt-2">
        <Link
          href={`/clubs/${club.id}`}
          className="w-full py-2.5 px-4 rounded-2xl bg-[hsl(var(--muted)/0.6)] hover:bg-[hsl(var(--muted))] font-bold text-xs sm:text-sm text-[hsl(var(--foreground))] transition-all flex items-center justify-center gap-2 shadow-sm border border-[hsl(var(--border)/0.5)] group-hover:border-blue-500/40"
        >
          {isLeaderOrAdmin ? (
            <>
              <Shield className="w-4 h-4 text-blue-500" />
              <span>Manage Settings</span>
            </>
          ) : (
            <>
              <span>View Club</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </>
          )}
        </Link>
      </div>
    </div>
  )
}
