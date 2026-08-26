'use client'

import { useState, useEffect } from 'react'
import { getLeaderboard, Timeframe, Scope, LeaderboardFilters } from '@/actions/leaderboard'
import { getInitials, cn } from '@/lib/utils'
import { Trophy, Crown, Flame, SlidersHorizontal, Users, Shield, X, Check } from 'lucide-react'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { LevelIndicator } from '@/components/gamification/level-indicator'
import { getLevelFromXP, getStageTitle, getXPProgress, getXPForNextLevel } from '@/lib/constants'
import Link from 'next/link'
import type { Profile } from '@/types/database'
import { getClubLeaderboard } from '@/actions/leaderboard'
import { useSessionUserId } from '@/providers/session-provider'

const timeframes: { value: Timeframe; label: string }[] = [
  { value: 'all-time', label: 'All-time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'semester', label: 'Semester' },
]

export default function LeaderboardPage() {
  const [timeframe, setTimeframe] = useState<Timeframe>('all-time')
  const [profiles, setProfiles] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  // From the session context — no auth round trip on mount.
  const currentUserId = useSessionUserId()
  const [error, setError] = useState<string | null>(null)
  const [selectedFilters, setSelectedFilters] = useState<LeaderboardFilters>({})
  const [tempFilters, setTempFilters] = useState<LeaderboardFilters>({})
  const [showFilterPanel, setShowFilterPanel] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      setError(null)
      const res = await getLeaderboard(timeframe, 'global', undefined, selectedFilters)
      if (res.error) {
        setError(res.error)
        setProfiles([])
      } else {
        setProfiles((res.leaderboard as Profile[]) || [])
      }
      setLoading(false)
    }
    load()
  }, [timeframe, selectedFilters])

  const top3 = profiles.slice(0, 3)
  const rest = profiles.slice(3, 10)
  const currentUserProfile = currentUserId ? profiles.find(p => p.id === currentUserId) : null
  const currentUserRank = currentUserProfile ? profiles.findIndex(p => p.id === currentUserId) + 1 : null


  const renderFilterButton = (alignRightOnMobile?: boolean) => (
    <div className="relative">
      <button
        onClick={() => {
          setTempFilters(selectedFilters)
          setShowFilterPanel(true)
        }}
        className={cn(
          "p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center relative z-30 hover:bg-[hsl(var(--muted))]",
          Object.keys(selectedFilters).length > 0
            ? "text-blue-500"
            : "text-[hsl(var(--foreground))]"
        )}
        title="Filter Rankings"
      >
        <SlidersHorizontal className="w-5 h-5" />
        {Object.keys(selectedFilters).length > 0 && (
          <span className="absolute -top-1 -right-1 bg-blue-500 text-white text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-black shadow-sm">
            {Object.keys(selectedFilters).length}
          </span>
        )}
      </button>

      {/* Floating Dropdown Filter Card */}
      {showFilterPanel && (
        <>
          {/* Invisible Click Catcher Backdrop */}
          <div 
            className="fixed inset-0 z-20 bg-transparent cursor-default" 
            onClick={() => setShowFilterPanel(false)}
          />
          <div className={cn(
            "absolute z-30 w-72 sm:w-80 bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] rounded-2xl p-4 shadow-xl space-y-4 animate-scale-in",
            alignRightOnMobile ? "right-0 top-11" : "left-0 top-11"
          )}>
            <div className="flex items-center justify-between pb-2 border-b border-[hsl(var(--border)/0.3)]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-500" />
                <h3 className="text-sm font-bold">Filter Rankings</h3>
              </div>
              <button
                onClick={() => setShowFilterPanel(false)}
                className="p-1 hover:bg-[hsl(var(--muted)/0.5)] rounded-lg transition-all"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* College Filter */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">College</label>
                <select
                  value={tempFilters.college || ''}
                  onChange={(e) => setTempFilters({ ...tempFilters, college: e.target.value || undefined })}
                  className="w-full bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] rounded-xl py-1.5 px-2.5 text-xs font-semibold outline-none focus:border-blue-500 transition-all text-[hsl(var(--foreground))]"
                >
                  <option value="" className="bg-[hsl(var(--card))]">All Colleges</option>
                  <option value="Gateway Institute of Engineering & Technology (GIET)" className="bg-[hsl(var(--card))]">GIET (Engineering & Tech)</option>
                  <option value="Gateway College of Architecture (GCAD)" className="bg-[hsl(var(--card))]">GCAD (Architecture)</option>
                  <option value="Gateway College of Pharmacy (GCP)" className="bg-[hsl(var(--card))]">GCP (Pharmacy)</option>
                  <option value="Bhagwan Mahavir Institute of Engineering & Technology (BMIET)" className="bg-[hsl(var(--card))]">BMIET (Engineering & Tech)</option>
                </select>
              </div>

              {/* Department Filter */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Department</label>
                <select
                  value={tempFilters.department || ''}
                  onChange={(e) => setTempFilters({ ...tempFilters, department: e.target.value || undefined })}
                  className="w-full bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] rounded-xl py-1.5 px-2.5 text-xs font-semibold outline-none focus:border-blue-500 transition-all text-[hsl(var(--foreground))]"
                >
                  <option value="" className="bg-[hsl(var(--card))]">All Departments</option>
                  <option value="Computer Science" className="bg-[hsl(var(--card))]">Computer Science</option>
                  <option value="Computer Applications" className="bg-[hsl(var(--card))]">Computer Applications</option>
                  <option value="BCA" className="bg-[hsl(var(--card))]">BCA</option>
                  <option value="BBA" className="bg-[hsl(var(--card))]">BBA</option>
                  <option value="Management" className="bg-[hsl(var(--card))]">Management</option>
                  <option value="Finance" className="bg-[hsl(var(--card))]">Finance</option>
                </select>
              </div>

              {/* Course Filter */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Course</label>
                <select
                  value={tempFilters.course || ''}
                  onChange={(e) => setTempFilters({ ...tempFilters, course: e.target.value || undefined })}
                  className="w-full bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] rounded-xl py-1.5 px-2.5 text-xs font-semibold outline-none focus:border-blue-500 transition-all text-[hsl(var(--foreground))]"
                >
                  <option value="" className="bg-[hsl(var(--card))]">All Courses</option>
                  <option value="B.Tech" className="bg-[hsl(var(--card))]">B.Tech</option>
                  <option value="B.Pharma" className="bg-[hsl(var(--card))]">B.Pharma</option>
                </select>
              </div>

              {/* Year Filter */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Year</label>
                <select
                  value={tempFilters.year || ''}
                  onChange={(e) => setTempFilters({ ...tempFilters, year: e.target.value ? Number(e.target.value) : undefined })}
                  className="w-full bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] rounded-xl py-1.5 px-2.5 text-xs font-semibold outline-none focus:border-blue-500 transition-all text-[hsl(var(--foreground))]"
                >
                  <option value="" className="bg-[hsl(var(--card))]">All Years</option>
                  <option value="1" className="bg-[hsl(var(--card))]">1st Year</option>
                  <option value="2" className="bg-[hsl(var(--card))]">2nd Year</option>
                  <option value="3" className="bg-[hsl(var(--card))]">3rd Year</option>
                  <option value="4" className="bg-[hsl(var(--card))]">4th Year</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[hsl(var(--border)/0.3)]">
              <button
                onClick={() => setTempFilters({})}
                className="flex-1 py-2 text-xs font-bold text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.5)] rounded-xl transition-all text-center"
              >
                Clear All
              </button>
              <button
                onClick={() => {
                  setSelectedFilters(tempFilters)
                  setShowFilterPanel(false)
                }}
                className="flex-1 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md text-center flex items-center justify-center gap-1"
              >
                <Check className="w-3 h-3" />
                Apply
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-6 animate-fade-in">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-4 w-full">
        <div className="flex items-start gap-3">
          <Trophy className="w-8 h-8 text-blue-500 flex-shrink-0 mt-1" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Leaderboard</h1>
            <p className="text-[hsl(var(--muted-foreground))] text-sm mt-0.5">Top campus contributors</p>
          </div>
        </div>

        {/* Desktop View: Filter Button & Timeframes aligned in the header row */}
        <div className="hidden sm:flex items-center gap-2">
          {renderFilterButton(false)}
          <div className="flex bg-[hsl(var(--muted)/0.5)] rounded-2xl p-1 border border-[hsl(var(--border)/0.3)] shadow-sm shrink-0 gap-1 overflow-hidden">
            {timeframes.map(tab => (
              <button
                key={tab.value}
                onClick={() => setTimeframe(tab.value)}
                className={cn(
                  'text-center px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 whitespace-nowrap',
                  timeframe === tab.value
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile View Only Filter Button (Right side of Leaderboard header) */}
        <div className="sm:hidden">
          {renderFilterButton(true)}
        </div>
      </div>

      {/* Mobile View Only: Timeframes Switcher Below Header */}
      <div className="sm:hidden flex items-center gap-2 animate-fade-in relative">
        <div className="flex bg-[hsl(var(--muted)/0.5)] rounded-2xl p-1 border border-[hsl(var(--border)/0.3)] shadow-sm shrink-0 flex-1 gap-1 overflow-hidden">
          {timeframes.map(tab => (
            <button
              key={tab.value}
              onClick={() => setTimeframe(tab.value)}
              className={cn(
                'flex-1 text-center px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 whitespace-nowrap',
                timeframe === tab.value
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Filter Tags */}
      {Object.keys(selectedFilters).length > 0 && (
        <div className="flex flex-wrap items-center gap-2 animate-fade-in mt-1">
          <span className="text-[10px] text-[hsl(var(--muted-foreground))] font-bold uppercase tracking-wider">Active Filters:</span>
          {Object.entries(selectedFilters).map(([key, val]) => {
            if (!val) return null
            return (
              <div key={key} className="flex items-center gap-1.5 px-3 py-1 bg-blue-500/10 text-blue-500 rounded-full text-xs font-semibold border border-blue-500/20 shadow-sm">
                <span className="capitalize text-[10px] opacity-75 font-bold">{key}:</span>
                <span>{key === 'year' ? `${val}nd Year` : String(val)}</span>
                <button
                  onClick={() => {
                    const next = { ...selectedFilters }
                    delete next[key as keyof LeaderboardFilters]
                    setSelectedFilters(next)
                  }}
                  className="hover:bg-blue-500/20 rounded-full p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )
          })}
          <button
            onClick={() => setSelectedFilters({})}
            className="text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] font-bold transition-all underline decoration-dotted ml-2"
          >
            Clear All
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="glass rounded-2xl p-4 animate-pulse flex items-center gap-4">
              <div className="w-8 h-8 rounded-full bg-[hsl(var(--muted))]" />
              <div className="w-10 h-10 rounded-full bg-[hsl(var(--muted))]" />
              <div className="flex-1 space-y-2">
                <div className="w-32 h-4 rounded bg-[hsl(var(--muted))]" />
                <div className="w-20 h-3 rounded bg-[hsl(var(--muted))]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {profiles.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:gap-4 items-end max-w-2xl mx-auto pt-16 pb-2 sm:pt-20 sm:pb-3 animate-fade-in">
              {/* 2nd Place */}
              {profiles[1] && (
                <Link
                  href={`/profile/${profiles[1].username || profiles[1].roll_no || profiles[1].id}`}
                  className="flex flex-col items-center text-center justify-end relative py-2 transition-all duration-300 hover:-translate-y-2 hover:scale-105 cursor-pointer"
                >
                  {/* Blue Ribbon Medal Icon */}
                  <svg className="w-10 h-10 drop-shadow-sm mb-2" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 20 L8 28 L13 26 L16 20 Z" fill="#2563eb" />
                    <path d="M20 20 L24 28 L19 26 L16 20 Z" fill="#2563eb" />
                    <path d="M11 20 L8 28 L11 27 Z" fill="#1d4ed8" />
                    <path d="M21 20 L24 28 L21 27 Z" fill="#1d4ed8" />
                    <circle cx="16" cy="14" r="10" fill="#3b82f6" stroke="#2563eb" strokeWidth="1.5" />
                    <circle cx="16" cy="14" r="8" fill="#60a5fa" />
                    <text x="16" y="18" fill="white" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">2</text>
                  </svg>
                  
                  {/* Profile Picture */}
                  <div className="w-20 h-20 rounded-full border-[3px] border-blue-400 overflow-hidden shadow-md bg-blue-500 flex items-center justify-center text-white text-2xl font-black mb-2">
                    {profiles[1].avatar_url || profiles[1].logo_url ? (
                      <img src={profiles[1].avatar_url || profiles[1].logo_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      getInitials(profiles[1].full_name || profiles[1].name)
                    )}
                  </div>
                  
                  <div>
                    <p className="font-extrabold text-sm text-[hsl(var(--foreground))] mt-1 truncate max-w-[100px] leading-tight">
                      {profiles[1].full_name}
                    </p>
                    <span className="px-2 py-0.5 mt-1 inline-block rounded-full bg-blue-50 dark:bg-blue-950/30 text-blue-500 dark:text-blue-400 text-[9px] font-bold uppercase tracking-wider">
                      {getStageTitle(getLevelFromXP(profiles[1].xp_points || 0))}
                    </span>
                  </div>
                  
                  {/* Score Text */}
                  <div className="mt-2 text-blue-500 font-extrabold text-xs sm:text-sm flex items-center gap-1">
                    <span>{(profiles[1].xp_points || 0).toLocaleString()} XP</span>
                    <span className="text-blue-500 text-xs">✦</span>
                  </div>
                </Link>
              )}

              {/* 1st Place */}
              {profiles[0] && (
                <Link
                  href={`/profile/${profiles[0].username || profiles[0].roll_no || profiles[0].id}`}
                  className="flex flex-col items-center text-center justify-end relative py-2 z-10 transition-all duration-300 hover:-translate-y-2 hover:scale-105 cursor-pointer"
                >
                  <div className="relative mb-2">
                    <div className="absolute -top-28 sm:-top-32 left-1/2 -translate-x-1/2 z-20 w-44 h-44 sm:w-48 sm:h-48 pointer-events-none">
                      <img src="/crown.png" alt="Crown" className="w-full h-full object-contain drop-shadow-lg" />
                    </div>
                    <div className="absolute -top-10 -left-6 text-amber-400 text-sm animate-pulse">✦</div>
                    <div className="absolute -top-10 -right-6 text-amber-400 text-sm animate-pulse">✦</div>
                    
                    {/* Gold Gradient Frame Wrapper */}
                    <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-amber-600 via-yellow-300 via-amber-100 to-yellow-500 p-[3.5px] shadow-xl shadow-amber-500/10 flex items-center justify-center relative">
                      
                      {/* Inner Profile Picture */}
                      <div className="w-full h-full rounded-full overflow-hidden bg-blue-500 flex items-center justify-center text-white text-3xl font-black border border-amber-500/10">
                        {profiles[0].avatar_url || profiles[0].logo_url ? (
                          <img src={profiles[0].avatar_url || profiles[0].logo_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          getInitials(profiles[0].full_name || profiles[0].name)
                        )}
                      </div>

                      {/* Gold Circular "1" Badge Overlay */}
                      <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 bg-amber-500 text-white w-7 h-7 rounded-full flex items-center justify-center text-xs font-black border-2 border-white dark:border-[hsl(var(--background))] shadow-md">
                        1
                      </div>
                    </div>
                  </div>

                  <div className="mt-1">
                    <p className="font-black text-sm sm:text-base text-[hsl(var(--foreground))] mt-1 truncate max-w-[110px] sm:max-w-[140px] leading-tight">
                      {profiles[0].full_name}
                    </p>
                    <span className="px-2 py-0.5 mt-1 inline-block rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-500 dark:text-amber-400 text-[9px] font-bold uppercase tracking-wider">
                      {getStageTitle(getLevelFromXP(profiles[0].xp_points || 0))}
                    </span>
                  </div>
                  
                  {/* Score Text */}
                  <div className="mt-2 text-amber-500 font-extrabold text-sm sm:text-base flex items-center gap-1">
                    <span>{(profiles[0].xp_points || 0).toLocaleString()} XP</span>
                    <span className="text-amber-500 text-xs">✦</span>
                  </div>
                </Link>
              )}

              {/* 3rd Place */}
              {profiles[2] && (
                <Link
                  href={`/profile/${profiles[2].username || profiles[2].roll_no || profiles[2].id}`}
                  className="flex flex-col items-center text-center justify-end relative py-2 transition-all duration-300 hover:-translate-y-2 hover:scale-105 cursor-pointer"
                >
                  {/* Orange/Bronze Ribbon Medal Icon */}
                  <svg className="w-10 h-10 drop-shadow-sm mb-2" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 20 L8 28 L13 26 L16 20 Z" fill="#ea580c" />
                    <path d="M20 20 L24 28 L19 26 L16 20 Z" fill="#ea580c" />
                    <path d="M11 20 L8 28 L11 27 Z" fill="#c2410c" />
                    <path d="M21 20 L24 28 L21 27 Z" fill="#c2410c" />
                    <circle cx="16" cy="14" r="10" fill="#f97316" stroke="#ea580c" strokeWidth="1.5" />
                    <circle cx="16" cy="14" r="8" fill="#fb923c" />
                    <text x="16" y="18" fill="white" fontSize="11" fontWeight="bold" textAnchor="middle" fontFamily="sans-serif">3</text>
                  </svg>
                  
                  {/* Profile Picture */}
                  <div className="w-20 h-20 rounded-full border-[3px] border-orange-400 overflow-hidden shadow-md bg-orange-500 flex items-center justify-center text-white text-2xl font-black mb-2">
                    {profiles[2].avatar_url || profiles[2].logo_url ? (
                      <img src={profiles[2].avatar_url || profiles[2].logo_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      getInitials(profiles[2].full_name || profiles[2].name)
                    )}
                  </div>
                  
                  <div>
                    <p className="font-extrabold text-sm text-[hsl(var(--foreground))] mt-1 truncate max-w-[100px] leading-tight">
                      {profiles[2].full_name}
                    </p>
                    <span className="px-2 py-0.5 mt-1 inline-block rounded-full bg-orange-50 dark:bg-orange-950/30 text-orange-500 dark:text-orange-400 text-[9px] font-bold uppercase tracking-wider">
                      {getStageTitle(getLevelFromXP(profiles[2].xp_points || 0))}
                    </span>
                  </div>
                  
                  {/* Score Text */}
                  <div className="mt-2 text-orange-500 font-extrabold text-xs sm:text-sm flex items-center gap-1">
                    <span>{(profiles[2].xp_points || 0).toLocaleString()} XP</span>
                    <span className="text-orange-500 text-xs">✦</span>
                  </div>
                </Link>
              )}
            </div>
          )}

          {/* Rankings as alternating blue/white pills */}
          <div className="space-y-2.5 animate-fade-in mt-1.5 max-w-2xl mx-auto">
            {rest.map((profile, i) => {
              const xpPoints = profile.xp_points || 0
              const currentLevel = getLevelFromXP(xpPoints)
              const rank = top3.length >= 3 ? i + 4 : i + 1
              const isBlue = i % 2 === 0
              return (
                <Link
                  key={profile.id}
                  href={`/profile/${profile.username || profile.roll_no || profile.id}`}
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
                      {profile.avatar_url || profile.logo_url ? <img src={profile.avatar_url || profile.logo_url} alt="" className="w-full h-full rounded-full object-cover" /> : getInitials(profile.full_name || profile.name)}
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
                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                  {error ? `Error: ${error}` : 'No rankings found.'}
                </p>
              </div>
            )}

            {profiles.length > 10 && (
              <div className="pt-5 flex justify-center">
                <Link
                  href={`/leaderboard/all?timeframe=${timeframe}`}
                  className="w-full max-w-md flex items-center justify-center gap-2 py-3 bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] rounded-2xl text-xs sm:text-sm font-bold text-[hsl(var(--foreground))] transition-all shadow-sm hover:shadow-md text-center"
                >
                  All Ranking
                  <span className="text-xs">➔</span>
                </Link>
              </div>
            )}

            {/* Sticky Current User Rank Card */}
            {currentUserProfile && currentUserRank && currentUserRank > 10 && (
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
        </>
      )}


    </div>
  )
}
