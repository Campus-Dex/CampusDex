'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { fetchClub, fetchClubApplications, processApplication, fetchClubAnnouncements, postClubAnnouncement, fetchClubPositions, createClubPosition, deleteClubPosition, promoteClubMember, fetchClubAnalytics, removeClubMember, deleteClubAnnouncement, updateClubBranding, fetchClubEvents } from '@/actions/clubs'
import { getInitials, formatRelativeTime, cn } from '@/lib/utils'
import { ArrowLeft, Loader2, Users, ClipboardList, MessageSquare, Shield, Check, X, Briefcase, BarChart3, Trash2, Settings, Image as ImageIcon, Calendar, Zap } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import { isAdmin } from '@/lib/roles'
import { EventCard } from '@/components/events/event-card'

import { createClient } from '@/lib/supabase/client'

export default function ManageClubPage() {
  const params = useParams()
  const router = useRouter()
  const clubId = params.id as string

  const [club, setClub] = useState<any>(null)
  const [members, setMembers] = useState<any[]>([])
  const [applications, setApplications] = useState<any[]>([])
  const [positions, setPositions] = useState<any[]>([])
  const [events, setEvents] = useState<any[]>([])
  const [analytics, setAnalytics] = useState<any>(null)
  const [facultyList, setFacultyList] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<'members' | 'applications' | 'positions' | 'events' | 'analytics' | 'settings'>('applications')
  const [mobileShowContent, setMobileShowContent] = useState(false)

  // Form states
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [attachment, setAttachment] = useState<File | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    async function load() {
      const [result, role] = await Promise.all([
        fetchClub(clubId),
        import('@/actions/auth').then(m => m.getUserRole())
      ])

      if (result.error || !result.club) {
        router.push('/clubs')
        return
      }
      
      // Ensure only leader, exec roles (president/VP/head/head_coordinator), or admin can access
      const EXEC_ROLES = ['president', 'vice_president', 'head', 'head_coordinator']
      const isExecMember = result.userClubRole != null && EXEC_ROLES.includes(result.userClubRole)
      if (result.club.leader_id !== result.userId && role !== 'admin' && !isExecMember) {
        toast.error("Unauthorized")
        router.push(`/clubs/${clubId}`)
        return
      }

      setClub(result.club)
      setMembers(result.members || [])
      setUserId(result.userId || null)
      setUserRole(role)
      
      // Fetch everything else
      const supabase = createClient()
      const [apps, pos, evs, stats, facultiesRes] = await Promise.all([
        fetchClubApplications(clubId),
        fetchClubPositions(clubId),
        fetchClubEvents(clubId),
        fetchClubAnalytics(clubId),
        supabase.from('profiles').select('id, full_name, email, role, department').in('role', ['faculty', 'admin'])
      ])

      setApplications(apps.applications || [])
      setPositions(pos.positions || [])
      setEvents(evs.events || [])
      setAnalytics(stats.analytics || null)
      setFacultyList(facultiesRes.data || [])
      
      setLoading(false)
    }
    load()
  }, [clubId, router])

  async function handleApprove(appId: string) {
    const res = await processApplication(appId, 'approved')
    if (res.error) toast.error(res.error)
    else {
      setApplications(prev => prev.filter(a => a.id !== appId))
      toast.success('Application approved')
    }
  }

  async function handleReject(appId: string) {
    const res = await processApplication(appId, 'rejected')
    if (res.error) toast.error(res.error)
    else {
      setApplications(prev => prev.filter(a => a.id !== appId))
      toast.success('Application rejected')
    }
  }

  async function handleCreatePosition(e: React.FormEvent) {
    e.preventDefault()
    if (!title || !content) return
    setActionLoading(true)
    const res = await createClubPosition(clubId, title, content) // reusing title/content state for simplicity
    if (res.error) toast.error(res.error)
    else {
      toast.success('Position created!')
      setTitle('')
      setContent('')
      const pos = await fetchClubPositions(clubId)
      setPositions(pos.positions || [])
    }
    setActionLoading(false)
  }

  async function handleDeletePosition(positionId: string) {
    if (!confirm('Are you sure you want to delete this position?')) return
    const res = await deleteClubPosition(positionId)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Position deleted')
      setPositions(prev => prev.filter(p => p.id !== positionId))
    }
  }

  async function handlePromote(targetUserId: string, newRole: string) {
    const res = await promoteClubMember(clubId, targetUserId, newRole)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Role updated!')
      setMembers(prev => prev.map(m => m.user_id === targetUserId ? { ...m, role: newRole } : m))
    }
  }

  async function handleRemove(targetUserId: string) {
    if (!confirm('Are you sure you want to remove this member?')) return
    const res = await removeClubMember(clubId, targetUserId)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Member removed')
      setMembers(prev => prev.filter(m => m.user_id !== targetUserId))
    }
  }

  async function handleUpdateBranding(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setActionLoading(true)
    const formData = new FormData(e.currentTarget)
    const res = await updateClubBranding(clubId, formData)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Club branding updated successfully!')
      const updated = await fetchClub(clubId)
      if (updated.club) setClub(updated.club)
    }
    setActionLoading(false)
  }

  if (loading) return <div className="max-w-4xl mx-auto"><div className="glass rounded-2xl h-64 animate-pulse" /></div>

  return (
    <div className="max-w-5xl mx-auto space-y-6 w-full min-w-0">
      <div className="flex items-center justify-between min-w-0 w-full">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button 
            onClick={() => {
              if (mobileShowContent) setMobileShowContent(false)
              else router.push(`/clubs/${clubId}`)
            }} 
            className="w-10 h-10 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] shadow-sm hover:shadow-md hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--foreground))] transition-all inline-flex items-center justify-center cursor-pointer shrink-0"
            title={mobileShowContent ? "Back to Menu" : "Back to Club Details"}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-2xl font-black tracking-tight break-words line-clamp-2 leading-tight">Manage {club.name}</h1>
            <p className="text-[hsl(var(--muted-foreground))] text-xs sm:text-sm font-medium truncate">Recruitment, Feed, and Leadership</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Sidebar Navigation */}
        <div className={cn("w-full md:w-64 space-y-2", mobileShowContent ? "hidden md:block" : "block")}>
          <button onClick={() => { setActiveTab('applications'); setMobileShowContent(true); }} className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all", activeTab === 'applications' ? 'gradient-primary text-white shadow-md' : 'glass hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))]')}>
            <ClipboardList className="w-4 h-4" /> Applications {applications.length > 0 && <span className="ml-auto bg-white/20 px-2 py-0.5 rounded-full text-xs">{applications.length}</span>}
          </button>
          <button onClick={() => { setActiveTab('positions'); setMobileShowContent(true); }} className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all", activeTab === 'positions' ? 'gradient-primary text-white shadow-md' : 'glass hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))]')}>
            <Briefcase className="w-4 h-4" /> Open Positions
          </button>
          <button onClick={() => { setActiveTab('events'); setMobileShowContent(true); }} className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all", activeTab === 'events' ? 'gradient-primary text-white shadow-md' : 'glass hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))]')}>
            <Calendar className="w-4 h-4" /> Organized Events
          </button>
          <button onClick={() => { setActiveTab('members'); setMobileShowContent(true); }} className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all", activeTab === 'members' ? 'gradient-primary text-white shadow-md' : 'glass hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))]')}>
            <Shield className="w-4 h-4" /> Leadership & Roles
          </button>
          <button onClick={() => { setActiveTab('analytics'); setMobileShowContent(true); }} className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all", activeTab === 'analytics' ? 'gradient-primary text-white shadow-md' : 'glass hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))]')}>
            <BarChart3 className="w-4 h-4" /> Analytics
          </button>
          <button onClick={() => { setActiveTab('settings'); setMobileShowContent(true); }} className={cn("w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all", activeTab === 'settings' ? 'gradient-primary text-white shadow-md' : 'glass hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))]')}>
            <Settings className="w-4 h-4" /> Settings
          </button>
        </div>

        {/* Content Area */}
        <div className={cn("flex-1 space-y-6 animate-fade-in min-w-0 w-full", mobileShowContent ? "block" : "hidden md:block")}>
          
          {/* Settings / Branding */}
          {activeTab === 'settings' && (
            <div className="glass rounded-3xl p-6 sm:p-8 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm">
              <div className="mb-6 pb-4 border-b border-[hsl(var(--border)/0.4)]">
                <h2 className="text-xl font-extrabold text-[hsl(var(--foreground))]">Club Settings</h2>
                <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] mt-1 font-medium">Update your club's tagline, description, and logo avatar.</p>
              </div>

              <form onSubmit={handleUpdateBranding} className="space-y-6">
                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-[hsl(var(--foreground))]">Club Tagline</label>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">A short, catchy one-line description shown on your club's preview card.</p>
                  <input 
                    type="text"
                    name="tagline" 
                    defaultValue={club.tagline || ''}
                    placeholder="e.g. Coding enthusiasts building the future"
                    className="w-full px-4 py-2.5 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all text-sm font-medium"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-[hsl(var(--foreground))]">Club Description</label>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">Write a brief overview of your club's mission, goals, and activities.</p>
                  <textarea 
                    name="description" 
                    rows={4}
                    defaultValue={club.description || ''}
                    placeholder="Tell students what your club is about..."
                    className="w-full px-4 py-3 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all text-sm font-medium resize-none"
                  />
                </div>

                {isAdmin(userRole) && (
                  <div className="space-y-1.5">
                    <label className="block text-sm font-bold text-[hsl(var(--foreground))]">Faculty Coordinator <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full ml-1.5 border border-blue-500/20">Admin Only</span></label>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">Assign or update the faculty member supervising this club.</p>
                    <select 
                      name="faculty_coordinator_id" 
                      defaultValue={club.faculty_coordinator_id || ''}
                      className="w-full px-4 py-2.5 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.8)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all text-sm font-medium"
                    >
                      <option value="">No Faculty Coordinator assigned</option>
                      {facultyList.map(f => (
                        <option key={f.id} value={f.id}>{f.full_name} ({f.role === 'admin' ? 'Admin' : (f.department || 'Faculty')})</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="pt-4 border-t border-[hsl(var(--border)/0.4)] space-y-3">
                  <div>
                    <label className="block text-sm font-bold text-[hsl(var(--foreground))]">Club Avatar</label>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium">This logo will be displayed on the club list and header.</p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 bg-[hsl(var(--muted)/0.3)] p-4 rounded-2xl border border-[hsl(var(--border)/0.5)] min-w-0 overflow-hidden">
                    <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center overflow-hidden shrink-0 shadow-sm border border-[hsl(var(--border)/0.5)]">
                      {club.logo_url ? <img src={club.logo_url} alt="" className="w-full h-full object-cover" /> : <Users className="w-8 h-8 text-white/50" />}
                    </div>
                    <div className="flex-1 min-w-0 w-full overflow-hidden">
                      <input
                        type="file"
                        name="avatar"
                        accept="image/*"
                        className="w-full max-w-full text-xs text-[hsl(var(--muted-foreground))] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-blue-500/10 file:text-blue-600 dark:file:text-blue-400 hover:file:bg-blue-500/20 file:transition-colors file:cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[hsl(var(--border)/0.4)] flex justify-end">
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-6 py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-extrabold transition-all flex items-center gap-2 shadow-md hover:shadow-lg cursor-pointer"
                  >
                    {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                    Save Settings
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'events' && (
            <div className="glass rounded-2xl p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-lg font-semibold">Organized Events</h2>
                  <p className="text-sm text-[hsl(var(--muted-foreground))]">Manage and track events hosted by your club.</p>
                </div>
                <Link href="/events" className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors">
                  Create New Event
                </Link>
              </div>
              
              {events.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {events.map((event, i) => (
                    <EventCard key={event.id} event={event} index={i} />
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 border-2 border-dashed border-[hsl(var(--border)/0.5)] rounded-2xl">
                  <Calendar className="w-12 h-12 text-[hsl(var(--muted-foreground))] mx-auto mb-3 opacity-50" />
                  <h3 className="text-lg font-semibold">No events yet</h3>
                  <p className="text-[hsl(var(--muted-foreground))] text-sm mt-1 max-w-sm mx-auto">
                    This club hasn't organized any events yet. Click the button above to create your first event!
                  </p>
                </div>
              )}
            </div>
          )}
          
          {activeTab === 'applications' && (
            <div className="glass rounded-2xl p-6">
              <h2 className="text-lg font-semibold mb-6">Pending Applications</h2>
              {applications.length > 0 ? (
                <div className="space-y-4">
                  {applications.map((app: any) => (
                    <div key={app.id} className="p-5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-white text-sm font-semibold flex-shrink-0">
                            {app.profiles?.avatar_url ? <img src={app.profiles.avatar_url} alt="" className="w-full h-full rounded-full object-cover" /> : getInitials(app.profiles?.full_name || 'U')}
                          </div>
                          <div>
                            <Link href={`/profile/${app.profiles?.username || app.profiles?.roll_no || app.profiles?.id}`} className="font-medium hover:underline text-blue-400">{app.profiles?.full_name}</Link>
                            <p className="text-xs text-[hsl(var(--muted-foreground))]">{formatRelativeTime(app.created_at)}</p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => handleApprove(app.id)} className="px-3 py-1.5 bg-green-500/10 text-green-500 hover:bg-green-500/20 rounded-lg text-sm font-medium transition-colors">Approve</button>
                          <button onClick={() => handleReject(app.id)} className="px-3 py-1.5 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-lg text-sm font-medium transition-colors">Reject</button>
                        </div>
                      </div>
                      {app.position_id && (
                        <p className="mt-3 text-sm font-medium text-amber-500">Applied for Position ID: {app.position_id}</p>
                      )}
                      {app.message && (
                        <div className="mt-3 p-3 bg-[hsl(var(--background))] rounded-lg border border-[hsl(var(--border)/0.5)]">
                          <p className="text-sm">"{app.message}"</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[hsl(var(--muted-foreground))]">No pending applications right now.</p>
              )}
            </div>
          )}

          {activeTab === 'positions' && (
            <div className="space-y-6">
              <div className="glass rounded-2xl p-6">
                <h2 className="text-lg font-semibold mb-4">Create Open Position</h2>
                <form onSubmit={handleCreatePosition} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Position Title</label>
                    <input value={title} onChange={e => setTitle(e.target.value)} required placeholder="e.g. Treasurer, Marketing Lead" className="w-full px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-[hsl(var(--muted-foreground))]">Description & Requirements</label>
                    <textarea value={content} onChange={e => setContent(e.target.value)} required rows={3} placeholder="What are the responsibilities?" className="w-full px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))] resize-none" />
                  </div>
                  <button type="submit" disabled={actionLoading} className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors">
                    {actionLoading ? 'Creating...' : 'Post Position'}
                  </button>
                </form>
              </div>

              <div className="glass rounded-2xl p-6">
                <h2 className="text-lg font-semibold mb-4">Active Positions</h2>
                <div className="space-y-3">
                  {positions.map(p => (
                    <div key={p.id} className="p-4 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border)/0.5)] flex justify-between items-center group">
                      <div>
                        <p className="font-semibold">{p.title}</p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))]">{p.description}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs px-2 py-1 rounded-full bg-green-500/10 text-green-500 font-medium">Open</span>
                        <button
                          onClick={() => handleDeletePosition(p.id)}
                          className="p-1.5 text-[hsl(var(--muted-foreground))] hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                          title="Delete Position"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'members' && (
            <div className="glass rounded-2xl p-6">
              <h2 className="text-lg font-semibold mb-4">Manage Roles</h2>
              <p className="text-sm text-[hsl(var(--muted-foreground))] mb-6">
                Promote members to leadership positions. Note: Only system administrators can change or remove a Club Leader.
              </p>
              
              <div className="space-y-3">
                {members.map((m: any) => {
                  const isCell = (club as any)?.type === 'cell' || club?.category?.toLowerCase() === 'cell' || club?.name?.toLowerCase().includes('cell')
                  const isTargetLeader = m.role === 'leader' || m.user_id === club?.leader_id || m.profiles?.role === 'club_leader'
                  const callerIsAdmin = isAdmin(userRole)
                  const isSelf = m.user_id === userId

                  return (
                    <div key={m.id} className="flex items-center justify-between p-3 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
                          {getInitials(m.profiles?.full_name || 'U')}
                        </div>
                        <div>
                          <p className="text-sm font-medium">{m.profiles?.full_name}</p>
                          {isTargetLeader && (
                            <span className="text-[10px] text-purple-400 font-medium">{isCell ? 'Head Coordinator' : 'Club Leader'}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {isTargetLeader && !callerIsAdmin ? (
                          <span className="text-xs px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 font-medium flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5" /> {isCell ? 'Head Coordinator' : 'Club Leader'} (Admin Only)
                          </span>
                        ) : isSelf && !callerIsAdmin ? (
                          <span className="text-xs px-2 py-1 rounded-full bg-amber-500/10 text-amber-500 font-medium capitalize">
                            {m.role === 'head_coordinator' ? 'Head Coordinator' : (m.role || 'member').replace('_', ' ')} (You)
                          </span>
                        ) : (
                          <>
                            <select
                              value={m.role}
                              onChange={(e) => handlePromote(m.user_id, e.target.value)}
                              className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-lg text-xs py-1.5 px-2 focus:outline-none focus:ring-1 focus:ring-blue-500 capitalize"
                            >
                              <option value="member">Member</option>
                              <option value="core_team">Core Team</option>
                              <option value="treasurer">Treasurer</option>
                              <option value="secretary">Secretary</option>
                              <option value="vice_president">Vice President</option>
                              <option value="president">President</option>
                              {(isCell || m.role === 'head_coordinator') && (
                                <option value="head_coordinator">Head Coordinator</option>
                              )}
                              {callerIsAdmin && <option value="leader">{isCell ? 'Head Coordinator' : 'Club Leader'}</option>}
                            </select>
                            <button
                              onClick={() => handleRemove(m.user_id)}
                              className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                              title="Remove Member"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {activeTab === 'analytics' && analytics && (
            <div className="space-y-6 animate-fade-in">
              {/* 3 Metric Cards Side-by-Side in 1 Row */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                {/* Total Members */}
                <div className="glass rounded-2xl p-3 sm:p-5 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm space-y-1 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <span className="text-[9px] sm:text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider truncate">Members</span>
                    <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-500 shrink-0" />
                  </div>
                  <p className="text-xl sm:text-4xl font-black text-blue-500 tracking-tight">{analytics.member_count}</p>
                  <p className="text-[10px] sm:text-xs text-[hsl(var(--muted-foreground))] font-medium truncate hidden sm:block">Active in club</p>
                </div>

                {/* Engagement */}
                <div className="glass rounded-2xl p-3 sm:p-5 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm space-y-1 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <span className="text-[9px] sm:text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider truncate">Engagement</span>
                    <BarChart3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500 shrink-0" />
                  </div>
                  <p className="text-xl sm:text-4xl font-black text-emerald-500 tracking-tight">{analytics.engagement_score || 0}</p>
                  <p className="text-[10px] sm:text-xs text-[hsl(var(--muted-foreground))] font-medium truncate hidden sm:block">Interaction score</p>
                </div>

                {/* Activity */}
                <div className="glass rounded-2xl p-3 sm:p-5 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm space-y-1 sm:space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <span className="text-[9px] sm:text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider truncate">Activity</span>
                    <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" />
                  </div>
                  <p className="text-xl sm:text-4xl font-black text-amber-500 tracking-tight">{analytics.activity_score || 0}</p>
                  <p className="text-[10px] sm:text-xs text-[hsl(var(--muted-foreground))] font-medium truncate hidden sm:block">Events & Resources</p>
                </div>
              </div>

              {/* Lower Section: Application Funnel & Role Distribution */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {/* Application Funnel */}
                <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm space-y-4">
                  <h3 className="text-base font-extrabold text-[hsl(var(--foreground))]">Application Funnel</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.4)]">
                      <span className="text-xs font-bold text-[hsl(var(--muted-foreground))]">Total Applications</span>
                      <span className="text-sm font-black text-[hsl(var(--foreground))]">{analytics.applications.total}</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Approved</span>
                      <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{analytics.applications.approved}</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">Pending</span>
                      <span className="text-sm font-black text-amber-600 dark:text-amber-400">{analytics.applications.pending}</span>
                    </div>
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-red-500/10 border border-red-500/20">
                      <span className="text-xs font-bold text-red-600 dark:text-red-400">Rejected</span>
                      <span className="text-sm font-black text-red-600 dark:text-red-400">{analytics.applications.rejected}</span>
                    </div>
                  </div>
                </div>

                {/* Role Distribution */}
                <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.6)] bg-[hsl(var(--card))] shadow-sm space-y-4">
                  <h3 className="text-base font-extrabold text-[hsl(var(--foreground))]">Role Distribution</h3>
                  <div className="space-y-2.5">
                    {Object.entries(analytics.roles).map(([role, count]: any) => (
                      <div key={role} className="flex items-center justify-between p-2.5 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.4)]">
                        <span className="text-xs font-bold capitalize text-[hsl(var(--foreground))]">{role.replace('_', ' ')}</span>
                        <span className="text-sm font-black text-[hsl(var(--foreground))]">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
