'use client'

import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { sendMessage } from '@/actions/communities'
import Link from 'next/link'
import { Plus, Smile, Send, Paperclip, Hash, Users, X, ChevronLeft, MoreVertical, Search, Crown, CheckCheck, Megaphone, Shield, Lock } from 'lucide-react'
import { cn, getInitials } from '@/lib/utils'

export function ChatInterface({ 
  channelId, 
  initialMessages, 
  currentUser,
  channel,
  members
}: { 
  channelId: string, 
  initialMessages: any[], 
  currentUser: any,
  channel: any,
  members: any[]
}) {
  const [messages, setMessages] = useState<any[]>(initialMessages)
  const [input, setInput] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [showMembers, setShowMembers] = useState(false)
  const [showEmojis, setShowEmojis] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [attachments, setAttachments] = useState<{name: string, url: string, type: string}[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const supabase = createClient()

  const emojis = ['👍', '❤️', '😂', '🔥', '🎉', '🙌', '👀', '✨', '💯', '🚀', '📢', '✅']

  const currentUserMember = members.find(m => m.profiles?.id === currentUser?.id || m.user_id === currentUser?.id)
  const isSystemAdmin = currentUser?.role === 'admin' || currentUser?.role === 'superadmin' || currentUserMember?.profiles?.role === 'admin' || currentUserMember?.profiles?.role === 'superadmin'
  const isUserAdmin = isSystemAdmin || currentUserMember?.role === 'admin' || currentUserMember?.role === 'owner'
  const isAnnouncement = channel.channel_type === 'announcement'
  const canPost = !isAnnouncement || isUserAdmin

  useEffect(() => {
    setIsMounted(true)
  }, [])

  // Auto Scroll
  useEffect(() => {
    if (scrollRef.current && !showMembers) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, showMembers])

  // Real-time subscription
  useEffect(() => {
    const channelSub = supabase
      .channel(`chat_${channelId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'community_messages',
          filter: `channel_id=eq.${channelId}`
        },
        async (payload) => {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id, full_name, avatar_url, role')
            .eq('id', payload.new.user_id)
            .single()

          const newMessage: any = {
            ...payload.new,
            profiles: profile
          }

          setMessages(prev => {
            if (prev.find((m: any) => m.id === newMessage.id)) return prev
            return [...prev, newMessage]
          })
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channelSub)
    }
  }, [channelId, supabase])

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploading(true)
    try {
      const authRes = await fetch('/api/imagekit-auth')
      if (!authRes.ok) throw new Error('Failed to authenticate upload')
      const authParams = await authRes.json()

      const formData = new FormData()
      formData.append('file', file)
      formData.append('fileName', file.name)
      formData.append('folder', '/CampusDex/gallery')
      formData.append('publicKey', authParams.publicKey)
      formData.append('signature', authParams.signature)
      formData.append('expire', String(authParams.expire))
      formData.append('token', authParams.token)
      formData.append('useUniqueFileName', 'true')

      const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
        method: 'POST',
        body: formData,
      })

      if (!uploadRes.ok) throw new Error('Upload failed')
      const uploadData = await uploadRes.json()

      setAttachments(prev => [...prev, { name: file.name, url: uploadData.url, type: file.type }])
    } catch (error: unknown) {
      console.error('Error uploading file:', error)
      alert('Failed to upload file. ' + (error instanceof Error ? error.message : 'Unknown error'))
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if ((!input.trim() && attachments.length === 0) || isSending || !canPost) return
    
    setIsSending(true)
    const content = input
    const currentAttachments = attachments.map(a => a.url)
    
    setInput('')
    setAttachments([])
    
    const res = await sendMessage(channelId, content, currentAttachments)
    if (!res.success) {
      console.error(res.error)
      setInput(content)
    }
    
    setIsSending(false)
  }

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const getRoleColor = (role: string, name: string) => {
    if (role === 'admin' || role === 'owner') return 'text-blue-600 dark:text-blue-400 font-black'
    if (role === 'moderator') return 'text-indigo-500 font-bold'
    
    const colors = ['text-pink-500', 'text-purple-500', 'text-indigo-500', 'text-sky-500', 'text-amber-500']
    let hash = 0
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash)
    }
    return colors[Math.abs(hash) % colors.length]
  }

  // --- Members Sidebar Pane ---
  const owners = members.filter(m => m.role === 'owner')
  const moderators = members.filter(m => m.role === 'admin' || m.role === 'moderator')
  const others = members.filter(m => m.role !== 'owner' && m.role !== 'admin' && m.role !== 'moderator')

  const membersPane = showMembers && (
    <div className="w-full xl:w-[320px] shrink-0 flex flex-col min-w-0 bg-[hsl(var(--card))] animate-in fade-in duration-200 border-l border-[hsl(var(--border)/0.5)]">
      <div className="h-16 px-4 flex items-center shrink-0 border-b border-[hsl(var(--border)/0.5)] bg-gradient-to-r from-blue-500/5 to-transparent">
        <button onClick={() => setShowMembers(false)} className="p-2 -ml-2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors xl:hidden cursor-pointer">
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h2 className="font-extrabold text-[hsl(var(--foreground))] text-base ml-2 flex-1 text-center pr-8 xl:text-left xl:pr-0 xl:ml-0 flex items-center gap-2">
          <Users className="w-4 h-4 text-blue-500" />
          <span>Members ({members.length})</span>
        </h2>
        <button onClick={() => setShowMembers(false)} className="hidden xl:block p-1.5 ml-auto text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors rounded-lg hover:bg-[hsl(var(--muted))] cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-4 space-y-5 scrollbar-none">
        {owners.length > 0 && (
          <div>
            <h3 className="text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] px-4 mb-2 uppercase tracking-wider">
              Community Owner
            </h3>
            {owners.map(m => (
              <div key={m.profiles?.id} className="flex items-center gap-3 px-4 py-2 hover:bg-[hsl(var(--muted)/0.4)] cursor-pointer">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white shrink-0 flex items-center justify-center font-bold text-xs overflow-hidden shadow-xs">
                  {m.profiles?.avatar_url ? (
                    <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    getInitials(m.profiles?.full_name || 'Owner')
                  )}
                </div>
                <div className="flex-1 flex flex-col min-w-0">
                  <span className="font-extrabold text-xs text-blue-600 dark:text-blue-400 flex items-center gap-1 truncate">
                    {m.profiles?.full_name} <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                  </span>
                  <span className="text-[10px] text-[hsl(var(--muted-foreground))] font-medium">Creator</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {moderators.length > 0 && (
          <div>
            <h3 className="text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] px-4 mb-2 uppercase tracking-wider">
              Admins ({moderators.length})
            </h3>
            {moderators.map(m => (
              <div key={m.profiles?.id} className="flex items-center gap-3 px-4 py-2 hover:bg-[hsl(var(--muted)/0.4)] cursor-pointer">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white shrink-0 flex items-center justify-center font-bold text-xs overflow-hidden shadow-xs">
                  {m.profiles?.avatar_url ? (
                    <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    getInitials(m.profiles?.full_name || 'Admin')
                  )}
                </div>
                <div className="flex-1 flex flex-col min-w-0">
                  <span className="font-bold text-xs text-[hsl(var(--foreground))] truncate">{m.profiles?.full_name}</span>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-extrabold">Community Admin</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {others.length > 0 && (
          <div>
            <h3 className="text-[11px] font-extrabold text-[hsl(var(--muted-foreground))] px-4 mb-2 uppercase tracking-wider">
              Members ({others.length})
            </h3>
            {others.map(m => (
              <div key={m.profiles?.id} className="flex items-center gap-3 px-4 py-2 hover:bg-[hsl(var(--muted)/0.4)] cursor-pointer">
                <div className="w-9 h-9 rounded-xl bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] shrink-0 flex items-center justify-center font-bold text-xs overflow-hidden">
                  {m.profiles?.avatar_url ? (
                    <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    getInitials(m.profiles?.full_name || 'Member')
                  )}
                </div>
                <div className="flex-1 flex flex-col min-w-0">
                  <span className="font-medium text-xs text-[hsl(var(--foreground))] truncate">{m.profiles?.full_name}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Main Campus Chat Canvas */}
      <div className={`flex-1 flex-col min-w-0 bg-[hsl(var(--background))] relative ${showMembers ? 'hidden xl:flex' : 'flex'}`}>
        
        {/* CampusDex Subtle Mesh Dot Pattern */}
        <div className="absolute inset-0 opacity-20 dark:opacity-10 bg-[radial-gradient(hsl(var(--primary)/0.25)_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none z-0" />

        {/* Chat Header Bar */}
        <div className="h-16 px-4 flex items-center justify-between shrink-0 border-b border-[hsl(var(--border)/0.5)] z-10 bg-[hsl(var(--card))/0.9] backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <Link href={`/communities/${channel.community_id}`} className="md:hidden p-1.5 -ml-2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            
            <div className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm font-bold",
              isAnnouncement ? "bg-blue-600" : "bg-indigo-600"
            )}>
              {isAnnouncement ? <Megaphone className="w-5 h-5" /> : <Hash className="w-5 h-5" />}
            </div>

            <div className="flex flex-col min-w-0">
              <h3 className="font-extrabold text-[hsl(var(--foreground))] text-base leading-tight truncate flex items-center gap-1.5">
                <span>{channel.name}</span>
                {isAnnouncement && (
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    Announcements
                  </span>
                )}
              </h3>
              <span className="text-xs text-[hsl(var(--muted-foreground))] truncate font-medium">
                {isAnnouncement ? 'Only community admins can post' : `${members.length} members`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 z-10">
            <button 
              onClick={() => setShowMembers(!showMembers)} 
              className={cn(
                "p-2 rounded-xl transition-colors cursor-pointer",
                showMembers ? "bg-blue-500/10 text-blue-600 dark:text-blue-400" : "text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
              )}
              title="Members"
            >
              <Users className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 sm:px-6 py-6 space-y-4 z-10 relative scrollbar-none">
          
          {/* Welcome Card */}
          <div className="max-w-md mx-auto bg-blue-500/10 border border-blue-500/30 rounded-3xl p-4 text-center shadow-xs">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto mb-2 shadow-sm">
              {isAnnouncement ? <Megaphone className="w-5 h-5" /> : <Hash className="w-5 h-5" />}
            </div>
            <h4 className="font-extrabold text-sm text-[hsl(var(--foreground))]">
              {isAnnouncement ? `Welcome to ${channel.name}` : `Sub-group: ${channel.name}`}
            </h4>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 font-medium leading-relaxed">
              {isAnnouncement 
                ? 'Official announcements and updates from community admins are posted here.'
                : 'This is the start of messages in this sub-group.'
              }
            </p>
          </div>

          {/* Messages Feed */}
          {messages.map((msg, idx) => {
            const isMe = currentUser?.id && msg.user_id === currentUser.id
            const memberProfile = msg.profiles || {}
            const isMsgAdmin = memberProfile.role === 'admin' || memberProfile.role === 'owner'

            return (
              <div 
                key={msg.id || idx} 
                className={cn(
                  "flex flex-col group transition-all",
                  isMe ? "items-end" : "items-start"
                )}
              >
                {/* Speech Bubble */}
                <div 
                  className={cn(
                    "max-w-[85%] sm:max-w-[70%] p-3.5 shadow-xs relative transition-all",
                    isMe 
                      ? "bg-blue-600 text-white rounded-2xl rounded-tr-xs shadow-md shadow-blue-500/15" 
                      : "bg-[hsl(var(--card))] text-[hsl(var(--foreground))] border border-[hsl(var(--border)/0.6)] rounded-2xl rounded-tl-xs"
                  )}
                >
                  {/* Sender Header for Received Messages */}
                  {!isMe && (
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className={cn("text-xs font-black hover:underline cursor-pointer", getRoleColor(memberProfile.role, memberProfile.full_name || 'Member'))}>
                        {memberProfile.full_name || 'Member'}
                      </span>
                      {isMsgAdmin && (
                        <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 uppercase">
                          Admin
                        </span>
                      )}
                    </div>
                  )}

                  {/* Message Body */}
                  {msg.content && (
                    <div className={cn(
                      "text-[14px] leading-relaxed whitespace-pre-wrap break-words font-medium",
                      isMe ? "text-white" : "text-[hsl(var(--foreground))]"
                    )}>
                      {msg.content}
                    </div>
                  )}

                  {/* Attachments */}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="flex flex-col gap-2 mt-2">
                      {msg.attachments.map((url: string, i: number) => {
                        const isImage = url.match(/\.(jpeg|jpg|gif|png|webp)$/i)
                        if (isImage) {
                          return <img key={i} src={url} alt="attachment" className="max-w-xs rounded-xl border border-white/20 object-cover cursor-pointer shadow-xs" />
                        }
                        return (
                          <a key={i} href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 bg-black/10 p-2.5 rounded-xl border border-white/20 w-max">
                            <Paperclip className="w-4 h-4 shrink-0" />
                            <span className="text-xs font-bold underline truncate max-w-[180px]">{url.split('/').pop()}</span>
                          </a>
                        )
                      })}
                    </div>
                  )}

                  {/* Timestamp & Read Status */}
                  <div className={cn(
                    "flex items-center justify-end gap-1 mt-1 text-[10px] font-bold",
                    isMe ? "text-blue-100" : "text-[hsl(var(--muted-foreground))]"
                  )}>
                    <span>{isMounted ? formatTime(msg.created_at) : ''}</span>
                    {isMe && <CheckCheck className="w-3.5 h-3.5 text-blue-200" />}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Campus Input Bar */}
        <div className="px-3 sm:px-5 pb-4 pt-2 shrink-0 bg-[hsl(var(--card))] border-t border-[hsl(var(--border)/0.5)] z-10 relative">
          
          {!canPost ? (
            <div className="py-3 px-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center flex items-center justify-center gap-2">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                Only community admins can send messages in this announcement group.
              </span>
            </div>
          ) : (
            <>
              {/* Attachment Thumbnails */}
              {attachments.length > 0 && (
                <div className="flex gap-2 flex-wrap mb-2">
                  {attachments.map((file, i) => (
                    <div key={i} className="flex items-center gap-2 bg-[hsl(var(--muted))] rounded-xl p-1.5 pr-3">
                      <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                        <Paperclip className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-medium truncate max-w-[120px]">{file.name}</span>
                      <button onClick={() => setAttachments(prev => prev.filter((_, idx) => idx !== i))} className="text-[hsl(var(--muted-foreground))] hover:text-destructive cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleSubmit} className="bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] rounded-3xl flex items-center px-2 py-1.5 shadow-xs focus-within:ring-2 focus-within:ring-blue-500/30 transition-all">
                <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
                
                <button 
                  type="button" 
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2 rounded-full text-[hsl(var(--muted-foreground))] hover:bg-blue-500/10 hover:text-blue-600 transition-colors shrink-0 cursor-pointer"
                  title="Attach file"
                >
                  <Plus className="w-5 h-5" />
                </button>
                
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={`Type a message in #${channel.name}...`}
                  className="flex-1 bg-transparent border-none text-[hsl(var(--foreground))] placeholder:text-[hsl(var(--muted-foreground))] focus:outline-none px-3 text-sm font-medium"
                />
                
                <div className="flex items-center gap-1 shrink-0">
                  <button 
                    type="button" 
                    onClick={() => setShowEmojis(!showEmojis)}
                    className="p-2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors cursor-pointer"
                  >
                    <Smile className="w-5 h-5" />
                  </button>
                  
                  <button 
                    type="submit" 
                    disabled={(!input.trim() && attachments.length === 0) || isSending || isUploading}
                    className="w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center transition-colors disabled:opacity-50 shadow-md shadow-blue-600/20 cursor-pointer"
                  >
                    <Send className="w-4 h-4 translate-x-[1px]" />
                  </button>
                </div>
              </form>

              {/* Emoji Picker Popover */}
              {showEmojis && (
                <div className="absolute bottom-16 right-6 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl p-3 shadow-xl grid grid-cols-6 gap-2 animate-in fade-in slide-in-from-bottom-2 z-30">
                  {emojis.map(e => (
                    <button key={e} type="button" onClick={() => setInput(prev => prev + e)} className="w-9 h-9 text-xl hover:bg-[hsl(var(--muted))] rounded-xl flex items-center justify-center transition-colors cursor-pointer">
                      {e}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      
      {/* Members Drawer Side Pane */}
      {membersPane}
    </div>
  )
}
