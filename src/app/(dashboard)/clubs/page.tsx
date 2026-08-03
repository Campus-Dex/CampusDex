'use client'
 
import { useState, useEffect } from 'react'
import { fetchClubs } from '@/actions/clubs'
import { ClubCard } from '@/components/clubs/club-card'
import { CreateClubModal } from '@/components/clubs/create-club-modal'
import { ReorderClubsModal } from '@/components/clubs/reorder-clubs-modal'
import { Search, Users, Compass, X } from 'lucide-react'
import type { ClubWithLeader } from '@/types/database'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { CardGridSkeleton } from '@/components/ui/skeleton'
import { isAdmin } from '@/lib/roles'
import { cn } from '@/lib/utils'

export default function ClubsPage() {
  const [clubs, setClubs] = useState<ClubWithLeader[]>([])
  const [joinedClubIds, setJoinedClubIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [activeTab, setActiveTab] = useState<'clubs' | 'cells'>('clubs')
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

    if (!search) {
      load()
    } else {
      const timer = setTimeout(load, 300)
      return () => clearTimeout(timer)
    }
  }, [search])

  const filteredClubs = clubs.filter(club => {
    const isCell = (club as any).type === 'cell' || club.category?.toLowerCase() === 'cell' || club.name.toLowerCase().includes('cell')
    return activeTab === 'cells' ? isCell : !isCell
  })

  const joinedClubs = filteredClubs.filter(club => joinedClubIds.includes(club.id))
  const discoverClubs = filteredClubs.filter(club => !joinedClubIds.includes(club.id))

  return (
    <DashboardContainer>
      {/* Header Section with Toggle Switcher on Left and Search Icon + Action Button on Right */}
      <div className="flex items-start justify-between gap-3 mb-5 sm:mb-6 border-b border-[hsl(var(--border)/0.4)] pb-4 sm:pb-5">
        <div>
          {/* Toggle Header: Clubs vs Cells */}
          <div className="flex items-center gap-1.5 p-1.5 glass rounded-full border border-[hsl(var(--border)/0.6)] w-fit mb-2">
            <button
              onClick={() => setActiveTab('clubs')}
              className={cn(
                'flex items-center gap-2 px-4 sm:px-6 py-2 rounded-full text-sm sm:text-lg font-extrabold tracking-tight transition-all',
                activeTab === 'clubs'
                  ? 'bg-[hsl(var(--background))] text-blue-600 dark:text-blue-400 shadow-sm border border-[hsl(var(--border)/0.5)]'
                  : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
              )}
            >
              <Users className={cn('w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]', activeTab === 'clubs' ? 'text-blue-600 dark:text-blue-400' : 'text-[hsl(var(--muted-foreground))]')} />
              <span>Clubs</span>
            </button>

            <button
              onClick={() => setActiveTab('cells')}
              className={cn(
                'flex items-center gap-2 px-4 sm:px-6 py-2 rounded-full text-sm sm:text-lg font-extrabold tracking-tight transition-all',
                activeTab === 'cells'
                  ? 'bg-[hsl(var(--background))] text-blue-600 dark:text-blue-400 shadow-sm border border-[hsl(var(--border)/0.5)]'
                  : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
              )}
            >
              <Compass className={cn('w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]', activeTab === 'cells' ? 'text-blue-600 dark:text-blue-400' : 'text-[hsl(var(--muted-foreground))]')} />
              <span>Cells</span>
            </button>
          </div>

          <p className="text-[10px] sm:text-xs font-bold text-[hsl(var(--muted-foreground))] tracking-wide uppercase pl-1">
            {activeTab === 'clubs' ? 'Discover & Join Campus Clubs' : 'Discover & Join Campus Special Cells'}
          </p>
        </div>

        {/* Right Corner Controls: Expandable Search Icon + Create Button */}
        <div className="flex items-center gap-2 shrink-0 pt-0.5">
          {showSearch || search ? (
            <div className="relative animate-fade-in">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 sm:w-4 sm:h-4 text-[hsl(var(--muted-foreground))]" />
              <input
                autoFocus
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={activeTab === 'clubs' ? 'Search clubs...' : 'Search cells...'}
                className="pl-8.5 pr-7 py-2 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] w-40 sm:w-64 transition-all"
              />
              <button
                onClick={() => { setSearch(''); setShowSearch(false); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowSearch(true)}
              className="p-2.5 rounded-xl bg-[hsl(var(--muted)/0.8)] hover:bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-all flex items-center justify-center"
              title="Search"
            >
              <Search className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </button>
          )}

          {isAdmin(userRole) && (
            <>
              <ReorderClubsModal 
                clubs={filteredClubs} 
                onSaveSuccess={() => {
                  fetchClubs(search || undefined).then(res => {
                    setClubs((res.clubs || []) as ClubWithLeader[])
                  })
                }} 
              />
              <CreateClubModal defaultType={activeTab === 'cells' ? 'cell' : 'club'} />
            </>
          )}
        </div>
      </div>

      {loading ? (
        <CardGridSkeleton />
      ) : filteredClubs.length === 0 ? (
        <EmptyState 
          icon={activeTab === 'clubs' ? Users : Compass} 
          title={`No ${activeTab === 'clubs' ? 'clubs' : 'cells'} found`} 
          description={search ? 'Try a different search term.' : `${activeTab === 'clubs' ? 'Clubs' : 'Cells'} will appear here once created.`} 
        />
      ) : (
        <div className="space-y-6 animate-fade-in">
          {/* Master Position Grid if positions configured */}
          {filteredClubs.some((c: any) => c.display_order && c.display_order > 0) ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredClubs.map((club, i) => (
                <ClubCard key={club.id} club={club} index={i} />
              ))}
            </div>
          ) : (
            <>
              {/* Joined Section */}
              {joinedClubs.length > 0 && (
                <div className="space-y-4">
                  <h2 className="text-base font-extrabold text-[hsl(var(--foreground))]">
                    Joined {activeTab === 'clubs' ? 'Clubs' : 'Cells'}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {joinedClubs.map((club, i) => (
                      <ClubCard key={club.id} club={club} index={i} />
                    ))}
                  </div>
                </div>
              )}

              {/* Discover Section */}
              {discoverClubs.length > 0 && (
                <div className="space-y-4">
                  {joinedClubs.length > 0 && (
                    <h2 className="text-base font-extrabold text-[hsl(var(--foreground))]">
                      Discover {activeTab === 'clubs' ? 'Clubs' : 'Cells'}
                    </h2>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {discoverClubs.map((club, i) => (
                      <ClubCard key={club.id} club={club} index={i} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </DashboardContainer>
  )
}
