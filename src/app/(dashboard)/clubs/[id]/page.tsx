'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { fetchClub, joinClub, leaveClub, applyToClub, fetchClubApplications, processApplication, postClubAnnouncement, deleteClubAnnouncement } from '@/actions/clubs'
import { getInitials, formatRelativeTime } from '@/lib/utils'
import { isAdmin } from '@/lib/roles'
import { Users, Calendar, UserPlus, UserMinus, ArrowLeft, Loader2, Check, X, ClipboardList, BarChart3, MessageSquare, Briefcase, Shield, UploadCloud, Globe, Lock, Trash2, BadgeCheck, Info } from 'lucide-react'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { toast } from 'sonner'
import Link from 'next/link'

export default function ClubDetailPage() {
  const params = useParams()
  const router = useRouter()
  const clubId = params.id as string

  const [club, setClub] = useState<any>(null)
  const [isMember, setIsMember] = useState(false)
  const [applicationStatus, setApplicationStatus] = useState<string | null>(null)
  const [members, setMembers] = useState<any[]>([])
  const [events, setEvents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [userClubRole, setUserClubRole] = useState<string | null>(null)
  const [facultyCoordinator, setFacultyCoordinator] = useState<any>(null)

  const [positions, setPositions] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])

  const [activeTab, setActiveTab] = useState<'about' | 'feed' | 'members'>('about')
  const [loadingApps, setLoadingApps] = useState(false)
  const [showApplyModal, setShowApplyModal] = useState(false)
  const [selectedPosition, setSelectedPosition] = useState<any>(null)
  const [applyMessage, setApplyMessage] = useState('')

  // Announcement state
  const [newAnnTitle, setNewAnnTitle] = useState('')
  const [newAnnContent, setNewAnnContent] = useState('')
  const [newAnnVisibility, setNewAnnVisibility] = useState('club')
  const [newAnnFile, setNewAnnFile] = useState<File | null>(null)
  const [isPostingAnn, setIsPostingAnn] = useState(false)

  useEffect(() => {
    async function load() {
      const [result, role] = await Promise.all([
        fetchClub(clubId),
        import('@/actions/auth').then(m => m.getUserRole())
      ])
      if (result.error) {
        router.push('/clubs')
        return
      }
      setClub(result.club)
      setIsMember(result.isMember || false)
      setApplicationStatus(result.applicationStatus || null)
      setMembers(result.members || [])
      setEvents(result.events || [])
      setPositions(result.positions || [])
      setAnnouncements(result.announcements || [])
      setUserId(result.userId || null)
      setUserRole(role)
      setUserClubRole(result.userClubRole || null)
      setFacultyCoordinator(result.facultyCoordinator || null)
      setLoading(false)
    }
    load()
  }, [clubId, router])

  const [analytics, setAnalytics] = useState<any>(null)
  const [loadingAnalytics, setLoadingAnalytics] = useState(false)

  useEffect(() => {
    // Keep for potential future use or remove if not needed
  }, [activeTab, club, clubId, userId, userRole])

  async function handleJoin() {
    // If it's a restricted category, maybe require applying. For now, let's say anyone can Apply, or Join.
    // Let's assume the user has to Apply if they are not the leader.
    setShowApplyModal(true)
  }

  async function handleDirectJoin() {
    setSelectedPosition(null)
    setShowApplyModal(true)
  }

  function handleApplyForPosition(pos: any) {
    setSelectedPosition(pos)
    setShowApplyModal(true)
  }

  async function submitApplication(e: React.FormEvent) {
    e.preventDefault()
    if (!applyMessage.trim()) return
    setActionLoading(true)
    const result = await applyToClub(clubId, applyMessage, selectedPosition?.id)
    if (result.error) {
      toast.error(result.error)
    } else {
      setApplicationStatus('pending')
      setShowApplyModal(false)
      toast.success('Application submitted!')
    }
    setActionLoading(false)
  }

  async function handleLeave() {
    setActionLoading(true)
    const result = await leaveClub(clubId)
    if (result.error) {
      toast.error(result.error)
    } else {
      setIsMember(false)
      setClub((c: any) => c ? { ...c, member_count: c.member_count - 1 } : c)
      toast.success('Left club')
    }
    setActionLoading(false)
  }

  async function handlePostAnnouncement(e: React.FormEvent) {
    e.preventDefault()
    if (!newAnnTitle.trim() || !newAnnContent.trim()) return
    setIsPostingAnn(true)
    
    const formData = new FormData()
    formData.append('clubId', clubId)
    formData.append('title', newAnnTitle)
    formData.append('content', newAnnContent)
    formData.append('visibility', newAnnVisibility)
    if (newAnnFile) {
      formData.append('attachment', newAnnFile)
    }

    const res = await postClubAnnouncement(formData)
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Announcement posted!')
      setNewAnnTitle('')
      setNewAnnContent('')
      setNewAnnVisibility('club')
      setNewAnnFile(null)
      // refresh announcements
      const result = await fetchClub(clubId)
      if (result.announcements) setAnnouncements(result.announcements)
    }
    setIsPostingAnn(false)
  }

  async function handleDeleteAnnouncement(annId: string) {
    if (!window.confirm('Are you sure you want to delete this announcement?')) return
    const res = await deleteClubAnnouncement(annId)
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Announcement deleted!')
      setAnnouncements(prev => prev.filter(a => a.id !== annId))
    }
  }

  // Removed handleApprove and handleReject as they belong to manage page

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="glass rounded-2xl h-48 animate-pulse" />
        <div className="glass rounded-2xl p-6 animate-pulse">
          <div className="w-48 h-6 rounded bg-[hsl(var(--muted))]" />
        </div>
      </div>
    )
  }

  if (!club) return null

  const isLeader = userId === club.leader_id
  const EXEC_ROLES = ['president', 'vice_president', 'head']
  const canManage = isLeader || isAdmin(userRole) || (userClubRole != null && EXEC_ROLES.includes(userClubRole))

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3 animate-fade-in">
        <Link href="/clubs" className="w-10 h-10 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] shadow-sm hover:shadow-md hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--foreground))] transition-all inline-flex items-center justify-center cursor-pointer shrink-0" title="Back to Clubs">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-xl sm:text-2xl font-black tracking-tight">Club Profile</h1>
      </div>

      {/* Banner & Header */}
      <div className="glass rounded-3xl overflow-hidden animate-fade-in border border-[hsl(var(--border)/0.6)] shadow-lg bg-[hsl(var(--card))]">
        <div className="h-32 md:h-48 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 relative w-full overflow-hidden">
          {club.banner_url && (
            <img src={club.banner_url} alt={`${club.name} Banner`} className="w-full h-full object-cover" />
          )}
          <div className="absolute inset-0 bg-black/10" />
        </div>
        <div className="px-6 pb-6 pt-3 relative z-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between -mt-12 md:-mt-16 gap-4">
            <div className="w-20 h-20 md:w-28 md:h-28 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-2xl md:text-3xl font-black border-4 border-[hsl(var(--card))] shadow-xl overflow-hidden shrink-0">
              {club.logo_url ? <img src={club.logo_url} alt={club.name} className="w-full h-full object-cover" /> : getInitials(club.name)}
            </div>
            
            <div className="flex-1 mt-1 md:mt-0">
              <h1 className="text-xl md:text-3xl font-black tracking-tight text-[hsl(var(--foreground))]">{club.name}</h1>
              <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-[hsl(var(--muted-foreground))] mt-1 font-medium">
                <span className="flex items-center gap-1.5 font-bold text-[hsl(var(--foreground))]">
                  <Users className="w-4 h-4 text-blue-500" />
                  {club.member_count} {club.member_count === 1 ? 'member' : 'members'}
                </span>
                {club.category && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[hsl(var(--muted))] text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                    {club.category}
                  </span>
                )}
              </div>
            </div>
            
            {/* Action Buttons */}
            {!isLeader && userRole !== 'admin' && (
              <div className="mt-2 md:mt-0">
                {isMember ? (
                  <button
                    onClick={handleLeave}
                    disabled={actionLoading}
                    className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20"
                  >
                    {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><UserMinus className="w-4 h-4" />Leave Club</>}
                  </button>
                ) : applicationStatus === 'pending' ? (
                  <button disabled className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                    <Loader2 className="w-4 h-4 animate-spin" /> Pending Approval
                  </button>
                ) : (
                  <button
                    onClick={() => setShowApplyModal(true)}
                    disabled={actionLoading}
                    className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white shadow-md cursor-pointer"
                  >
                    {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><UserPlus className="w-4 h-4" />Apply to Join</>}
                  </button>
                )}
              </div>
            )}
            
            {canManage && (
              <div className="mt-2 md:mt-0">
                <Link
                  href={`/clubs/${clubId}/manage`}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white shadow-md cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  Manage Settings
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {/* Tabs */}
        <div className="flex gap-2 p-1 glass rounded-xl animate-fade-in overflow-x-auto">
          <button
            onClick={() => setActiveTab('about')}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'about' ? 'bg-[hsl(var(--background))] shadow-sm font-bold text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`}
          >
            <div className="flex items-center justify-center gap-2">
              <Info className="w-4 h-4" /> About
            </div>
          </button>
          <button
            onClick={() => setActiveTab('feed')}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'feed' ? 'bg-[hsl(var(--background))] shadow-sm font-bold text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`}
          >
            <div className="flex items-center justify-center gap-2">
              <MessageSquare className="w-4 h-4" /> Feed {!(isMember || canManage) && <Lock className="w-3 h-3 text-[hsl(var(--muted-foreground))/0.7]" />}
            </div>
          </button>
          <button
            onClick={() => setActiveTab('members')}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'members' ? 'bg-[hsl(var(--background))] shadow-sm font-bold text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`}
          >
            <div className="flex items-center justify-center gap-2">
              <Users className="w-4 h-4" /> Members ({club.member_count}) {!(isMember || canManage) && <Lock className="w-3 h-3 text-[hsl(var(--muted-foreground))/0.7]" />}
            </div>
          </button>
        </div>

        {/* Tab Content */}
        <div className="animate-fade-in">
          {activeTab === 'about' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Main Content (Span 2) */}
              <div className="lg:col-span-2 space-y-6">
                {/* About Card */}
                <div className="glass rounded-2xl p-6 border border-[hsl(var(--border)/0.5)]">
                  <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
                    <Info className="w-5 h-5 text-blue-500" />
                    About {club.name}
                  </h2>
                  <p className="text-sm leading-relaxed text-[hsl(var(--foreground)/0.9)] whitespace-pre-wrap">
                    {club.description}
                  </p>
                  <div className="mt-6 pt-4 border-t border-[hsl(var(--border)/0.3)] flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                    <Calendar className="w-4 h-4" /> Founded {new Date(club.created_at).getFullYear()}
                  </div>
                </div>

                {/* Open Positions Card */}
                {positions.length > 0 && (
                  <div className="glass rounded-2xl p-6 border border-[hsl(var(--border)/0.5)]">
                    <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                      <Briefcase className="w-5 h-5 text-emerald-500" />
                      Open Positions
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {positions.map((pos: any) => (
                        <div key={pos.id} className="p-4 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] flex flex-col justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-[hsl(var(--foreground))]">{pos.title}</h3>
                            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 mb-4 line-clamp-3">{pos.description}</p>
                          </div>
                          {!isMember && !canManage && applicationStatus !== 'pending' && (
                            <button
                              onClick={() => handleApplyForPosition(pos)}
                              className="w-full py-1.5 rounded-lg text-xs font-semibold gradient-primary text-white hover:shadow-md transition-all"
                            >
                              Apply Now
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Sidebar Column (Span 1) */}
              <div className="space-y-6">
                {/* Leadership Team Card */}
                <div className="glass rounded-2xl p-6 border border-[hsl(var(--border)/0.5)]">
                  <h2 className="text-sm font-semibold text-[hsl(var(--muted-foreground))] mb-4 uppercase tracking-wider">Leadership Team</h2>
                  <div className="space-y-4">
                    {club.profiles && (
                      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.3)]">
                        <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center shrink-0 border border-[hsl(var(--border)/0.5)] overflow-hidden">
                          {club.profiles.avatar_url ? <img src={club.profiles.avatar_url} alt="" className="w-full h-full object-cover" /> : getInitials(club.profiles.full_name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                            {club.profiles.full_name}
                            {club.profiles.is_verified && <VerifiedBadge type={club.profiles.verification_type} iconClassName="w-3.5 h-3.5" />}
                          </p>
                          <p className="text-xs text-amber-500 font-bold">Club President</p>
                        </div>
                      </div>
                    )}

                    {facultyCoordinator && (
                      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.3)]">
                        <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center shrink-0 border border-[hsl(var(--border)/0.5)] overflow-hidden">
                          {facultyCoordinator.avatar_url ? <img src={facultyCoordinator.avatar_url} alt="" className="w-full h-full object-cover" /> : getInitials(facultyCoordinator.full_name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                            {facultyCoordinator.full_name}
                            {facultyCoordinator.is_verified && <VerifiedBadge type={facultyCoordinator.verification_type} iconClassName="w-3.5 h-3.5" />}
                          </p>
                          <p className="text-xs text-blue-400 font-bold">Faculty Coordinator</p>
                        </div>
                      </div>
                    )}

                    {/* Exec members (VP, Head, Coordinator) */}
                    {members
                      .filter((m: any) => ['vice_president', 'head', 'coordinator'].includes(m.role) && m.user_id !== club.leader_id)
                      .map((m: any) => (
                        <div key={m.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.3)]">
                          <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center shrink-0 border border-[hsl(var(--border)/0.5)] overflow-hidden">
                            {m.profiles?.avatar_url ? <img src={m.profiles.avatar_url} alt="" className="w-full h-full object-cover" /> : getInitials(m.profiles?.full_name || 'U')}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                              {m.profiles?.full_name}
                              {m.profiles?.is_verified && <VerifiedBadge type={m.profiles?.verification_type} iconClassName="w-3.5 h-3.5" />}
                            </p>
                            <p className="text-xs text-blue-400 font-bold capitalize">{m.role.replace('_', ' ')}</p>
                          </div>
                        </div>
                      ))
                    }

                    {!club.profiles && !facultyCoordinator && members.filter((m: any) => ['vice_president', 'head', 'coordinator'].includes(m.role)).length === 0 && (
                      <p className="text-xs text-[hsl(var(--muted-foreground))]">Leadership information not available.</p>
                    )}
                  </div>
                </div>

                {/* Upcoming Events Card */}
                {events.length > 0 && (
                  <div className="glass rounded-2xl p-6 border border-[hsl(var(--border)/0.5)]">
                    <h2 className="text-sm font-semibold text-[hsl(var(--muted-foreground))] mb-4 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-blue-500" />
                      Upcoming Events
                    </h2>
                    <div className="space-y-3">
                      {events.map((event: any) => (
                        <Link key={event.id} href={`/events/${event.id}`} className="block p-3 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.6)] transition-colors">
                          <div className="flex justify-between items-start mb-1">
                            <p className="text-xs font-bold leading-tight truncate flex-1">{event.title}</p>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[hsl(var(--background))] capitalize border border-[hsl(var(--border)/0.5)] shrink-0 ml-2">{event.status}</span>
                          </div>
                          <p className="text-[10px] text-[hsl(var(--muted-foreground))]">{new Date(event.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Locked View for non-members */}
          {(activeTab === 'feed' || activeTab === 'members') && !(isMember || canManage) && (
            <div className="glass rounded-3xl p-12 text-center flex flex-col items-center justify-center animate-fade-in border border-[hsl(var(--border)/0.5)]">
              <div className="w-16 h-16 bg-[hsl(var(--muted))] rounded-full flex items-center justify-center mb-4 border border-[hsl(var(--border)/0.5)]">
                <Lock className="w-8 h-8 text-[hsl(var(--muted-foreground))]" />
              </div>
              <h2 className="text-xl font-bold mb-2">Members-Only Content</h2>
              <p className="text-[hsl(var(--muted-foreground))] max-w-md text-sm mb-6">
                You need to be a member of {club.name} to view its internal feed, announcements, and list of members.
              </p>
              {!isLeader && userRole !== 'admin' && applicationStatus !== 'pending' && (
                <button
                  onClick={() => setShowApplyModal(true)}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 gradient-primary text-white shadow-md shadow-[hsl(221_83%_53%/0.2)]"
                >
                  <UserPlus className="w-4 h-4" /> Apply to Join
                </button>
              )}
              {applicationStatus === 'pending' && (
                <div className="text-sm font-medium text-[hsl(var(--muted-foreground))] bg-[hsl(var(--muted)/0.5)] px-4 py-2 rounded-xl border border-[hsl(var(--border)/0.3)]">
                  Application Pending Approval
                </div>
              )}
            </div>
          )}

          {/* Members Tab */}
          {activeTab === 'members' && (isMember || canManage) && (
            <div className="glass rounded-2xl p-5 border border-[hsl(var(--border)/0.5)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {members.map((m: any) => (
                  <Link key={m.id} href={`/profile/${m.profiles?.username || m.profiles?.roll_no}`} className="flex items-center gap-3 p-3 rounded-xl bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.6)] transition-colors border border-[hsl(var(--border)/0.3)] hover:scale-[1.02] transform duration-200">
                    <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-white text-sm font-semibold flex-shrink-0 border border-[hsl(var(--border)/0.5)] overflow-hidden">
                      {m.profiles?.avatar_url ? <img src={m.profiles.avatar_url} alt="" className="w-full h-full rounded-full object-cover" /> : getInitials(m.profiles?.full_name || 'U')}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate flex items-center gap-1.5">
                        {m.profiles?.full_name}
                        {m.profiles?.is_verified && <VerifiedBadge type={m.profiles?.verification_type} iconClassName="w-3.5 h-3.5" />}
                      </p>
                      <p className={`text-[10px] capitalize font-semibold ${m.role === 'president' || m.role === 'leader' ? 'text-amber-500' : m.role === 'member' ? 'text-[hsl(var(--muted-foreground))]' : 'text-blue-400'}`}>
                        {m.role.replace('_', ' ')}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Feed Tab */}
          {activeTab === 'feed' && (isMember || canManage) && (
            <div className="space-y-6 max-w-4xl mx-auto">
              {canManage && (
                <form onSubmit={handlePostAnnouncement} className="glass rounded-2xl p-5 border border-[hsl(var(--border)/0.5)]">
                  <h3 className="font-semibold mb-4 text-sm flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-blue-500" />
                    Create Announcement
                  </h3>
                  <div className="space-y-3">
                    <input 
                      type="text" 
                      placeholder="Announcement Title" 
                      value={newAnnTitle}
                      onChange={e => setNewAnnTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                      required
                    />
                    <textarea 
                      placeholder="What do you want to announce?" 
                      value={newAnnContent}
                      onChange={e => setNewAnnContent(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
                      required
                    />
                    
                    <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between pt-2">
                      <div className="flex items-center gap-3 w-full sm:w-auto">
                        <label className="flex items-center gap-2 cursor-pointer border border-[hsl(var(--border))] px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-[hsl(var(--muted))] transition-colors w-full sm:w-auto justify-center">
                          <UploadCloud className="w-4 h-4 text-blue-500" />
                          {newAnnFile ? newAnnFile.name : 'Attach File'}
                          <input type="file" className="hidden" onChange={e => setNewAnnFile(e.target.files?.[0] || null)} />
                        </label>
                      </div>
                      
                      <div className="flex items-center gap-2 bg-[hsl(var(--muted))] p-1 rounded-lg w-full sm:w-auto">
                        <button 
                          type="button"
                          onClick={() => setNewAnnVisibility('club')}
                          className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${newAnnVisibility === 'club' ? 'bg-[hsl(var(--background))] shadow-sm text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`}
                        >
                          <Lock className="w-3 h-3" /> Club Only
                        </button>
                        <button 
                          type="button"
                          onClick={() => setNewAnnVisibility('both')}
                          className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${newAnnVisibility === 'both' ? 'bg-[hsl(var(--background))] shadow-sm text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'}`}
                        >
                          <Globe className="w-3 h-3" /> Main Feed & Club
                        </button>
                      </div>
                    </div>
                    
                    <button 
                      type="submit" 
                      disabled={isPostingAnn || !newAnnTitle.trim() || !newAnnContent.trim()}
                      className="w-full mt-4 py-2.5 rounded-xl gradient-primary text-white text-sm font-semibold flex justify-center items-center gap-2 shadow-md disabled:opacity-50 hover:shadow-lg transition-all"
                    >
                      {isPostingAnn ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Post Announcement'}
                    </button>
                  </div>
                </form>
              )}
              
              {announcements.length > 0 ? (
                <div className="space-y-4">
                  {announcements.map((ann: any) => {
                    const annClubData = Array.isArray(ann.clubs) ? ann.clubs[0] : ann.clubs;
                    return (
                      <div key={ann.id} className="glass rounded-2xl p-5 relative border border-[hsl(var(--border)/0.5)]">
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-white text-sm font-semibold overflow-hidden border border-[hsl(var(--border)/0.5)] shadow-sm">
                            {annClubData?.logo_url ? <img src={annClubData.logo_url} alt="" className="w-full h-full object-cover" /> : getInitials(annClubData?.name || 'C')}
                          </div>
                          <div>
                            <p className="text-sm font-bold flex items-center gap-1.5">{annClubData?.name || 'Club'} <BadgeCheck className="w-4 h-4 text-blue-500 fill-blue-500 text-white" /></p>
                            <p className="text-[10px] text-[hsl(var(--muted-foreground))]">{formatRelativeTime(ann.created_at)}</p>
                          </div>
                        </div>
                        
                        {canManage && (
                          <button
                            onClick={() => handleDeleteAnnouncement(ann.id)}
                            className="absolute top-5 right-5 p-1.5 text-[hsl(var(--muted-foreground))] hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                            title="Delete Announcement"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <h3 className="font-semibold mb-2">{ann.title}</h3>
                        <p className="text-sm text-[hsl(var(--foreground)/0.9)] whitespace-pre-wrap">{ann.content}</p>
                        
                        {ann.attachment_url && (
                          <div className="mt-4">
                            {ann.attachment_type === 'image' ? (
                              <div className="rounded-xl overflow-hidden border border-[hsl(var(--border)/0.5)]">
                                <img src={ann.attachment_url} alt="Announcement Attachment" className="w-full max-h-[500px] object-cover hover:scale-[1.02] transition-transform duration-300" />
                              </div>
                            ) : (
                              <a href={ann.attachment_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)] text-sm font-medium hover:bg-[hsl(var(--muted))] transition-colors">
                                <ClipboardList className="w-4 h-4 text-blue-500" />
                                View Attached PDF
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="glass rounded-2xl p-12 text-center border border-[hsl(var(--border)/0.5)]">
                  <p className="text-4xl mb-4">📢</p>
                  <p className="text-lg font-medium">No announcements yet</p>
                  <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1">Check back later for updates from the club leaders.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

        {/* Apply Modal */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md glass-strong rounded-2xl p-6 shadow-2xl animate-scale-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Apply to {club.name} {selectedPosition ? `- ${selectedPosition.title}` : ''}</h2>
              <button onClick={() => setShowApplyModal(false)} className="p-1 rounded-lg hover:bg-[hsl(var(--muted))]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submitApplication} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Why do you want to join?</label>
                <textarea
                  value={applyMessage}
                  onChange={(e) => setApplyMessage(e.target.value)}
                  rows={4}
                  required
                  placeholder="Tell the club leaders a bit about yourself..."
                  className="w-full px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))] resize-none"
                />
              </div>
              <button
                type="submit"
                disabled={!applyMessage.trim() || actionLoading}
                className="w-full py-2.5 rounded-xl gradient-primary text-white font-medium text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Submit Application'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
