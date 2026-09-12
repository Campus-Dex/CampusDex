'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { getInitials, formatRelativeTime, cn } from '@/lib/utils'
import { getStageTitle } from '@/lib/constants'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { MapPin, Calendar, Users, UserPlus, UserMinus, ArrowLeft, ChevronLeft, Loader2, Clock, HandHeart, Check, Settings, QrCode, X, Bookmark, Share2, Bell, Trophy, Megaphone, Star, GraduationCap } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { toast } from 'sonner'
import Link from 'next/link'
import { fetchEvent, registerForEvent, unregisterFromEvent, volunteerForEvent, toggleEventBookmark, toggleEventReminder, fetchEventWinners, fetchEventSchedule, removeTeamMember, renameEventTeam } from '@/actions/events'
import { getEventAnnouncements } from '@/actions/communications'
import { TeamRegistrationModal } from '@/components/events/team-registration-modal'
import { EventFeedbackModal } from '@/components/events/event-feedback-modal'
import { useSessionUserId, useSessionProfile } from '@/providers/session-provider'
import { ProfileCompletionModal } from '@/components/profile/profile-completion-modal'
import { getMissingProfileFields } from '@/lib/profile-completion'
import { isAdmin } from '@/lib/roles'

export default function EventDetailPage() {
  const params = useParams()
  const router = useRouter()
  const sessionUserId = useSessionUserId()
  const sessionProfile = useSessionProfile()
  const eventId = params.id as string

  const [event, setEvent] = useState<any>(null)
  const [isRegistered, setIsRegistered] = useState(false)
  const [userTeam, setUserTeam] = useState<any>(null)
  const [teamMembers, setTeamMembers] = useState<any[]>([])
  const [attendees, setAttendees] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [winners, setWinners] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [userAttendanceLogs, setUserAttendanceLogs] = useState<any[]>([])
  const [schedule, setSchedule] = useState<any[]>([])

  const [isVolunteering, setIsVolunteering] = useState(false)
  const [volunteerStatus, setVolunteerStatus] = useState<string | null>(null)
  const [canScan, setCanScan] = useState(false)
  const [isCoordinator, setIsCoordinator] = useState(false)

  // Interaction State
  const [isBookmarked, setIsBookmarked] = useState(false)
  const [isReminded, setIsReminded] = useState(false)
  const [bookmarkLoading, setBookmarkLoading] = useState(false)
  const [reminderLoading, setReminderLoading] = useState(false)

  // Modal State
  const [showQR, setShowQR] = useState(false)
  const [showTeamModal, setShowTeamModal] = useState(false)
  const [showFeedbackModal, setShowFeedbackModal] = useState(false)
  const [showProfileGate, setShowProfileGate] = useState(false)
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let announcementInterval: ReturnType<typeof setInterval> | undefined

    async function load() {
      const result = await fetchEvent(eventId)
      if (!active) return
      if (result.error || !result.event) { router.push('/events'); return }
      setEvent(result.event)
      setIsRegistered(result.isRegistered || false)
      setIsBookmarked(result.isBookmarked || false)
      setIsReminded(result.isReminded || false)
      setUserTeam(result.userTeam || null)
      setTeamMembers(result.teamMembers || [])
      setAttendees(result.attendees || [])
      
      const winnersRes = await fetchEventWinners(eventId)
      if (!active) return
      setWinners(winnersRes.winners || [])

      const loadAnnouncements = () => getEventAnnouncements(eventId).then(data => {
        if (active) setAnnouncements(data)
      }).catch(() => {})
      loadAnnouncements()
      // Polling, not a realtime channel: Supabase free tier caps concurrent
      // Realtime connections at 200, and this page is open on every
      // attendee's phone during check-in — one channel per viewer blows
      // through that ceiling almost instantly.
      announcementInterval = setInterval(() => {
        if (document.visibilityState !== 'visible') return
        loadAnnouncements()
      }, 30_000)

      fetchEventSchedule(eventId).then(r => {
        if (active) setSchedule(r.schedule || [])
      }).catch(() => {})

      const { createClient } = await import('@/lib/supabase/client')
      if (!active) return
      const supabase = createClient()

      // Identity comes from the session context, so this effect no longer
      // waits on an auth round trip before it can query volunteer state.
      const user = sessionUserId ? { id: sessionUserId } : null
      if (!active) return
      if (user) {
        setUserId(user.id)
        const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
        if (!active) return
        if (profile?.role) setUserRole(profile.role)

        const { data: vol } = await supabase.from('event_volunteers').select('*').eq('event_id', eventId).eq('user_id', user.id).maybeSingle()
        if (!active) return
        if (vol) {
          setIsVolunteering(true)
          setVolunteerStatus(vol.status)
          if (vol.can_scan && vol.status === 'approved') setCanScan(true)
          if (vol.role === 'coordinator' && vol.status === 'approved') setIsCoordinator(true)
        }

        const { data: attLogs } = await supabase
          .from('event_daily_attendance')
          .select('*')
          .eq('event_id', eventId)
          .eq('user_id', user.id)
          .order('date', { ascending: false })
        if (!active) return
        setUserAttendanceLogs(attLogs || [])
      }
      
      setLoading(false)
    }
    load()

    return () => {
      active = false
      if (announcementInterval) clearInterval(announcementInterval)
    }
  }, [eventId, router, sessionUserId])

  async function handleRegister() {
    // Registration needs a complete profile; prompt for it instead of failing.
    if (getMissingProfileFields(sessionProfile).length > 0) {
      setShowProfileGate(true)
      return
    }

    if (event.is_team_event) {
      setShowTeamModal(true)
      return
    }

    setActionLoading(true)
    const result = await registerForEvent(eventId)
    if (result.error) toast.error(result.error)
    else {
      setIsRegistered(true)
      setEvent((e: any) => e ? { ...e, registered_count: e.registered_count + 1 } : e)
      toast.success('Successfully Registered!')
      setShowQR(true)
    }
    setActionLoading(false)
  }

  async function handleRenameOwnTeam(team: any) {
    const name = window.prompt('New team name', team.name)
    if (!name || name.trim() === team.name) return
    const res = await renameEventTeam(eventId, team.id, name)
    if (res.error) { toast.error(res.error); return }
    toast.success('Team renamed!')
    const result = await fetchEvent(eventId)
    if (result?.event) {
      setUserTeam(result.userTeam || null)
      setAttendees(result.attendees || [])
    }
  }

  async function handleRemoveTeamMember(teamId: string, member: any) {
    if (!window.confirm(`Remove ${member.profiles?.full_name || 'this member'} from your team? They stay registered for the event but will need to join another team.`)) return
    setRemovingMemberId(member.user_id)
    const res = await removeTeamMember(eventId, teamId, member.user_id)
    setRemovingMemberId(null)
    if (res.error) { toast.error(res.error); return }
    toast.success('Member removed from team')
    const result = await fetchEvent(eventId)
    if (result?.event) {
      setTeamMembers(result.teamMembers || [])
      setAttendees(result.attendees || [])
    }
  }

  async function handleTeamRegistrationSuccess() {
    setIsRegistered(true)
    setShowQR(true)
    const result = await fetchEvent(eventId)
    if (result?.event) {
      setEvent(result.event)
      setIsRegistered(result.isRegistered || false)
      setUserTeam(result.userTeam || null)
      setTeamMembers(result.teamMembers || [])
      setAttendees(result.attendees || [])
    }
    router.refresh()
  }

  async function handleUnregister() {
    setActionLoading(true)
    const result = await unregisterFromEvent(eventId)
    if (result.error) toast.error(result.error)
    else {
      setIsRegistered(false)
      setUserTeam(null)
      setTeamMembers([])
      setEvent((e: any) => e ? { ...e, registered_count: Math.max(0, e.registered_count - 1) } : e)
      toast.success('Unregistered from event')
      const refreshed = await fetchEvent(eventId)
      if (refreshed?.event) {
        setEvent(refreshed.event)
        setAttendees(refreshed.attendees || [])
      }
    }
    setActionLoading(false)
  }

  async function handleVolunteer() {
    setActionLoading(true)
    const result = await volunteerForEvent(eventId)
    if (result.error) toast.error(result.error)
    else {
      setIsVolunteering(true)
      setVolunteerStatus('pending')
      toast.success('Volunteer application submitted!')
    }
    setActionLoading(false)
  }

  async function handleBookmark() {
    setBookmarkLoading(true)
    const res = await toggleEventBookmark(eventId)
    if (res.error) toast.error(res.error)
    else {
      setIsBookmarked(res.bookmarked || false)
      toast.success(res.bookmarked ? 'Event bookmarked' : 'Bookmark removed')
    }
    setBookmarkLoading(false)
  }

  async function handleReminder() {
    setReminderLoading(true)
    const res = await toggleEventReminder(eventId)
    if (res.error) toast.error(res.error)
    else {
      setIsReminded(res.reminded || false)
      toast.success(res.reminded ? 'Reminder set for this event!' : 'Reminder removed')
    }
    setReminderLoading(false)
  }

  function handleShare() {
    if (navigator.share) {
      navigator.share({
        title: event?.title,
        text: event?.description,
        url: window.location.href,
      }).catch(console.error)
    } else {
      navigator.clipboard.writeText(window.location.href)
      toast.success('Link copied to clipboard!')
    }
  }

  if (loading) return <div className="max-w-3xl mx-auto"><div className="glass rounded-2xl h-64 animate-pulse" /></div>
  if (!event) return null

  const isPast = new Date(event.end_date) < new Date()
  const isFull = event.max_attendees ? event.registered_count >= event.max_attendees : false
  const capacityPercent = event.max_attendees ? (event.registered_count / event.max_attendees) * 100 : 0
  const isOrganizer = userId === event.organizer_id || isAdmin(userRole)

  const userRegistration = attendees.find(a => a.user_id === userId)
  const displayTeam = userTeam || userRegistration?.event_teams
  const displayTeamMembers = teamMembers.length > 0
    ? teamMembers
    : attendees.filter(a => a.team_id === displayTeam?.id)

  return (
    <div className="max-w-3xl mx-auto space-y-3">
      {showProfileGate && (
        <ProfileCompletionModal
          profile={sessionProfile}
          force
          onClose={() => setShowProfileGate(false)}
        />
      )}

      {showTeamModal && (
        <TeamRegistrationModal
          eventId={eventId}
          open={showTeamModal}
          onClose={() => setShowTeamModal(false)}
          onSuccess={handleTeamRegistrationSuccess}
        />
      )}

      {showFeedbackModal && (
        <EventFeedbackModal
          eventId={eventId}
          open={showFeedbackModal}
          onClose={() => setShowFeedbackModal(false)}
          customQuestions={event.feedback_questions || []}
        />
      )}

      <div className="glass rounded-2xl overflow-hidden animate-fade-in border border-[hsl(var(--border)/0.6)] shadow-sm">
        <div className="w-full relative overflow-hidden bg-[hsl(var(--card))] border-b border-[hsl(var(--border)/0.5)]">
          {/* Overlay Clean Back Icon */}
          <Link 
            href="/events" 
            className="absolute top-4 left-4 z-20 text-white hover:text-white/80 transition-transform hover:scale-110 cursor-pointer p-1 rounded-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]" 
            title="Back to Events"
          >
            <ArrowLeft className="w-6 h-6 stroke-[2.5]" />
          </Link>

          {/* Floating Mobile Action Button Overlay */}
          <div className="sm:hidden absolute top-3 right-3 z-20 flex items-center gap-2">
            {(isOrganizer || isCoordinator) ? (
              <Link href={`/events/${eventId}/manage`} className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600/90 hover:bg-blue-600 text-white backdrop-blur-md border border-white/20 rounded-xl text-xs font-bold transition-colors shadow-lg cursor-pointer">
                <Settings className="w-3.5 h-3.5" /> Manage
              </Link>
            ) : (
              canScan && (
                <Link href={`/events/${eventId}/manage`} className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-600/90 hover:bg-purple-600 text-white backdrop-blur-md border border-white/20 rounded-xl text-xs font-bold transition-colors shadow-lg cursor-pointer">
                  <QrCode className="w-3.5 h-3.5" /> Scan Tickets
                </Link>
              )
            )}
          </div>

          <img 
            src={event.banner_url || '/default-event-banner.png'} 
            alt="" 
            className="w-full h-auto max-h-96 object-cover block" 
          />
        </div>

        <div className="p-4 sm:p-6 space-y-3">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-1 w-full">
              <div className="flex items-center justify-between gap-4 w-full">
                <h1 className="text-xl sm:text-3xl font-black tracking-tight">{event.title}</h1>
                {isRegistered && !isOrganizer && !isCoordinator && (
                  <button
                    onClick={handleReminder}
                    disabled={reminderLoading}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer bg-transparent hover:bg-[hsl(var(--muted)/0.5)] shrink-0 ${
                      isReminded ? 'text-blue-500' : 'text-[hsl(var(--muted-foreground))] hover:text-blue-500'
                    }`}
                    title={isReminded ? 'Reminder set' : 'Set reminder'}
                  >
                    {reminderLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Bell className={`w-5 h-5 ${isReminded ? 'fill-current' : ''}`} />
                    )}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-2 pt-1 text-xs sm:text-sm text-[hsl(var(--muted-foreground))] font-medium">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-blue-500 shrink-0" />
                  <span className="whitespace-nowrap">{new Date(event.start_date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: '2-digit', year: 'numeric' })}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-blue-500 shrink-0" />
                  <span className="whitespace-nowrap">{new Date(event.start_date).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true })} - {new Date(event.end_date).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true })}</span>
                </div>
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <MapPin className="w-4 h-4 text-blue-500 shrink-0" />
                  <span className="truncate">{event.location}</span>
                </div>
              </div>
            </div>
            
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              {(isOrganizer || isCoordinator) ? (
                <Link href={`/events/${eventId}/manage`} className="flex items-center gap-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors cursor-pointer">
                  <Settings className="w-4 h-4" /> Manage
                </Link>
              ) : (
                canScan && (
                  <Link href={`/events/${eventId}/manage`} className="flex items-center gap-2 px-4 py-2 bg-purple-500 hover:bg-purple-600 text-white rounded-xl text-sm font-medium transition-colors cursor-pointer">
                    <QrCode className="w-4 h-4" /> Scan Tickets
                  </Link>
                )
              )}
            </div>
          </div>

          {!isOrganizer && !isCoordinator && !isPast && (
            <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[hsl(var(--border)/0.3)]">
              {isRegistered ? (
                <>
                  <button onClick={() => setShowQR(true)} className="w-full sm:flex-1 py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 bg-blue-500 hover:bg-blue-600 text-white shadow-lg shadow-blue-500/20 cursor-pointer">
                    <QrCode className="w-4 h-4" /> View My Ticket
                  </button>
                  {event.feedback_published && (
                    <button onClick={() => setShowFeedbackModal(true)} className="w-full sm:flex-1 py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 bg-purple-500 hover:bg-purple-600 text-white shadow-lg shadow-purple-500/20 cursor-pointer">
                      <Star className="w-4 h-4" /> Provide Feedback
                    </button>
                  )}
                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <button onClick={handleUnregister} title="Unregister" disabled={actionLoading} className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl font-medium text-sm bg-[hsl(var(--muted))] hover:bg-red-500/10 hover:text-red-400 transition-colors flex items-center justify-center gap-2 cursor-pointer">
                      {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={handleVolunteer}
                      disabled={actionLoading || (isVolunteering && volunteerStatus !== 'rejected')}
                      className="flex-1 sm:flex-none sm:px-6 py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] border border-[hsl(var(--border))] cursor-pointer text-[hsl(var(--foreground))]"
                    >
                      {isVolunteering ? (
                        volunteerStatus === 'rejected' ? <><HandHeart className="w-4 h-4 text-blue-400" /> Apply Again</> :
                        volunteerStatus === 'approved' ? <><Check className="w-4 h-4 text-green-500" /> Approved</> :
                        <><Clock className="w-4 h-4 text-yellow-500" /> Applied</>
                      ) : <><HandHeart className="w-4 h-4 text-blue-400" /> Volunteer</>}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    onClick={handleRegister}
                    disabled={actionLoading || isFull}
                    className={`flex-1 py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      isFull ? 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] cursor-not-allowed' : 'gradient-primary text-white shadow-md shadow-[hsl(221_83%_53%/0.2)]'
                    }`}
                  >
                    {actionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isFull ? 'Event Full' : <><UserPlus className="w-3.5 h-3.5" /> Register for Event</>}
                  </button>
                  <button
                    onClick={handleVolunteer}
                    disabled={actionLoading || (isVolunteering && volunteerStatus !== 'rejected')}
                    className="w-full sm:w-auto sm:px-6 py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] border border-[hsl(var(--border))] cursor-pointer text-[hsl(var(--foreground))]"
                  >
                    {isVolunteering ? (
                      volunteerStatus === 'rejected' ? <><HandHeart className="w-4 h-4 text-blue-400" /> Apply Again</> :
                      volunteerStatus === 'approved' ? <><Check className="w-4 h-4 text-green-500" /> Approved</> :
                      <><Clock className="w-4 h-4 text-yellow-500" /> Applied</>
                    ) : <><HandHeart className="w-4 h-4 text-blue-400" /> Volunteer</>}
                  </button>
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <div className="flex items-center gap-3">
              <div className="w-9.5 h-9.5 rounded-full gradient-primary flex items-center justify-center text-white text-xs font-semibold shrink-0 shadow-sm">
                {event.organizer_name ? getInitials(event.organizer_name) : (event.profiles?.avatar_url ? <img src={event.profiles.avatar_url} alt="" className="w-full h-full rounded-full object-cover" /> : getInitials(event.profiles?.full_name || 'U'))}
              </div>
              <div className="min-w-0 flex flex-col justify-center">
                <p className="text-[11px] font-medium text-[hsl(var(--muted-foreground))] leading-snug">Organized by</p>
                {event.organizer_name ? (
                  <span className="text-xs font-bold text-[hsl(var(--foreground))] truncate block mt-0.5">{event.organizer_name}</span>
                ) : (
                  <Link href={`/profile/${event.profiles?.username || event.profiles?.roll_no || event.profiles?.id}`} className="text-xs font-bold text-[hsl(var(--foreground))] hover:underline flex items-center gap-1 truncate mt-0.5">
                    {event.profiles?.full_name}
                    {event.profiles?.is_verified && <VerifiedBadge type={event.profiles?.verification_type} iconClassName="w-3 h-3" />}
                  </Link>
                )}
              </div>
            </div>

            {event.faculty_coordinators && event.faculty_coordinators.map((coordinator: string, idx: number) => (
              <div key={`fac-${idx}`} className="flex items-center gap-3">
                <div className="w-9.5 h-9.5 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex flex-col justify-center">
                  <p className="text-[11px] font-medium text-[hsl(var(--muted-foreground))] leading-snug">Faculty Coordinator</p>
                  <span className="text-xs font-bold text-[hsl(var(--foreground))] truncate block mt-0.5">{coordinator}</span>
                </div>
              </div>
            ))}

            {event.student_coordinators && event.student_coordinators.map((coordinator: string, idx: number) => (
              <div key={`stu-${idx}`} className="flex items-center gap-3">
                <div className="w-9.5 h-9.5 rounded-full bg-blue-400/10 flex items-center justify-center text-blue-400 shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex flex-col justify-center">
                  <p className="text-[11px] font-medium text-[hsl(var(--muted-foreground))] leading-snug">Student Coordinator</p>
                  <span className="text-xs font-bold text-[hsl(var(--foreground))] truncate block mt-0.5">{coordinator}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in stagger-2">
        <div className="md:col-span-2 space-y-6">
          <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] shadow-sm">
            <h2 className="text-base font-extrabold tracking-tight mb-2.5 text-[hsl(var(--foreground))]">About Event</h2>
            <p className="text-[hsl(var(--muted-foreground))] whitespace-pre-wrap leading-relaxed text-xs sm:text-sm font-normal">
              {event.description}
            </p>
          </div>

          {isRegistered && event.is_team_event && displayTeam && (
            <div className="glass rounded-3xl p-5 sm:p-6 border-l-4 border-l-blue-500 border border-[hsl(var(--border)/0.5)] shadow-sm">
              <h2 className="text-base font-extrabold mb-4 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-500" />
                Your Team: {displayTeam.name}
                {displayTeam.creator_id === userId && (
                  <button
                    onClick={() => handleRenameOwnTeam(displayTeam)}
                    className="text-[11px] font-bold text-blue-500 hover:underline cursor-pointer"
                  >
                    Rename
                  </button>
                )}
              </h2>
              <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                <div>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mb-1.5">Share this code with your teammates to join:</p>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-base tracking-widest font-bold bg-[hsl(var(--muted))] px-3 py-1.5 rounded-xl border border-[hsl(var(--border))]">
                      {displayTeam.code}
                    </span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(displayTeam.code)
                        toast.success('Team code copied to clipboard!')
                      }}
                      className="text-xs text-blue-500 font-bold hover:underline cursor-pointer"
                    >
                      Copy Code
                    </button>
                  </div>
                </div>
                {event.max_team_size && (
                  <div className="text-right">
                    <p className="text-xs text-[hsl(var(--muted-foreground))]">Team Capacity</p>
                    <p className="font-bold text-sm">
                      {displayTeamMembers.length} / {event.max_team_size} Members
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-5 border-t border-[hsl(var(--border)/0.5)]">
                <p className="text-xs text-[hsl(var(--muted-foreground))] mb-2.5">Team Members</p>
                <div className="flex flex-wrap gap-2.5">
                  {displayTeamMembers.map((member: any) => (
                    <div key={member.id} className="flex items-center bg-[hsl(var(--background))] rounded-lg border border-[hsl(var(--border)/0.5)]">
                    <Link href={`/profile/${member.profiles?.username || member.profiles?.roll_no || member.profiles?.id}`} className="flex items-center gap-2 hover:bg-[hsl(var(--muted)/0.5)] transition-colors px-2.5 py-1.5 rounded-lg">
                      <div className="w-6 h-6 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center overflow-hidden shrink-0">
                        {member.profiles?.avatar_url ? (
                          <img src={member.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-[10px] font-medium">{getInitials(member.profiles?.full_name)}</span>
                        )}
                      </div>
                      <div className="text-xs font-semibold">
                        <span className="flex items-center gap-1">
                          {member.profiles?.full_name}
                          {member.profiles?.is_verified && <VerifiedBadge type={member.profiles?.verification_type} iconClassName="w-3 h-3" />}
                        </span>
                        {member.user_id === userId && <span className="text-[9px] ml-1.5 text-[hsl(var(--muted-foreground))]">(You)</span>}
                      </div>
                    </Link>
                    {displayTeam.creator_id === userId && member.user_id !== userId && (
                      <button
                        onClick={() => handleRemoveTeamMember(displayTeam.id, member)}
                        disabled={removingMemberId === member.user_id}
                        title="Remove from team"
                        className="p-1 mr-1 rounded-md text-red-500 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer"
                      >
                        {removingMemberId === member.user_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {isRegistered && event.is_team_event && !displayTeam && (
            <div className="glass rounded-3xl p-5 sm:p-6 border border-amber-500/30 bg-amber-500/5 shadow-sm">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-amber-500 flex items-center gap-2">
                    <Users className="w-4 h-4" /> Team Required
                  </h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                    You are registered for this event, but you have not joined or created a team yet.
                  </p>
                </div>
                <button
                  onClick={() => setShowTeamModal(true)}
                  className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  Join or Create Team
                </button>
              </div>
            </div>
          )}

          {announcements.length > 0 && (
            <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] shadow-sm">
              <h2 className="text-base font-extrabold mb-4 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-blue-500" /> Announcements
              </h2>
              <div className="space-y-3">
                {announcements.map(a => (
                  <div key={a.id} className="p-4 rounded-2xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)]">
                    <div className="flex items-center justify-between mb-1.5">
                      <h4 className="font-bold text-sm">{a.title}</h4>
                      <span className="text-[10px] text-[hsl(var(--muted-foreground))]">
                        {a.sent_at ? new Date(a.sent_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) : ''}
                      </span>
                    </div>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] whitespace-pre-wrap leading-relaxed">{a.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(schedule.length > 0 || userAttendanceLogs.length > 0) && (
            <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] shadow-sm space-y-3">
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-[hsl(var(--foreground))] leading-none">Schedule & Curriculum</h3>
                </div>
              </div>
              
              {schedule.length > 0 ? (
                <div className="space-y-3">
                  {schedule.map((day) => {
                    const log = userAttendanceLogs.find(l => l.date === day.date)
                    return (
                      <div key={day.date} className="flex gap-4 p-4 bg-[hsl(var(--muted)/0.2)] rounded-2xl border border-[hsl(var(--border)/0.5)]">
                        <div className="flex flex-col items-center justify-center w-12 h-12 rounded-xl bg-blue-500/10 text-blue-500 shrink-0">
                          <span className="text-[9px] font-bold uppercase">{new Date(day.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' })}</span>
                          <span className="text-base font-black leading-none mt-0.5">{new Date(day.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric' })}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-sm truncate">{day.day_title}</h4>
                          {day.speaker && <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">Speaker: {day.speaker}</p>}
                          {(day.start_time || day.end_time) && (
                            <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5">
                              <Clock className="w-3 h-3 inline-block mr-1 -mt-0.5"/>
                              {day.start_time && new Date(`2000-01-01T${day.start_time}${day.start_time.length === 5 ? ':00' : ''}`).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute:'2-digit', hour12: true })} {day.start_time && day.end_time && '-'} {day.end_time && new Date(`2000-01-01T${day.end_time}${day.end_time.length === 5 ? ':00' : ''}`).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute:'2-digit', hour12: true })}
                            </p>
                          )}
                          {day.description && <p className="text-xs mt-2 text-[hsl(var(--muted-foreground))] leading-relaxed">{day.description}</p>}
                          
                          {(day.faculty_coordinators?.length > 0 || day.student_coordinators?.length > 0) && (
                            <div className="mt-2.5 pt-2.5 border-t border-[hsl(var(--border)/0.5)] space-y-1.5">
                              {day.faculty_coordinators && day.faculty_coordinators.length > 0 && (
                                <div className="flex flex-wrap gap-1 items-center">
                                  <GraduationCap className="w-3.5 h-3.5 text-blue-500" />
                                  {day.faculty_coordinators.map((c: string, i: number) => (
                                    <span key={`fac-${i}`} className="text-[9px] font-medium px-1.5 py-0.5 bg-[hsl(var(--muted))] rounded">{c}</span>
                                  ))}
                                </div>
                              )}
                              {day.student_coordinators && day.student_coordinators.length > 0 && (
                                <div className="flex flex-wrap gap-1 items-center">
                                  <Users className="w-3.5 h-3.5 text-blue-400" />
                                  {day.student_coordinators.map((c: string, i: number) => (
                                    <span key={`stu-${i}`} className="text-[9px] font-medium px-1.5 py-0.5 bg-[hsl(var(--muted))] rounded">{c}</span>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                          
                          {event.require_daily_attendance && isRegistered && (
                            <div className="mt-3 pt-2.5 border-t border-[hsl(var(--border)/0.5)] flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold">
                              <span className="text-[hsl(var(--muted-foreground))]">Your Attendance:</span>
                              <span className="flex items-center gap-1">
                                <span className={`w-1.5 h-1.5 rounded-full ${log?.check_in_time ? 'bg-emerald-500' : 'bg-[hsl(var(--muted-foreground))]'}`}></span>
                                In: {log?.check_in_time ? format(new Date(log.check_in_time), 'h:mm a') : '--'}
                              </span>
                              <span className="flex items-center gap-1">
                                <span className={`w-1.5 h-1.5 rounded-full ${log?.check_out_time ? 'bg-orange-500' : 'bg-[hsl(var(--muted-foreground))]'}`}></span>
                                Out: {log?.check_out_time ? format(new Date(log.check_out_time), 'h:mm a') : '--'}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">No curriculum uploaded yet.</p>
                  {userAttendanceLogs.map((log) => (
                    <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[hsl(var(--muted)/0.3)] rounded-2xl border border-[hsl(var(--border)/0.5)] text-xs">
                      <span className="font-bold text-[hsl(var(--foreground))]">{format(new Date(log.date), 'MMM dd, yyyy')}</span>
                      <div className="flex items-center gap-3 text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                          In: {log.check_in_time ? format(new Date(log.check_in_time), 'h:mm a') : '--'}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                          Out: {log.check_out_time ? format(new Date(log.check_out_time), 'h:mm a') : '--'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {winners.length > 0 && (!event.category || event.category === 'competitive') && (
            <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] shadow-sm">
              <h2 className="text-base font-extrabold mb-4 flex items-center gap-2"><Trophy className="w-4 h-4 text-amber-500" /> Event Leaderboard</h2>
              <div className="space-y-3">
                {[1, 2, 3].map(place => {
                  const winner = winners.find(w => w.placement === place)
                  if (!winner) return null

                  const colors = place === 1 ? 'border-amber-500/30 bg-amber-500/5 text-amber-600' : place === 2 ? 'border-slate-300/40 bg-slate-100/10 text-slate-500' : 'border-amber-700/20 bg-amber-900/5 text-amber-700'
                  
                  return (
                    <div key={place} className={`flex items-center gap-3 p-3.5 rounded-xl border ${colors}`}>
                      <div className="text-2xl font-black opacity-80 w-6 text-center">{place}</div>
                      <div className="w-10 h-10 rounded-full bg-[hsl(var(--background))] flex items-center justify-center overflow-hidden shrink-0 shadow-sm border border-[hsl(var(--border)/0.5)]">
                        {winner.team_id ? (
                          <Users className="w-5 h-5 text-[hsl(var(--muted-foreground))]" />
                        ) : (
                          winner.profiles?.avatar_url ? <img src={winner.profiles.avatar_url} className="w-full h-full object-cover" /> : <span className="font-bold text-xs">{getInitials(winner.profiles?.full_name)}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm truncate text-[hsl(var(--foreground))]">
                          <span className="flex items-center gap-1">
                            {winner.team_id ? winner.event_teams?.name : winner.profiles?.full_name}
                            {!winner.team_id && winner.profiles?.is_verified && <VerifiedBadge type={winner.profiles?.verification_type} iconClassName="w-3.5 h-3.5" />}
                          </span>
                        </p>
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))] truncate">
                          {winner.team_id ? `Team` : winner.profiles?.roll_no}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="md:col-span-1 space-y-6">
          {/* Attendees Card */}
          <div className="glass rounded-3xl p-5 sm:p-6 border border-[hsl(var(--border)/0.5)] shadow-sm space-y-4 animate-fade-in relative overflow-hidden">
            {/* Header */}
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-[hsl(var(--foreground))] leading-none">Attendees</h3>
                <span className="text-[11px] text-[hsl(var(--muted-foreground))] font-medium mt-0.5 block">Registered for this event</span>
              </div>
            </div>

            {/* Numeric Display */}
            <div>
              <div className="flex items-baseline justify-between">
                <div className="text-3xl sm:text-4xl font-black tracking-tight text-[hsl(var(--foreground))] flex items-baseline gap-1.5">
                  <span>{event.registered_count || attendees.length}</span>
                  <span className="text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Users</span>
                </div>

                {event.max_attendees && (
                  <div className="text-right">
                    <span className="text-lg font-black text-blue-500">{Math.round(capacityPercent)}%</span>
                    <p className="text-[10px] text-[hsl(var(--muted-foreground))] font-bold uppercase tracking-wider">Filled</p>
                  </div>
                )}
              </div>

              {/* Capacity Progress Bar */}
              {event.max_attendees && (
                <div className="w-full h-2 bg-[hsl(var(--muted))] rounded-full overflow-hidden mt-2">
                  <div
                    className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 rounded-full transition-all duration-1000"
                    style={{ width: `${Math.min(capacityPercent, 100)}%` }}
                  />
                </div>
              )}
            </div>

            {/* Avatar Preview Row */}
            {attendees.length > 0 ? (
              <div className="pt-2 border-t border-[hsl(var(--border)/0.4)]">
                <div className="flex items-center -space-x-3 overflow-x-auto py-1 px-0.5 scrollbar-none">
                  {attendees.slice(0, 7).map((a, i) => (
                    <div
                      key={i}
                      title={a.profiles?.full_name || 'Attendee'}
                      className="relative shrink-0 hover:z-20 transition-transform hover:scale-110 cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-full ring-2 ring-[hsl(var(--card))] bg-gradient-to-r from-blue-600 to-indigo-600 flex items-center justify-center text-white text-xs sm:text-sm font-extrabold overflow-hidden shadow-md">
                        {a.profiles?.avatar_url ? (
                          <img src={a.profiles.avatar_url} alt={a.profiles?.full_name || ''} className="w-full h-full object-cover" />
                        ) : (
                          getInitials(a.profiles?.full_name)
                        )}
                      </div>
                    </div>
                  ))}

                  {((event.registered_count || attendees.length) > 7) && (
                    <div className="w-11 h-11 rounded-full ring-2 ring-[hsl(var(--card))] bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs sm:text-sm font-black flex items-center justify-center shrink-0 shadow-md">
                      +{Math.max(0, (event.registered_count || attendees.length) - 7)}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[hsl(var(--muted-foreground))]">No attendees yet. Be the first to register!</p>
            )}
          </div>
        </div>
      </div>



      {/* Ticket Modal */}
      {showQR && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl relative">
            <button onClick={() => setShowQR(false)} className="absolute top-4 right-4 z-10 p-2 rounded-full bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] transition-colors">
              <X className="w-4 h-4" />
            </button>
            <div className="p-8 pb-6 flex flex-col items-center border-b border-[hsl(var(--border))] border-dashed relative">
              <div className="absolute -left-4 bottom-0 w-8 h-8 rounded-full bg-black/60 translate-y-1/2" />
              <div className="absolute -right-4 bottom-0 w-8 h-8 rounded-full bg-black/60 translate-y-1/2" />
              
              <div className="w-16 h-16 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center mb-4">
                <QrCode className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold text-center mb-1">CampusDex Ticket</h2>
              <p className="text-sm text-[hsl(var(--muted-foreground))] text-center mb-6">{event.title}</p>
              
              <div className="bg-white p-4 rounded-2xl w-fit">
                <QRCodeCanvas 
                  value={JSON.stringify({ eventId, userId })}
                  size={200}
                  level="H"
                  includeMargin={true}
                />
              </div>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-4 text-center">Show this QR code to the organizer<br/>upon arrival to check-in and claim XP!</p>
            </div>
            
            <div className="p-6 bg-[hsl(var(--muted)/0.3)]">
              <div className="flex justify-between items-center text-sm mb-2">
                <span className="text-[hsl(var(--muted-foreground))]">Date</span>
                <span className="font-medium">{new Date(event.start_date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: '2-digit', year: 'numeric' })}</span>
              </div>
              <div className="flex justify-between items-center text-sm mb-2">
                <span className="text-[hsl(var(--muted-foreground))]">Time</span>
                <span className="font-medium">{new Date(event.start_date).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true })}</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-[hsl(var(--muted-foreground))]">Location</span>
                <span className="font-medium text-right max-w-[150px] truncate">{event.location}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
