'use client'
 
import { useState, useEffect } from 'react'
import { fetchClubs } from '@/actions/clubs'
import { ClubCard } from '@/components/clubs/club-card'
import { CreateClubModal } from '@/components/clubs/create-club-modal'
import { Search, Users, Compass } from 'lucide-react'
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

  const headerAction = (
    <div className="flex w-full md:w-auto gap-3 items-center">
      <div className="relative w-full md:w-72">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search clubs..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
        />
      </div>
      {isAdmin(userRole) && <CreateClubModal />}
    </div>
  )

  return (
    <DashboardContainer 
      title="Clubs" 
      subtitle="Discover and join student-led organizations on campus"
      action={headerAction}
    >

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
