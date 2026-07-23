'use client'
 
import { useState, useEffect } from 'react'
import { fetchClubs } from '@/actions/clubs'
import { ClubCard } from '@/components/clubs/club-card'
import { CreateClubModal } from '@/components/clubs/create-club-modal'
import { Search, Users, Compass, ArrowLeft } from 'lucide-react'
import { CustomClubIcon } from '@/components/icons/custom-club-icon'
import type { ClubWithLeader } from '@/types/database'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { CardGridSkeleton } from '@/components/ui/skeleton'
import { isAdmin } from '@/lib/roles'

export default function ClubsPage() {
  const [clubs, setClubs] = useState<ClubWithLeader[]>([])
  const [joinedClubIds, setJoinedClubIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [showMobileSearch, setShowMobileSearch] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const [result, role] = await Promise.all([
        fetchClubs(search || undefined),
        import('@/actions/auth').then(m => m.getUserRole())
      ])
      setClubs((result.clubs || []) as ClubWithLeader[])
      setJoinedClubIds(result.joinedClubIds || [])
      setUserRole(role)
      setLoading(false)
    }
    const timer = setTimeout(load, 300)
    return () => clearTimeout(timer)
  }, [search])

  const joinedClubs = clubs.filter(club => joinedClubIds.includes(club.id))
  const discoverClubs = clubs.filter(club => !joinedClubIds.includes(club.id))

  return (
    <DashboardContainer>
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 sm:mb-6 border-b border-[hsl(var(--border)/0.4)] pb-4 sm:pb-5">
        {/* Mobile View Header */}
        <div className="md:hidden flex items-center justify-between gap-3 w-full">
          <div className="flex flex-col min-w-0">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[hsl(var(--foreground))] flex items-center gap-2 shrink-0">
              <CustomClubIcon className="w-5.5 h-5.5 text-blue-500 shrink-0" />
              <span>Clubs</span>
            </h1>
            <p className="text-[10.5px] font-bold text-[hsl(var(--muted-foreground))] mt-0.5 tracking-wide uppercase">Discover & Join</p>
          </div>
          <div className="flex items-center gap-2 min-w-0 flex-1 justify-end">
            <div className="relative w-full max-w-[160px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search clubs..."
                className="w-full pl-8.5 pr-3 py-1.5 rounded-xl bg-[hsl(var(--muted)/0.6)] border border-[hsl(var(--border)/0.5)] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-xs"
              />
            </div>
            {isAdmin(userRole) && <CreateClubModal />}
          </div>
        </div>

        {/* Desktop View Header */}
        <div className="hidden md:flex md:items-end justify-between w-full">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-[hsl(var(--foreground))] flex items-center gap-2.5">
              <CustomClubIcon className="w-7.5 h-7.5 text-blue-500 shrink-0" />
              <span>Clubs</span>
            </h1>
            <p className="text-xs font-bold text-[hsl(var(--muted-foreground))] mt-1 tracking-wide uppercase">Discover & Join</p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search clubs..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
              />
            </div>
            {isAdmin(userRole) && <CreateClubModal />}
          </div>
        </div>
      </div>

      {loading ? (
        <CardGridSkeleton />
      ) : clubs.length === 0 ? (
        <EmptyState 
          icon={Users} 
          title="No clubs found" 
          description={search ? 'Try a different search term.' : 'Clubs will appear here once created.'} 
        />
      ) : (
        <div className="space-y-6 animate-fade-in">
          {/* Joined Clubs Section */}
          {joinedClubs.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-base font-extrabold text-[hsl(var(--foreground))]">
                Joined Clubs
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {joinedClubs.map((club, i) => (
                  <ClubCard key={club.id} club={club} index={i} />
                ))}
              </div>
            </div>
          )}

          {/* Discover Clubs Section */}
          {discoverClubs.length > 0 && (
            <div className="space-y-4">
              {joinedClubs.length > 0 && (
                <h2 className="text-base font-extrabold text-[hsl(var(--foreground))]">
                  Discover Clubs
                </h2>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {discoverClubs.map((club, i) => (
                  <ClubCard key={club.id} club={club} index={i} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardContainer>
  )
}
