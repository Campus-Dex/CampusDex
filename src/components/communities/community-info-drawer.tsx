'use client'

import { useState } from 'react'
import Link from 'next/link'
import { X, Search, Shield, Megaphone, Hash, Plus, Users, LogOut, Settings, Crown, ChevronRight, MessageSquare } from 'lucide-react'
import { cn, getInitials } from '@/lib/utils'
import { CreateChannelModal } from '@/app/(dashboard)/communities/(chat)/[communityId]/community-modals'

export function CommunityInfoDrawer({
  community,
  channels,
  members,
  isAdmin,
  isOpen,
  onClose
}: {
  community: any
  channels: any[]
  members: any[]
  isAdmin: boolean
  isOpen: boolean
  onClose: () => void
}) {
  const [searchQuery, setSearchQuery] = useState('')

  if (!isOpen) return null

  const announcementChannel = channels.find(c => c.channel_type === 'announcement')
  const subGroups = channels.filter(c => c.channel_type === 'text')
  const voiceRooms = channels.filter(c => c.channel_type === 'voice')

  const filteredMembers = members.filter(m => 
    m.profiles?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.profiles?.email?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const owners = filteredMembers.filter(m => m.role === 'owner')
  const admins = filteredMembers.filter(m => m.role === 'admin' || m.role === 'moderator')
  const regularMembers = filteredMembers.filter(m => m.role !== 'owner' && m.role !== 'admin' && m.role !== 'moderator')

  const memberCount = community.community_members?.[0]?.count ?? members.length ?? 0

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      {/* Click outside backdrop */}
      <div className="flex-1" onClick={onClose} />

      {/* Drawer Body */}
      <div className="w-full max-w-md bg-[hsl(var(--background))] h-full flex flex-col shadow-2xl border-l border-[hsl(var(--border)/0.5)] overflow-hidden animate-in slide-in-from-right duration-300">
        
        {/* Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-[hsl(var(--border)/0.5)] bg-[hsl(var(--card))] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <MessageSquare className="w-4 h-4" />
            </div>
            <h2 className="font-extrabold text-base text-[hsl(var(--foreground))]">Community Info</h2>
          </div>
          <button 
            onClick={onClose}
            className="p-2 rounded-full hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Content Scrollable */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6 scrollbar-none">
          
          {/* Community Card Header */}
          <div className="flex flex-col items-center text-center p-5 rounded-3xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] shadow-xs relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-16 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 opacity-90" />

            <div className="w-20 h-20 rounded-2xl bg-[hsl(var(--card))] p-1 shadow-lg relative z-10 mt-4 border-2 border-[hsl(var(--card))]">
              {community.avatar_url ? (
                <img src={community.avatar_url} alt="" className="w-full h-full object-cover rounded-xl" />
              ) : (
                <div className="w-full h-full rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center font-black text-2xl text-white">
                  {getInitials(community.name)}
                </div>
              )}
            </div>

            <h3 className="font-black text-xl text-[hsl(var(--foreground))] mt-3 tracking-tight">
              {community.name}
            </h3>

            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 font-medium max-w-xs">
              {community.description || 'Welcome to this Campus Community! Connect, collaborate, and stay updated.'}
            </p>

            <div className="flex items-center gap-2 mt-4 px-3 py-1.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold text-xs">
              <Users className="w-3.5 h-3.5" />
              <span>{memberCount} {memberCount === 1 ? 'Member' : 'Members'}</span>
              <span>•</span>
              <span className="capitalize">{!community.is_private ? 'Public' : 'Private'}</span>
            </div>

            {isAdmin && (
              <Link 
                href={`/communities/${community.id}/settings`}
                onClick={onClose}
                className="mt-4 w-full py-2.5 rounded-2xl bg-[hsl(var(--muted)/0.5)] hover:bg-blue-600 hover:text-white transition-all text-xs font-bold flex items-center justify-center gap-2 cursor-pointer border border-[hsl(var(--border)/0.5)]"
              >
                <Settings className="w-4 h-4" />
                <span>Community Settings</span>
              </Link>
            )}
          </div>

          {/* Announcement Channel Card */}
          {announcementChannel && (
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider px-1">
                Announcement Group
              </h4>
              <Link
                href={`/communities/${community.id}/${announcementChannel.id}`}
                onClick={onClose}
                className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/20 transition-all cursor-pointer group"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-600/20">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h5 className="font-extrabold text-sm text-blue-950 dark:text-blue-200 truncate">
                      {announcementChannel.name}
                    </h5>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-600 text-white">
                      Admins Only
                    </span>
                  </div>
                  <p className="text-xs text-blue-800/80 dark:text-blue-400 truncate font-medium mt-0.5">
                    Official community updates & announcements
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          )}

          {/* Sub-groups Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider flex items-center gap-2">
                <span>Sub-groups</span>
                <span className="px-2 py-0.5 rounded-full bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] text-[10px] font-bold">
                  {subGroups.length}
                </span>
              </h4>
              {isAdmin && (
                <div onClick={onClose}>
                  <CreateChannelModal communityId={community.id} />
                </div>
              )}
            </div>

            <div className="space-y-2">
              {subGroups.map(group => (
                <Link
                  key={group.id}
                  href={`/communities/${community.id}/${group.id}`}
                  onClick={onClose}
                  className="flex items-center gap-3.5 p-3 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] hover:border-blue-500/40 hover:bg-[hsl(var(--muted)/0.4)] transition-all cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Hash className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h5 className="font-bold text-sm text-[hsl(var(--foreground))] truncate">
                      {group.name}
                    </h5>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] truncate font-medium">
                      Topic sub-group
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                </Link>
              ))}

              {subGroups.length === 0 && (
                <div className="p-4 rounded-2xl bg-[hsl(var(--muted)/0.2)] text-center border border-[hsl(var(--border)/0.4)]">
                  <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">No sub-groups created yet.</p>
                </div>
              )}
            </div>
          </div>

          {/* Voice Rooms */}
          {voiceRooms.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider px-1">
                Voice Rooms
              </h4>
              <div className="space-y-2">
                {voiceRooms.map(room => (
                  <div key={room.id} className="flex items-center gap-3 p-3 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)]">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h5 className="font-bold text-sm text-[hsl(var(--foreground))] truncate">{room.name}</h5>
                      <span className="text-[10px] font-bold text-blue-500">Live Voice</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Participants Search & List */}
          <div className="space-y-3 pt-2 border-t border-[hsl(var(--border)/0.5)]">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-extrabold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">
                Members ({members.length})
              </h4>
            </div>

            <div className="relative flex items-center">
              <Search className="absolute left-3.5 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <input
                type="text"
                placeholder="Search members..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.8)] rounded-xl pl-9.5 pr-3 py-2 text-xs font-medium text-[hsl(var(--foreground))] placeholder-[hsl(var(--muted-foreground))] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1 scrollbar-none">
              {/* Owners & Admins */}
              {owners.map(m => (
                <div key={m.profiles?.id} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[hsl(var(--muted)/0.4)] transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-xs">
                      {m.profiles?.avatar_url ? (
                        <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(m.profiles?.full_name || 'Owner')
                      )}
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-extrabold text-xs text-[hsl(var(--foreground))] truncate flex items-center gap-1">
                        <span>{m.profiles?.full_name || 'Community Owner'}</span>
                        <Crown className="w-3 h-3 text-amber-500" />
                      </h5>
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">Community Creator</span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold">
                    Owner
                  </span>
                </div>
              ))}

              {admins.map(m => (
                <div key={m.profiles?.id} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[hsl(var(--muted)/0.4)] transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-xs">
                      {m.profiles?.avatar_url ? (
                        <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(m.profiles?.full_name || 'Admin')
                      )}
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-bold text-xs text-[hsl(var(--foreground))] truncate">
                        {m.profiles?.full_name || 'Admin'}
                      </h5>
                      <span className="text-[10px] text-[hsl(var(--muted-foreground))] font-medium">Community Admin</span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px] font-extrabold">
                    Admin
                  </span>
                </div>
              ))}

              {regularMembers.map(m => (
                <div key={m.profiles?.id} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-[hsl(var(--muted)/0.4)] transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                      {m.profiles?.avatar_url ? (
                        <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(m.profiles?.full_name || 'Member')
                      )}
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-medium text-xs text-[hsl(var(--foreground))] truncate">
                        {m.profiles?.full_name || 'Member'}
                      </h5>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}
