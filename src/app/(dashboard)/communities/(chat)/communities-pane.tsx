'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus, MoreVertical, Search } from 'lucide-react'
import { joinCommunity } from '@/actions/communities'
import { useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { cn } from '@/lib/utils'

export function CommunitiesPane({ 
  myCommunities, 
  availableCommunities,
  userRole
}: { 
  myCommunities: any[], 
  availableCommunities: any[],
  userRole?: string
}) {
  const pathname = usePathname()
  const isRoot = pathname === '/communities'
  const [isViewAllOpen, setIsViewAllOpen] = useState(false)
  const [discoverSearchQuery, setDiscoverSearchQuery] = useState('')
  const [isDiscoverSearchOpen, setIsDiscoverSearchOpen] = useState(false)
  const [mySearchQuery, setMySearchQuery] = useState('')
  const [isMySearchOpen, setIsMySearchOpen] = useState(false)

  // Generate a predictable background color based on string
  const getColors = (str: string) => {
    const colors = [
      'bg-blue-500/20 text-blue-500',
      'bg-emerald-500/20 text-emerald-500',
      'bg-indigo-500/20 text-indigo-500',
      'bg-orange-500/20 text-orange-500',
      'bg-purple-500/20 text-purple-500',
      'bg-pink-500/20 text-pink-500',
      'bg-rose-500/20 text-rose-500',
      'bg-teal-500/20 text-teal-500'
    ];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  }

  // Filter joined communities
  const filteredMy = myCommunities.filter((c: any) => 
    c.name.toLowerCase().includes(mySearchQuery.toLowerCase()) ||
    (c.description && c.description.toLowerCase().includes(mySearchQuery.toLowerCase()))
  )

  // Filter discoverable communities
  const filteredAvailable = availableCommunities.filter((c: any) => 
    c.name.toLowerCase().includes(discoverSearchQuery.toLowerCase()) ||
    (c.description && c.description.toLowerCase().includes(discoverSearchQuery.toLowerCase()))
  )

  return (
    <div className={`w-full md:w-[320px] shrink-0 flex flex-col border-r border-[hsl(var(--border)/0.5)] bg-[hsl(var(--background))] 
      ${isRoot ? 'flex' : 'hidden md:flex'}
    `}>
      <div className="flex-1 overflow-y-auto px-3 py-6 space-y-8 no-scrollbar">
        
        {/* My Communities Section */}
        <div>
          <div className="flex items-center justify-between mb-3 px-2">
            <h2 className="text-[hsl(var(--foreground))] font-bold text-[15px]">My Communities</h2>
            <div className="flex items-center gap-1">
              <button 
                onClick={() => {
                  setIsMySearchOpen(!isMySearchOpen)
                  if (isMySearchOpen) setMySearchQuery('')
                }}
                className={cn(
                  "p-1.5 rounded-lg transition-colors",
                  isMySearchOpen 
                    ? "bg-primary/10 text-primary hover:bg-primary/20" 
                    : "hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                )}
                title="Search my communities"
              >
                <Search className="w-4 h-4" />
              </button>
              {userRole !== 'student' && (
                <Link href="/communities/create" className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] transition-colors">
                  <Plus className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>

          {isMySearchOpen && (
            <div className="px-2 mb-3.5 animate-fade-in">
              <div className="relative flex items-center">
                <Search className="absolute left-3 w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
                <input 
                  type="text" 
                  placeholder="Search joined communities..." 
                  value={mySearchQuery}
                  onChange={(e) => setMySearchQuery(e.target.value)}
                  className="w-full bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.5)] rounded-xl pl-9 pr-3 py-2 text-xs text-[hsl(var(--foreground))] placeholder-[hsl(var(--muted-foreground))] focus:outline-none focus:border-primary/50 transition-colors"
                  autoFocus
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            {filteredMy.length === 0 ? (
              <div className="text-center p-6 bg-[hsl(var(--muted)/0.3)] rounded-2xl border border-[hsl(var(--border)/0.5)]">
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {mySearchQuery ? 'No matching joined communities.' : "You haven't joined any communities."}
                </p>
              </div>
            ) : (
              filteredMy.map((community: any) => {
                const colorClass = getColors(community.name)
                const isActive = pathname.startsWith(`/communities/${community.id}`)
                
                return (
                  <Link 
                    key={community.id}
                    href={`/communities/${community.id}`}
                    className={`flex items-center justify-between p-2.5 rounded-2xl transition-colors group ${
                      isActive ? 'bg-[hsl(var(--muted))]' : 'hover:bg-[hsl(var(--muted)/0.5)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 ${community.avatar_url ? 'bg-[hsl(var(--muted))]' : colorClass}`}>
                        {community.avatar_url ? (
                          <img src={community.avatar_url} alt="" className="w-full h-full object-cover rounded-[16px]" />
                        ) : (
                          <span className="font-bold text-base">{community.name.substring(0, 2).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-[hsl(var(--foreground))] text-[14px] truncate">{community.name}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                            {community.community_members[0].count} members
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                )
              })
            )}
          </div>
        </div>

        {/* Discover Communities Section */}
        <div>
          <div className="flex items-center justify-between mb-3 px-2">
            <h2 className="text-[hsl(var(--foreground))] font-bold text-[15px]">Discover Communities</h2>
            <button 
              onClick={() => {
                setIsDiscoverSearchOpen(!isDiscoverSearchOpen)
                if (isDiscoverSearchOpen) setDiscoverSearchQuery('')
              }}
              className={cn(
                "p-1.5 rounded-lg transition-colors",
                isDiscoverSearchOpen 
                  ? "bg-primary/10 text-primary hover:bg-primary/20" 
                  : "hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
              )}
              title="Search discoverable communities"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>

          {isDiscoverSearchOpen && (
            <div className="px-2 mb-3.5 animate-fade-in">
              <div className="relative flex items-center">
                <Search className="absolute left-3 w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
                <input 
                  type="text" 
                  placeholder="Search communities..." 
                  value={discoverSearchQuery}
                  onChange={(e) => setDiscoverSearchQuery(e.target.value)}
                  className="w-full bg-[hsl(var(--muted)/0.35)] border border-[hsl(var(--border)/0.5)] rounded-xl pl-9 pr-3 py-2 text-xs text-[hsl(var(--foreground))] placeholder-[hsl(var(--muted-foreground))] focus:outline-none focus:border-primary/50 transition-colors"
                  autoFocus
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            {filteredAvailable.length === 0 ? (
              <div className="text-center p-6 bg-[hsl(var(--muted)/0.3)] rounded-2xl border border-[hsl(var(--border)/0.5)]">
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {discoverSearchQuery ? 'No matching communities found.' : 'No new communities available.'}
                </p>
              </div>
            ) : (
              filteredAvailable.slice(0, 8).map((community: any) => {
                const colorClass = getColors(community.id)
                return (
                  <div 
                    key={community.id}
                    className="flex items-center justify-between p-2.5 rounded-2xl hover:bg-[hsl(var(--muted)/0.5)] transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 ${community.avatar_url ? 'bg-[hsl(var(--muted))]' : colorClass}`}>
                        {community.avatar_url ? (
                          <img src={community.avatar_url} alt="" className="w-full h-full object-cover rounded-[16px]" />
                        ) : (
                          <span className="font-bold text-base">{community.name.substring(0, 2).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-bold text-[hsl(var(--foreground))] text-[14px] truncate">{community.name}</span>
                        <span className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                          {community.community_members[0].count} members
                        </span>
                      </div>
                    </div>
                    
                    <form action={async () => {
                      await joinCommunity(community.id)
                    }}>
                      <button type="submit" className="bg-[hsl(var(--muted))] hover:bg-primary/20 text-[hsl(var(--foreground))] hover:text-primary px-4 py-1.5 rounded-xl font-bold text-xs transition-colors shrink-0 ml-2">
                        Join
                      </button>
                    </form>
                  </div>
                )
              })
            )}
          </div>
          {filteredAvailable.length > 8 && (
            <button 
              onClick={() => setIsViewAllOpen(true)}
              className="w-full mt-4 bg-[hsl(var(--muted)/0.5)] hover:bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] py-2.5 rounded-xl text-sm font-bold transition-colors"
            >
              View All
            </button>
          )}
        </div>

      </div>

      <Modal 
        isOpen={isViewAllOpen} 
        onClose={() => setIsViewAllOpen(false)} 
        title="Discover Communities"
        maxWidth="max-w-lg"
      >
        <div className="flex flex-col gap-3 max-h-[60vh] overflow-y-auto pr-1">
          {filteredAvailable.map((community: any) => {
            const colorClass = getColors(community.id)
            return (
              <div 
                key={community.id}
                className="flex items-center justify-between p-3 rounded-2xl bg-[hsl(var(--muted)/0.25)] border border-[hsl(var(--border)/0.3)] hover:bg-[hsl(var(--muted)/0.5)] transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 ${community.avatar_url ? 'bg-[hsl(var(--muted))]' : colorClass}`}>
                    {community.avatar_url ? (
                      <img src={community.avatar_url} alt="" className="w-full h-full object-cover rounded-[16px]" />
                    ) : (
                      <span className="font-bold text-base">{community.name.substring(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-bold text-[hsl(var(--foreground))] text-[15px] truncate">{community.name}</span>
                    <span className="text-[12px] text-[hsl(var(--muted-foreground))] truncate">
                      {community.community_members?.[0]?.count || 0} members
                    </span>
                  </div>
                </div>
                
                <form action={async () => {
                  await joinCommunity(community.id)
                  setIsViewAllOpen(false)
                }}>
                  <button type="submit" className="bg-[hsl(var(--muted))] hover:bg-primary/20 text-[hsl(var(--foreground))] hover:text-primary px-4 py-1.5 rounded-xl font-bold text-xs transition-colors shrink-0 ml-2 shadow-sm">
                    Join
                  </button>
                </form>
              </div>
            )
          })}
        </div>
      </Modal>
    </div>
  )
}
