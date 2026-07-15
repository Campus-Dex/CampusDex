'use client'

import { useState, useEffect, Suspense } from 'react'
import { getLeaderboard, Timeframe } from '@/actions/leaderboard'
import { getInitials, cn } from '@/lib/utils'
import { ArrowLeft, Loader2, Flame } from 'lucide-react'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { getStageTitle } from '@/lib/constants'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import type { Profile } from '@/types/database'

function AllLeaderboardPageContent() {
  const searchParams = useSearchParams()
  const initialTimeframe = (searchParams.get('timeframe') as Timeframe) || 'all-time'

  const [profiles, setProfiles] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  useEffect(() => {
    async function getSession() {
      const { createClient } = await import('@/lib/supabase/client')
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        setCurrentUserId(user.id)
      }
    }
    getSession()
  }, [])

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { leaderboard } = await getLeaderboard(initialTimeframe, 'global')
      setProfiles((leaderboard as Profile[]) || [])
      setLoading(false)
    }
    load()
  }, [initialTimeframe])

  const currentUserProfile = currentUserId ? profiles.find(p => p.id === currentUserId) : null
  const currentUserRank = currentUserProfile ? profiles.findIndex(p => p.id === currentUserId) + 1 : null

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      {/* Back Button and Title */}
      <div className="flex items-center gap-3">
        <Link 
          href="/leaderboard" 
          className="p-2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)] rounded-xl transition-all border border-[hsl(var(--border)/0.3)] shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">All Rankings</h1>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
            Full scoreboard of active contributors
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="glass rounded-2xl p-4 animate-pulse flex items-center gap-4">
              <div className="w-8 h-8 rounded-full bg-[hsl(var(--muted))]" />
              <div className="w-10 h-10 rounded-full bg-[hsl(var(--muted))]" />
              <div className="flex-1 space-y-2">
                <div className="w-32 h-4 rounded bg-[hsl(var(--muted))]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5 max-w-2xl mx-auto">
          {profiles.map((profile, i) => {
            const currentLevel = profile.level || 1
            const xpPoints = profile.xp_points || 0
            const rank = i + 1
            const isBlue = i % 2 === 0
            return (
              <Link
                key={profile.id}
                href={`/profile/${profile.roll_no}`}
                className={cn(
                  "flex items-center justify-between p-3.5 rounded-2xl transition-all duration-150 shadow-sm border card-hover hover:-translate-y-0.5",
                  profile.id === currentUserId
                    ? "bg-blue-500/10 border-blue-500/30"
                    : isBlue 
                      ? "bg-blue-500/[0.04] dark:bg-blue-500/[0.08] border-blue-500/10 dark:border-blue-500/20" 
                      : "bg-[hsl(var(--card))] border-[hsl(var(--border)/0.5)]"
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[hsl(var(--muted)/0.5)] flex items-center justify-center text-xs font-bold text-[hsl(var(--muted-foreground))] flex-shrink-0">
                    #{rank}
                  </div>
                  
                  <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-black overflow-hidden flex-shrink-0 shadow-sm">
                    {profile.avatar_url || profile.logo_url ? <img src={profile.avatar_url || profile.logo_url} alt="" className="w-full h-full object-cover" /> : getInitials(profile.full_name || profile.name)}
                  </div>
                  
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[hsl(var(--foreground))] truncate flex items-center gap-1.5">
                      {profile.full_name}
                      {profile.id === currentUserId && <span className="text-xs text-blue-500 font-bold ml-1">(You)</span>}
                      {profile.is_verified && <VerifiedBadge type={profile.verification_type} />}
                    </p>
                    <p className="text-[10px] text-blue-500 font-bold uppercase tracking-wider mt-0.5 leading-none">
                      {getStageTitle(currentLevel)}
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center gap-1 font-extrabold text-sm text-[hsl(var(--muted-foreground))] flex-shrink-0">
                  <span>{xpPoints.toLocaleString()}</span>
                  <span className="text-[10px] font-bold text-[hsl(var(--muted-foreground))]">XP</span>
                  <span className="text-blue-500 text-xs ml-0.5">✦</span>
                </div>
              </Link>
            )
          })}
          {profiles.length === 0 && (
            <div className="p-12 text-center glass rounded-3xl border border-[hsl(var(--border)/0.5)]">
              <Flame className="w-10 h-10 text-amber-400 mx-auto mb-3 animate-pulse" />
              <p className="text-sm text-[hsl(var(--muted-foreground))]">No rankings found.</p>
            </div>
          )}

          {/* Sticky Current User Rank Card */}
          {currentUserProfile && currentUserRank && (
            <div className="mt-6 pt-6 border-t border-[hsl(var(--border)/0.5)]">
              <p className="text-xs text-[hsl(var(--muted-foreground))] mb-2 font-bold uppercase tracking-wider">Your Rank</p>
              <div
                className="flex items-center justify-between p-3.5 rounded-2xl border transition-all duration-150 shadow-md bg-blue-500/10 border-blue-500/30"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-500 flex-shrink-0">
                    #{currentUserRank}
                  </div>
                  
                  <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-black overflow-hidden flex-shrink-0 shadow-sm">
                    {currentUserProfile.avatar_url || currentUserProfile.logo_url ? <img src={currentUserProfile.avatar_url || currentUserProfile.logo_url} alt="" className="w-full h-full rounded-full object-cover" /> : getInitials(currentUserProfile.full_name || currentUserProfile.name)}
                  </div>
                  
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[hsl(var(--foreground))] truncate flex items-center gap-1.5">
                      {currentUserProfile.full_name} <span className="text-xs text-blue-500 font-bold">(You)</span>
                      {currentUserProfile.is_verified && <VerifiedBadge type={currentUserProfile.verification_type} />}
                    </p>
                    <p className="text-[10px] text-blue-500 font-bold uppercase tracking-wider mt-0.5 leading-none">
                      {getStageTitle(currentUserProfile.level || 1)}
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center gap-1 font-extrabold text-sm text-[hsl(var(--muted-foreground))] flex-shrink-0">
                  <span>{(currentUserProfile.xp_points || 0).toLocaleString()}</span>
                  <span className="text-[10px] font-bold text-[hsl(var(--muted-foreground))]">XP</span>
                  <span className="text-blue-500 text-xs ml-0.5">✦</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function AllLeaderboardPage() {
  return (
    <Suspense fallback={<div className="flex justify-center p-10"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>}>
      <AllLeaderboardPageContent />
    </Suspense>
  )
}
