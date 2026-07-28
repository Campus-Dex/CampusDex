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
import { cn } from '@/lib/utils'

export default function ClubsPage() {
  const [clubs, setClubs] = useState<ClubWithLeader[]>([])
  const [joinedClubIds, setJoinedClubIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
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
    const timer = setTimeout(load, 300)
    return () => clearTimeout(timer)
  }, [search])

  const filteredClubs = clubs.filter(club => {
    const isCell = (club as any).type === 'cell' || club.category?.toLowerCase() === 'cell' || club.name.toLowerCase().includes('cell')
    return activeTab === 'cells' ? isCell : !isCell
  })

  const joinedClubs = filteredClubs.filter(club => joinedClubIds.includes(club.id))
  const discoverClubs = filteredClubs.filter(club => !joinedClubIds.includes(club.id))

  return (
    <DashboardContainer>
      {/* Header Section with Toggle Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 sm:mb-6 border-b border-[hsl(var(--border)/0.4)] pb-4 sm:pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-4">
          <div>
            {/* Toggle Header: Clubs vs Cells */}
            <div className="flex items-center gap-1.5 p-1 bg-[hsl(var(--muted)/0.7)] rounded-2xl border border-[hsl(var(--border)/0.5)] w-fit mb-1">
              <button
                onClick={() => setActiveTab('clubs')}
                className={cn(
                  'flex items-center gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-lg sm:text-2xl font-black tracking-tight transition-all',
                  activeTab === 'clubs'
                    ? 'bg-white text-gray-900 shadow-md border border-gray-200/80 dark:bg-gray-800 dark:text-white dark:border-gray-700'
                    : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
                )}
              >
                <Users className={cn('w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]', activeTab === 'clubs' ? 'text-blue-500' : 'text-gray-400')} />
                <span>Clubs</span>
              </button>

              <button
                onClick={() => setActiveTab('cells')}
                className={cn(
                  'flex items-center gap-2 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-lg sm:text-2xl font-black tracking-tight transition-all',
                  activeTab === 'cells'
                    ? 'bg-white text-gray-900 shadow-md border border-gray-200/80 dark:bg-gray-800 dark:text-white dark:border-gray-700'
                    : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
                )}
              >
                <Compass className={cn('w-5 h-5 sm:w-6 sm:h-6 stroke-[2.5]', activeTab === 'cells' ? 'text-purple-500' : 'text-gray-400')} />
                <span>Cells</span>
              </button>
            </div>

            <p className="text-[10.5px] font-bold text-[hsl(var(--muted-foreground))] tracking-wide uppercase pl-1">
              {activeTab === 'clubs' ? 'Discover & Join Campus Clubs' : 'Discover & Join Campus Special Cells'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={activeTab === 'clubs' ? 'Search clubs...' : 'Search cells...'}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border)/0.5)] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
              />
            </div>
            {isAdmin(userRole) && <CreateClubModal defaultType={activeTab === 'cells' ? 'cell' : 'club'} />}
          </div>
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
        </div>
      )}
    </DashboardContainer>
  )
}
