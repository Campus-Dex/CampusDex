'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Plus, Search, Compass, MessageSquare, Sparkles } from 'lucide-react'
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
  const [isDiscoverSearchOpen, setIsDiscoverSearchOpen] = useState(false)
  const [mySearchQuery, setMySearchQuery] = useState('')
  const [isMySearchOpen, setIsMySearchOpen] = useState(false)

  // Color generator for initial fallbacks
  const getColors = (str: string) => {
    const colors = [
      'bg-blue-500 text-white',
      'bg-emerald-500 text-white',
      'bg-indigo-500 text-white',
      'bg-purple-500 text-white',
      'bg-pink-500 text-white',
      'bg-amber-500 text-white'
    ]
    let hash = 0
    for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash)
    return colors[Math.abs(hash) % colors.length]
  }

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
      {/* Discord Left Server Rail (Desktop) */}
      <div className="hidden lg:flex flex-col items-center py-4 w-16 shrink-0 bg-[hsl(var(--muted)/0.3)] border-r border-[hsl(var(--border)/0.4)] gap-3 z-10">
        {/* Main Communities Home Icon */}
        <Link 
          href="/communities" 
          title="All Communities"
          className="relative group shrink-0"
        >
          {/* Active Left Indicator Bar */}
          {isRoot && <div className="absolute -left-[10px] top-2 bottom-2 w-1.5 bg-[hsl(var(--foreground))] rounded-r-full" />}
          
          <div className={cn(
            "w-11 h-11 flex items-center justify-center transition-all duration-200 shadow-sm cursor-pointer",
            isRoot 
              ? "bg-blue-600 text-white rounded-xl shadow-blue-500/30" 
              : "bg-[hsl(var(--card))] text-[hsl(var(--foreground))] hover:bg-blue-600 hover:text-white rounded-2xl hover:rounded-xl"
          )}>
            <MessageSquare className="w-5 h-5" />
          </div>
        </Link>

        <div className="w-8 h-[1px] bg-[hsl(var(--border)/0.6)] my-1" />

        {/* Joined Server Icons */}
        <div className="flex-1 flex flex-col items-center gap-2.5 overflow-y-auto scrollbar-none w-full px-2">
          {myCommunities.map((c: any) => {
            const isActive = pathname.startsWith(`/communities/${c.id}`)
            return (
              <Link
                key={c.id}
                href={`/communities/${c.id}`}
                title={c.name}
                className="relative group shrink-0"
              >
                {isActive && <div className="absolute -left-[10px] top-2 bottom-2 w-1.5 bg-[hsl(var(--foreground))] rounded-r-full" />}
                <div className={cn(
                  "w-11 h-11 rounded-2xl flex items-center justify-center overflow-hidden transition-all duration-200 shadow-sm font-black text-sm",
                  isActive 
                    ? "rounded-xl ring-2 ring-blue-500 shadow-md" 
                    : "hover:rounded-xl hover:ring-2 hover:ring-blue-500/50"
                )}>
                  {c.avatar_url ? (
                    <img src={c.avatar_url} alt={c.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className={cn("w-full h-full flex items-center justify-center", getColors(c.name))}>
                      {getInitials(c.name)}
                    </div>
                  )}
                </div>
              </Link>
            )
          })}

          {userRole !== 'student' && (
            <Link
              href="/communities/create"
              title="Create Community"
              className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white flex items-center justify-center transition-all duration-200 shrink-0 mt-1 cursor-pointer hover:rounded-xl"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Conversation & Channels List Pane */}
      <div className="flex-1 flex flex-col min-w-0 bg-[hsl(var(--card))]">
        {/* Header */}
        <div className="p-4 border-b border-[hsl(var(--border)/0.5)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-[hsl(var(--foreground))] tracking-tight flex items-center gap-2">
              <span>Communities</span>
              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold">
                {myCommunities.length}
              </span>
            </h2>
            
            <div className="flex items-center gap-1.5">
              <button 
                onClick={() => {
                  setIsMySearchOpen(!isMySearchOpen)
                  if (isMySearchOpen) setMySearchQuery('')
                }}
                className={cn(
                  "p-2 rounded-xl transition-colors cursor-pointer",
                  isMySearchOpen 
                    ? "bg-blue-500/10 text-blue-600 dark:text-blue-400" 
                    : "hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                )}
                title="Search Communities"
              >
                <Search className="w-4 h-4" />
              </button>

              {userRole !== 'student' && (
                <Link 
                  href="/communities/create" 
                  className="p-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                  title="Create Community"
                >
                  <Plus className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>

          {/* Search Box */}
          {isMySearchOpen && (
            <div className="relative flex items-center animate-fade-in pt-1">
              <Search className="absolute left-3.5 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <input 
                type="text" 
                placeholder="Search joined communities..." 
                value={mySearchQuery}
                onChange={(e) => setMySearchQuery(e.target.value)}
                className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] rounded-xl pl-9.5 pr-3 py-2 text-xs font-medium text-[hsl(var(--foreground))] placeholder-[hsl(var(--muted-foreground))] focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                autoFocus
              />
            </div>
          )}
        </div>

        {/* List Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-6 scrollbar-none">
          {/* Joined Communities */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider px-2">
              Joined Groups ({filteredMy.length})
            </h3>

            {filteredMy.length === 0 ? (
              <div className="p-5 text-center bg-[hsl(var(--muted)/0.3)] rounded-2xl border border-[hsl(var(--border)/0.4)]">
                <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">
                  {mySearchQuery ? 'No matching communities.' : 'No communities joined yet.'}
                </p>
              </div>
            ) : (
              filteredMy.map((community: any) => {
                const isActive = pathname.startsWith(`/communities/${community.id}`)
                const count = community.community_members?.[0]?.count ?? 1

                return (
                  <Link 
                    key={community.id}
                    href={`/communities/${community.id}`}
                    className={cn(
                      "flex items-center gap-3.5 p-3 rounded-2xl transition-all group border cursor-pointer",
                      isActive 
                        ? "bg-blue-500/10 border-blue-500/30 shadow-sm" 
                        : "border-transparent hover:bg-[hsl(var(--muted)/0.5)]"
                    )}
                  >
                    <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden shadow-sm border border-[hsl(var(--border)/0.5)]">
                      {community.avatar_url ? (
                        <img src={community.avatar_url} alt={community.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className={cn("w-full h-full flex items-center justify-center font-black text-sm", getColors(community.name))}>
                          {getInitials(community.name)}
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h4 className={cn(
                          "font-extrabold text-sm truncate leading-snug",
                          isActive ? "text-blue-600 dark:text-blue-400" : "text-[hsl(var(--foreground))]"
                        )}>
                          {community.name}
                        </h4>
                        <span className="text-[10px] font-bold text-[hsl(var(--muted-foreground))] shrink-0 ml-1">
                          {count} {count === 1 ? 'member' : 'members'}
                        </span>
                      </div>
                      <p className="text-xs text-[hsl(var(--muted-foreground))] truncate font-medium mt-0.5">
                        {community.description || 'Welcome to this community!'}
                      </p>
                    </div>
                  </Link>
                )
              })
            )}
          </div>

          {/* Discover Section */}
          <div className="space-y-2 pt-2 border-t border-[hsl(var(--border)/0.4)]">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-purple-500" />
                <span>Discover</span>
              </h3>

              {filteredAvailable.length > 5 && (
                <button 
                  onClick={() => setIsViewAllOpen(true)}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  View All
                </button>
              )}
            </div>

            <div className="space-y-2">
              {filteredAvailable.slice(0, 5).map((community: any) => (
                <div 
                  key={community.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[hsl(var(--muted)/0.2)] border border-[hsl(var(--border)/0.4)] hover:bg-[hsl(var(--muted)/0.4)] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-sm border border-[hsl(var(--border)/0.5)]">
                      {community.avatar_url ? (
                        <img src={community.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className={cn("w-full h-full flex items-center justify-center font-bold text-xs", getColors(community.name))}>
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
                      className="px-3 py-1 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-xs font-extrabold transition-colors shadow-sm cursor-pointer ml-2"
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
        title="Explore Communities"
        maxWidth="max-w-lg"
      >
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {filteredAvailable.map((community: any) => (
            <div 
              key={community.id}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[hsl(var(--muted)/0.25)] border border-[hsl(var(--border)/0.4)] hover:bg-[hsl(var(--muted)/0.5)] transition-all"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl overflow-hidden shrink-0 shadow-sm border border-[hsl(var(--border)/0.5)]">
                  {community.avatar_url ? (
                    <img src={community.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className={cn("w-full h-full flex items-center justify-center font-bold text-sm", getColors(community.name))}>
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
                <button type="submit" className="px-4 py-1.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-xs font-extrabold transition-colors shadow-sm cursor-pointer ml-2">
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
