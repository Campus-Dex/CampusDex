'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Hash, Volume2, ChevronLeft, Settings, Info, Megaphone, Plus, MessageSquare, Users } from 'lucide-react'
import { CommunitySettingsModal, CreateChannelModal } from './community-modals'
import { CommunityInfoDrawer } from '@/components/communities/community-info-drawer'
import { cn, getInitials } from '@/lib/utils'

export function ClientLayout({ 
  community, 
  channels, 
  members,
  isAdmin, 
  children 
}: { 
  community: any
  channels: any[]
  members: any[]
  isAdmin: boolean
  children: React.ReactNode 
}) {
  const pathname = usePathname()
  const isRoot = pathname === `/communities/${community.id}`
  const [isInfoOpen, setIsInfoOpen] = useState(false)

  // Categorize channels
  const infoChannels = channels.filter(c => c.channel_type === 'announcement')
  const textChannels = channels.filter(c => c.channel_type === 'text')
  const voiceChannels = channels.filter(c => c.channel_type === 'voice')

  const memberCount = community.community_members?.[0]?.count ?? members.length ?? 0

  return (
    <div className="flex-1 flex overflow-hidden relative">
      <div className="flex-1 flex w-full relative">
        
        {/* Left Pane: Campus Community Sub-groups & Channels */}
        <div className={`shrink-0 flex-col border-r border-[hsl(var(--border)/0.5)] bg-[hsl(var(--card))] 
          ${isRoot ? 'flex w-full md:w-[320px]' : 'hidden md:flex w-[320px]'}
        `}>

          {/* Community Header Card */}
          <div className="p-4 border-b border-[hsl(var(--border)/0.5)] flex items-center justify-between shrink-0 relative bg-gradient-to-r from-blue-500/10 via-transparent to-transparent">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Link href="/communities" className="md:hidden p-1.5 -ml-1 rounded-full hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] transition-colors shrink-0">
                <ChevronLeft className="w-5 h-5" />
              </Link>

              <div 
                onClick={() => setIsInfoOpen(true)}
                className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20 cursor-pointer overflow-hidden border border-blue-500/30 group"
              >
                {community.avatar_url ? (
                  <img src={community.avatar_url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                ) : (
                  <span className="font-black text-white text-base">{getInitials(community.name)}</span>
                )}
              </div>
              
              <div 
                onClick={() => setIsInfoOpen(true)}
                className="flex flex-col min-w-0 flex-1 cursor-pointer pr-1"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 
                    className="font-black text-[hsl(var(--foreground))] text-base leading-tight truncate hover:text-blue-600 dark:hover:text-blue-400 transition-colors" 
                    title={community.name}
                  >
                    {community.name}
                  </h2>
                </div>
                <p 
                  className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 truncate font-medium flex items-center gap-1"
                >
                  <Users className="w-3 h-3 text-blue-500" />
                  <span>{memberCount} {memberCount === 1 ? 'member' : 'members'}</span>
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-1 shrink-0">
              <button 
                onClick={() => setIsInfoOpen(true)}
                className="p-2 rounded-xl text-[hsl(var(--muted-foreground))] hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                title="Community Info"
              >
                <Info className="w-4 h-4" />
              </button>

              {isAdmin && (
                <Link 
                  href={`/communities/${community.id}/settings`}
                  className="p-2 rounded-xl text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] transition-colors shrink-0 flex items-center justify-center"
                  title="Community Settings"
                >
                  <Settings className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>

          {/* Sub-groups & Channels Scroll Area */}
          <div className="flex-1 overflow-y-auto py-4 px-3 space-y-5 scrollbar-none">
            
            {/* Announcement Category */}
            {infoChannels.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] mb-1.5 px-3 tracking-wider uppercase flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5 text-blue-500" />
                  <span>Announcement Group</span>
                </h3>
                <div className="space-y-1">
                  {infoChannels.map(channel => {
                    const isActive = pathname === `/communities/${community.id}/${channel.id}`
                    return (
                      <Link 
                        key={channel.id} 
                        href={`/communities/${community.id}/${channel.id}`}
                        className={cn(
                          "flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all text-xs font-extrabold cursor-pointer border",
                          isActive 
                            ? "bg-blue-600 text-white shadow-md shadow-blue-500/20 border-blue-500" 
                            : "bg-blue-500/5 text-blue-950 dark:text-blue-300 border-blue-500/20 hover:bg-blue-500/15"
                        )}
                      >
                        <Megaphone className="w-4 h-4 shrink-0 opacity-90" />
                        <span className="truncate flex-1">{channel.name}</span>
                        <span className="text-[10px] uppercase font-extrabold px-1.5 py-0.5 rounded bg-blue-700/80 text-white">
                          Admins
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Sub-groups / Text Channels Category */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between mb-1 px-3">
                <h3 className="text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] tracking-wider uppercase flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Sub-groups</span>
                </h3>
                {isAdmin && <CreateChannelModal communityId={community.id} />}
              </div>
              
              <div className="space-y-1">
                {textChannels.map(channel => {
                  const isActive = pathname === `/communities/${community.id}/${channel.id}`
                  return (
                    <Link 
                      key={channel.id} 
                      href={`/communities/${community.id}/${channel.id}`}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all text-xs font-bold cursor-pointer border",
                        isActive 
                          ? "bg-blue-600 text-white shadow-md shadow-blue-500/20 border-blue-500" 
                          : "border-transparent text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted)/0.6)] hover:text-[hsl(var(--foreground))]"
                      )}
                    >
                      <div className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-bold text-xs",
                        isActive ? "bg-blue-700 text-white" : "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
                      )}>
                        #
                      </div>
                      <span className="truncate">{channel.name}</span>
                    </Link>
                  )
                })}

                {textChannels.length === 0 && (
                  <div className="px-3 py-3 text-xs font-medium text-[hsl(var(--muted-foreground))] bg-[hsl(var(--muted)/0.2)] rounded-2xl text-center border border-[hsl(var(--border)/0.4)]">
                    No sub-groups created yet.
                  </div>
                )}
              </div>
            </div>

            {/* Voice Rooms Category */}
            {voiceChannels.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] mb-1 px-3 tracking-wider uppercase flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-blue-500" />
                  <span>Voice Rooms</span>
                </h3>
                <div className="space-y-1">
                  {voiceChannels.map(channel => (
                    <button 
                      key={channel.id} 
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all text-xs font-bold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted)/0.6)] hover:text-[hsl(var(--foreground))] cursor-pointer border border-transparent"
                    >
                      <Volume2 className="w-4 h-4 shrink-0 text-blue-500" />
                      <span className="truncate">{channel.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

          </div>

        </div>

        {/* Right Pane: Chat Window */}
        <div className={`flex-1 flex-col min-w-0 bg-[hsl(var(--background))] relative
          ${isRoot ? 'hidden md:flex' : 'flex'}
        `}>
          {children}
        </div>

      </div>

      {/* Community Info Drawer */}
      <CommunityInfoDrawer 
        community={community}
        channels={channels}
        members={members}
        isAdmin={isAdmin}
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
      />
    </div>
  )
}
