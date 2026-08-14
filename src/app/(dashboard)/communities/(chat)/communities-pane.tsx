'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus, Search, Compass, MessageSquare, Megaphone, Hash, Users, ChevronDown, ChevronRight } from 'lucide-react'
import { joinCommunity } from '@/actions/communities'
import { useState } from 'react'
import { Modal } from '@/components/ui/modal'
import { cn, getInitials } from '@/lib/utils'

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
  const [mySearchQuery, setMySearchQuery] = useState('')
  const [isMySearchOpen, setIsMySearchOpen] = useState(false)
  const [expandedCommunities, setExpandedCommunities] = useState<Record<string, boolean>>({})

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setExpandedCommunities(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const canCreateCommunity = userRole === 'admin' || userRole === 'superadmin' || userRole === 'club_leader' || userRole === 'faculty'

  // Filter lists
  const filteredMy = myCommunities.filter((c: any) => 
    c.name.toLowerCase().includes(mySearchQuery.toLowerCase()) ||
    (c.description && c.description.toLowerCase().includes(mySearchQuery.toLowerCase()))
  )

  const filteredAvailable = availableCommunities.filter((c: any) => 
    c.name.toLowerCase().includes(discoverSearchQuery.toLowerCase()) ||
    (c.description && c.description.toLowerCase().includes(discoverSearchQuery.toLowerCase()))
  )

  return (
    <div className={`shrink-0 flex border-r border-[hsl(var(--border)/0.5)] bg-[hsl(var(--card))] 
      ${isRoot ? 'w-full md:w-[360px]' : 'hidden md:flex w-[320px] lg:w-[360px]'}
    `}>
      {/* CampusDex Communities Left Rail (Desktop) */}
      <div className="hidden lg:flex flex-col items-center py-4 w-16 shrink-0 bg-[hsl(var(--muted)/0.3)] border-r border-[hsl(var(--border)/0.4)] gap-3.5 z-10">
        {/* Main Communities Home Icon */}
        <Link 
          href="/communities" 
          title="All Communities"
          className="relative group shrink-0"
        >
          {isRoot && <div className="absolute -left-[12px] top-2 bottom-2 w-1.5 bg-blue-600 rounded-r-full" />}
          
          <div className={cn(
            "w-11 h-11 flex items-center justify-center transition-all duration-200 shadow-md cursor-pointer rounded-2xl",
            isRoot 
              ? "bg-blue-600 text-white shadow-blue-500/30" 
              : "bg-[hsl(var(--card))] text-[hsl(var(--foreground))] hover:bg-blue-600 hover:text-white hover:rounded-xl"
          )}>
            <MessageSquare className="w-5 h-5 stroke-[2.2]" />
          </div>
        </Link>

        <div className="w-8 h-[1px] bg-[hsl(var(--border)/0.6)] my-1" />

        {/* Joined Communities Icons */}
        <div className="flex-1 flex flex-col items-center gap-3 overflow-y-auto scrollbar-none w-full px-2">
          {myCommunities.map((c: any) => {
            const isActive = pathname.startsWith(`/communities/${c.id}`)
            return (
              <Link
                key={c.id}
                href={`/communities/${c.id}`}
                title={c.name}
                className="relative group shrink-0"
              >
                {isActive && <div className="absolute -left-[12px] top-2 bottom-2 w-1.5 bg-blue-600 rounded-r-full" />}
                <div className={cn(
                  "w-11 h-11 rounded-2xl flex items-center justify-center overflow-hidden transition-all duration-200 shadow-xs font-black text-xs border border-[hsl(var(--border)/0.5)]",
                  isActive 
                    ? "rounded-xl ring-2 ring-blue-500 shadow-md shadow-blue-500/20" 
                    : "hover:rounded-xl hover:ring-2 hover:ring-blue-500/50"
                )}>
                  {c.avatar_url ? (
                    <img src={c.avatar_url} alt={c.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
                      {getInitials(c.name)}
                    </div>
                  )}
                </div>
              </Link>
            )
          })}

          {canCreateCommunity && (
            <Link
              href="/communities/create"
              title="New Community"
              className="w-11 h-11 rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white flex items-center justify-center transition-all duration-200 shrink-0 mt-1 cursor-pointer hover:rounded-xl shadow-xs"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Communities Pane List */}
      <div className="flex-1 flex flex-col min-w-0 bg-[hsl(var(--card))]">
        
        {/* Header */}
        <div className="p-4 border-b border-[hsl(var(--border)/0.5)] space-y-3 bg-gradient-to-b from-blue-500/5 to-transparent">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <h2 className="text-base font-black text-[hsl(var(--foreground))] tracking-tight flex items-center gap-1.5 min-w-0 truncate">
                <span className="truncate">Communities</span>
                <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-extrabold shrink-0">
                  {myCommunities.length}
                </span>
              </h2>
            </div>
            
            <div className="flex items-center gap-1 shrink-0">
              <button 
                onClick={() => {
                  setIsMySearchOpen(!isMySearchOpen)
                  if (isMySearchOpen) setMySearchQuery('')
                }}
                className={cn(
                  "p-2 rounded-xl transition-colors cursor-pointer shrink-0",
                  isMySearchOpen 
                    ? "bg-blue-500/10 text-blue-600 dark:text-blue-400" 
                    : "hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                )}
                title="Search Communities"
              >
                <Search className="w-4 h-4" />
              </button>

              {canCreateCommunity && (
                <Link 
                  href="/communities/create" 
                  className="p-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-sm cursor-pointer shrink-0 flex items-center justify-center"
                  title="Create Community"
                >
                  <Plus className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>

          {/* Search Bar */}
          {isMySearchOpen && (
            <div className="relative flex items-center pt-1 animate-in fade-in duration-150">
              <Search className="absolute left-3.5 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <input 
                type="text" 
                placeholder="Search joined communities..." 
                value={mySearchQuery}
                onChange={(e) => setMySearchQuery(e.target.value)}
                className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] rounded-xl pl-9.5 pr-3 py-2 text-xs font-medium text-[hsl(var(--foreground))] placeholder-[hsl(var(--muted-foreground))] focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
                autoFocus
              />
            </div>
          )}
        </div>

        {/* Communities List Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-5 scrollbar-none">
          
          {/* Parent Community Cards */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider px-2 flex items-center justify-between">
              <span>Your Communities ({filteredMy.length})</span>
            </h3>

            {filteredMy.length === 0 ? (
              <div className="p-6 text-center bg-[hsl(var(--muted)/0.3)] rounded-3xl border border-[hsl(var(--border)/0.4)]">
                <MessageSquare className="w-8 h-8 text-blue-500 mx-auto mb-2 opacity-60" />
                <p className="text-xs text-[hsl(var(--muted-foreground))] font-bold">
                  {mySearchQuery ? 'No matching communities.' : 'You haven’t joined any communities yet.'}
                </p>
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1 font-medium">
                  Explore communities below to start connecting.
                </p>
              </div>
            ) : (
              filteredMy.map((community: any) => {
                const isActive = pathname.startsWith(`/communities/${community.id}`)
                const count = community.community_members?.[0]?.count ?? 1
                const isExpanded = expandedCommunities[community.id] ?? true

                return (
                  <div 
                    key={community.id}
                    className={cn(
                      "rounded-3xl border transition-all overflow-hidden bg-[hsl(var(--card))]",
                      isActive 
                        ? "border-blue-500/40 shadow-sm ring-1 ring-blue-500/20" 
                        : "border-[hsl(var(--border)/0.5)] hover:border-blue-500/30"
                    )}
                  >
                    {/* Community Header Link */}
                    <div className="p-3.5 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-500/5 via-transparent to-transparent">
                      <Link 
                        href={`/communities/${community.id}`}
                        className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer group"
                      >
                        <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden shadow-xs border border-blue-500/20">
                          {community.avatar_url ? (
                            <img src={community.avatar_url} alt={community.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-700 font-black text-sm text-white">
                              {getInitials(community.name)}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h4 className={cn(
                              "font-black text-sm truncate leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors",
                              isActive ? "text-blue-600 dark:text-blue-400" : "text-[hsl(var(--foreground))]"
                            )}>
                              {community.name}
                            </h4>
                          </div>
                          <p className="text-xs text-[hsl(var(--muted-foreground))] truncate font-medium mt-0.5">
                            {community.description || 'Campus Community'}
                          </p>
                        </div>
                      </Link>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
                          {count} {count === 1 ? 'member' : 'members'}
                        </span>
                        <button
                          onClick={(e) => toggleExpand(community.id, e)}
                          className="p-1.5 rounded-xl hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] transition-colors cursor-pointer"
                        >
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Sub-groups Preview (Accordion) */}
                    {isExpanded && (
                      <div className="px-3 pb-3 pt-1 border-t border-[hsl(var(--border)/0.3)] space-y-1.5 bg-[hsl(var(--muted)/0.15)]">
                        <Link
                          href={`/communities/${community.id}`}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold hover:bg-blue-500/10 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                        >
                          <Megaphone className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          <span className="truncate">Announcements & Overview</span>
                          <span className="ml-auto text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-600 text-white">
                            Official
                          </span>
                        </Link>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>

          {/* Discover Communities Section */}
          <div className="space-y-3 pt-3 border-t border-[hsl(var(--border)/0.5)]">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-blue-500" />
                <span>Explore Communities</span>
              </h3>

              {filteredAvailable.length > 3 && (
                <button 
                  onClick={() => setIsViewAllOpen(true)}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  View All
                </button>
              )}
            </div>

            <div className="space-y-2">
              {filteredAvailable.slice(0, 3).map((community: any) => (
                <div 
                  key={community.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[hsl(var(--muted)/0.25)] border border-[hsl(var(--border)/0.4)] hover:bg-[hsl(var(--muted)/0.4)] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-xs border border-[hsl(var(--border)/0.5)]">
                      {community.avatar_url ? (
                        <img src={community.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-bold text-xs bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
                          {getInitials(community.name)}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-bold text-xs text-[hsl(var(--foreground))] truncate">{community.name}</h5>
                      <span className="text-[10px] text-[hsl(var(--muted-foreground))] font-medium">
                        {community.community_members?.[0]?.count ?? 0} members
                      </span>
                    </div>
                  </div>

                  <form action={async () => { await joinCommunity(community.id) }}>
                    <button 
                      type="submit" 
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold transition-colors shadow-xs cursor-pointer ml-2"
                    >
                      Join
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>

      {/* Discover Modal */}
      <Modal 
        isOpen={isViewAllOpen} 
        onClose={() => setIsViewAllOpen(false)} 
        title="Explore Campus Communities"
        maxWidth="max-w-lg"
      >
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {filteredAvailable.map((community: any) => (
            <div 
              key={community.id}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[hsl(var(--muted)/0.25)] border border-[hsl(var(--border)/0.4)] hover:bg-[hsl(var(--muted)/0.5)] transition-all"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl overflow-hidden shrink-0 shadow-xs border border-[hsl(var(--border)/0.5)]">
                  {community.avatar_url ? (
                    <img src={community.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-bold text-sm bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
                      {getInitials(community.name)}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h5 className="font-extrabold text-sm text-[hsl(var(--foreground))] truncate">{community.name}</h5>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] truncate font-medium mt-0.5">
                    {community.description || `${community.community_members?.[0]?.count ?? 0} active members`}
                  </p>
                </div>
              </div>
              
              <form action={async () => {
                await joinCommunity(community.id)
                setIsViewAllOpen(false)
              }}>
                <button type="submit" className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold transition-colors shadow-xs cursor-pointer ml-2">
                  Join
                </button>
              </form>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  )
}
