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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        {/* Mobile View Search Header Toggle */}
        <div className="md:hidden w-full">
          {showMobileSearch ? (
            <div className="flex items-center gap-3 w-full animate-fade-in">
              <button 
                onClick={() => { setShowMobileSearch(false); setSearch(''); }} 
                className="p-2.5 rounded-xl bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted)/0.8)] transition-all border border-[hsl(var(--border)/0.5)] shadow-sm"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                <input
                  autoFocus
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search clubs..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full">
              <div>
                <h1 className="text-2xl font-black tracking-tight text-[hsl(var(--foreground))] flex items-center gap-2">
                  <CustomClubIcon className="w-6 h-6 text-blue-500 shrink-0" />
                  <span>Clubs</span>
                </h1>
                <p className="text-[hsl(var(--muted-foreground))] text-xs mt-0.5">Discover & join campus clubs</p>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setShowMobileSearch(true)} 
                  className="p-2.5 rounded-xl bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] text-[hsl(var(--foreground))] transition-all border border-[hsl(var(--border)/0.3)] shadow-sm"
                  aria-label="Search clubs"
                >
                  <Search className="w-5 h-5" />
                </button>
                {isAdmin(userRole) && <CreateClubModal />}
              </div>
            </div>
          )}
        </div>

        {/* Desktop View Header */}
        <div className="hidden md:flex md:items-end justify-between w-full">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-[hsl(var(--foreground))] flex items-center gap-2.5">
              <CustomClubIcon className="w-7.5 h-7.5 text-blue-500 shrink-0" />
              <span>Clubs</span>
            </h1>
            <p className="text-[hsl(var(--muted-foreground))] text-sm mt-1">Discover and join student-led organizations on campus</p>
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
        <div className="space-y-8 animate-fade-in">
          {/* Joined Clubs Section */}
          {joinedClubs.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[hsl(var(--border)/0.5)] pb-3">
                <h2 className="text-lg font-bold flex items-center gap-2 text-[hsl(var(--foreground))]">
                  <Users className="w-5 h-5 text-blue-500" />
                  Joined Clubs
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-500">
                    {joinedClubs.length}
                  </span>
                </h2>
              </div>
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
              <div className="flex items-center justify-between border-b border-[hsl(var(--border)/0.5)] pb-3">
                <h2 className="text-lg font-bold flex items-center gap-2 text-[hsl(var(--foreground))]">
                  <Compass className="w-5 h-5 text-emerald-500" />
                  Discover Clubs
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500">
                    {discoverClubs.length}
                  </span>
                </h2>
              </div>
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
