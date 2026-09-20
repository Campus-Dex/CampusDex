'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { fetchEvent, fetchEventVolunteers, processVolunteer, fetchEventAttendees, checkInAttendee, fetchEventTeamsWithMembers, fetchAllEventRegistrations, fetchEventWinners, markEventWinner, removeEventWinner, publishEventFeedback, fetchDailyAttendanceLogs, fetchAllDailyAttendanceLogs, markDailyCheckIn, markDailyCheckOut, updateEventCategory, updateVolunteerAccess, updateEventBanner, processSmartScan, deleteEvent, fetchEventSchedule, upsertScheduleDay, deleteScheduleDay, updateEventTiming, grantFacultyAccess, grantCoordinatorAccess, updateEventDetails, markVolunteerCheckIn, markVolunteerCheckOut, renameEventTeam, deleteEventTeam, settleEventRewardsManually } from '@/actions/events'
import { fetchEventCertificates, issueCertificate, resetEventCertificates } from '@/actions/certificates'
import { sendEventBroadcast, getEventBroadcasts } from '@/actions/communications'
import { getEventReport } from '@/actions/ai'
import { getInitials, formatISTDateTime, formatISTTime, formatISTDate } from '@/lib/utils'
import { Shield, ClipboardCheck, HandHeart, Check, X, Award, Settings, ChevronLeft, ArrowLeft, QrCode, Users, ChevronDown, ChevronUp, Download, Loader2, Trophy, Megaphone, Send, Sparkles, ImagePlus, Printer, FileText, LogOut, Calendar, Plus, Trash2, Star, MessageSquare, LogIn, FileSpreadsheet, Coins } from 'lucide-react'
import dynamic from 'next/dynamic'
// Code-split the QR scanner (camera + decoding libs) — only mounts when
// an organizer opens the scanner tab, so keep it off the initial bundle.
const Scanner = dynamic(
  () => import('@yudiel/react-qr-scanner').then(m => m.Scanner),
  { ssr: false }
)
import { toast } from 'sonner'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import { CertificateConfig } from '@/components/events/certificate-config'
import { DocxReportModal } from '@/components/events/docx-report-modal'
import { useSessionUserId } from '@/providers/session-provider'
import { isAdmin } from '@/lib/roles'

// Raw Postgres text that leaks through server actions. Matching it lets the
// scanner show an actionable message instead of a constraint dump.
const DB_NOISE = /row-level security|violates|duplicate key|permission denied|relation "|column "/i

// UTC ISO string -> 'YYYY-MM-DDTHH:mm' in the browser's zone, for datetime-local inputs.
function toLocalInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function ManageEventPage() {
  const params = useParams()
  const router = useRouter()
  const sessionUserId = useSessionUserId()
  const eventId = params.id as string

  const [event, setEvent] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'settings' | 'scanner' | 'volunteers' | 'certificates' | 'teams' | 'winners' | 'broadcast' | 'daily-attendance' | 'schedule'>('overview')
  const [isScannerOnly, setIsScannerOnly] = useState(false)
  const [isUpdatingBanner, setIsUpdatingBanner] = useState(false)
  const [isUpdatingTiming, setIsUpdatingTiming] = useState(false)
  const [isGrantingAccess, setIsGrantingAccess] = useState(false)
  const [facultyIdentifier, setFacultyIdentifier] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [isSettlingRewards, setIsSettlingRewards] = useState(false)

  // Volunteers State
  const [volunteers, setVolunteers] = useState<any[]>([])
  const [loadingVols, setLoadingVols] = useState(false)

  // Check-in State
  const [checkedInList, setCheckedInList] = useState<any[]>([])
  const [loadingCheckIn, setLoadingCheckIn] = useState(false)
  const [scannerMode, setScannerMode] = useState<'in' | 'out'>('in')

  // Certificates State
  const [certificates, setCertificates] = useState<any[]>([])
  const [loadingCerts, setLoadingCerts] = useState(false)

  // Teams State
  const [teams, setTeams] = useState<any[]>([])
  const [loadingTeams, setLoadingTeams] = useState(false)
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null)

  const [issuingAllCerts, setIssuingAllCerts] = useState(false)

  const [exporting, setExporting] = useState(false)
  const [showDocxModal, setShowDocxModal] = useState(false)

  // Winners State
  const [winners, setWinners] = useState<any[]>([])
  const [loadingWinners, setLoadingWinners] = useState(false)

  // AI Report State
  const [eventReport, setEventReport] = useState<any>(null)
  const [generatingReport, setGeneratingReport] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [showReportModal, setShowReportModal] = useState(false)
  const [reportInstructions, setReportInstructions] = useState('')

  const [togglingFeedback, setTogglingFeedback] = useState(false)
  const [showFeedbackModal, setShowFeedbackModal] = useState(false)
  const [customQuestions, setCustomQuestions] = useState<{ id: string, question: string, type: 'text' | 'rating' }[]>([])
  
  const reportRef = useRef<HTMLDivElement>(null)

  // Broadcast State
  const [broadcasts, setBroadcasts] = useState<any[]>([])
  const [loadingBroadcasts, setLoadingBroadcasts] = useState(false)
  const [broadcastForm, setBroadcastForm] = useState({ title: '', content: '', message_type: 'general' })
  const [sendingBroadcast, setSendingBroadcast] = useState(false)
  const [showTypeDropdown, setShowTypeDropdown] = useState(false)

  // Daily Attendance State
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const [dailyLogs, setDailyLogs] = useState<any[]>([])
  const [allRegistrations, setAllRegistrations] = useState<any[]>([])
  const [loadingDaily, setLoadingDaily] = useState(false)

  // Schedule State
  const [schedule, setSchedule] = useState<any[]>([])
  const [loadingSchedule, setLoadingSchedule] = useState(false)
  const [scheduleForm, setScheduleForm] = useState({ date: '', day_title: '', description: '', speaker: '', start_time: '', end_time: '', faculty_coordinators: '', student_coordinators: '' })
  const [isEditingSchedule, setIsEditingSchedule] = useState(false)
  const [savingSchedule, setSavingSchedule] = useState(false)

  // Event Settings State
  const [isUpdatingGeneral, setIsUpdatingGeneral] = useState(false)
  const [isUpdatingCapacity, setIsUpdatingCapacity] = useState(false)
  const [isTeamEventChecked, setIsTeamEventChecked] = useState(false)

  useEffect(() => {
    async function load() {
      const result = await fetchEvent(eventId)
      if (result.error || !result.event) { router.push('/events'); return }
      
      const { createClient } = await import('@/lib/supabase/client')
      const supabase = createClient()
      // Identity comes from the session context — no auth round trip here.
      const user = sessionUserId ? { id: sessionUserId } : null

      // Check access
      let isOrg = user?.id === result.event.organizer_id
      let isScan = false

      if (user && !isOrg) {
        const { data: userProfile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle()

        if (isAdmin(userProfile?.role)) {
          isOrg = true
        } else {
          const { data: vol } = await supabase
            .from('event_volunteers')
            .select('can_scan, role')
            .eq('event_id', eventId)
            .eq('user_id', user.id)
            .eq('status', 'approved')
            .maybeSingle()
            
          if (vol) {
            if (vol.role === 'coordinator') {
              isOrg = true
            } else if (vol.can_scan) {
              isScan = true
            }
          }
        }
      }

      if (!isOrg && !isScan) {
        router.push(`/events/${eventId}`)
        return
      }

      if (isScan && !isOrg) {
        setIsScannerOnly(true)
        setActiveTab('scanner')
      }

      setEvent(result.event)
      setIsTeamEventChecked(!!result.event.is_team_event)
      setLoading(false)

      getEventReport(eventId).then(rep => setEventReport(rep)).catch(() => {})
    }
    load()
  }, [eventId, router, sessionUserId])

  useEffect(() => {
    if (activeTab === 'volunteers' || activeTab === 'settings') {
      setLoadingVols(true)
      fetchEventVolunteers(eventId).then(res => {
        setVolunteers(res.volunteers || [])
        setLoadingVols(false)
      })
    }
    if (activeTab === 'scanner') {
      setLoadingCheckIn(true)
      Promise.all([
        fetchEventAttendees(eventId),
        fetchDailyAttendanceLogs(eventId, new Date().toISOString().split('T')[0])
      ]).then(([attRes, logRes]) => {
        setCheckedInList(attRes.checkedIn || [])
        setDailyLogs(logRes.logs || [])
        setLoadingCheckIn(false)
      })
    }
    if (activeTab === 'certificates') {
      setLoadingCerts(true)
      fetchEventCertificates(eventId).then(res => {
        setCertificates(res.certificates || [])
        setLoadingCerts(false)
      })
      // Pre-load attendees for issuing certs
      if (checkedInList.length === 0) {
        fetchEventAttendees(eventId).then(res => setCheckedInList(res.checkedIn || []))
      }
    }
    if (activeTab === 'teams') {
      setLoadingTeams(true)
      fetchEventTeamsWithMembers(eventId).then(res => {
        setTeams(res.teams || [])
        setLoadingTeams(false)
      })
    }
    if (activeTab === 'winners') {
      setLoadingWinners(true)
      fetchEventWinners(eventId).then(res => {
        setWinners(res.winners || [])
        setLoadingWinners(false)
      })
      // Pre-load candidates for dropdown
      if (event?.is_team_event && teams.length === 0) {
        fetchEventTeamsWithMembers(eventId).then(res => setTeams(res.teams || []))
      } else if (!event?.is_team_event && checkedInList.length === 0) {
        fetchEventAttendees(eventId).then(res => setCheckedInList(res.checkedIn || []))
      }
    }
    if (activeTab === 'broadcast') {
      setLoadingBroadcasts(true)
      getEventBroadcasts(eventId).then(data => {
        setBroadcasts(data)
        setLoadingBroadcasts(false)
      }).catch(() => setLoadingBroadcasts(false))
    }
    if (activeTab === 'daily-attendance') {
      setLoadingDaily(true)
      Promise.all([
        fetchAllEventRegistrations(eventId),
        fetchDailyAttendanceLogs(eventId, selectedDate)
      ]).then(([regs, logs]) => {
        setAllRegistrations(regs.registrations || [])
        setDailyLogs(logs.logs || [])
        setLoadingDaily(false)
      })
    }
    if (activeTab === 'schedule') {
      setLoadingSchedule(true)
      fetchEventSchedule(eventId).then(res => {
        setSchedule(res.schedule || [])
        setLoadingSchedule(false)
      })
    }
  }, [activeTab, eventId, event?.is_team_event, selectedDate])

  useEffect(() => {
    if (activeTab !== 'broadcast' || !eventId) return

    let channel: any
    let supabaseClient: any

    async function initRealtime() {
      const { createClient } = await import('@/lib/supabase/client')
      const supabase = createClient()
      supabaseClient = supabase

      channel = supabase
        .channel(`event-manage-broadcasts-${eventId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'broadcast_messages',
          },
          (payload) => {
            const msg = payload.new as any
            if (msg.target_type === 'event_participants' && msg.target_id === eventId) {
              if (payload.eventType === 'INSERT') {
                setBroadcasts((prev) => {
                  if (prev.some((m) => m.id === msg.id)) return prev
                  return [msg, ...prev]
                })
              } else if (payload.eventType === 'UPDATE') {
                setBroadcasts((prev) => {
                  const idx = prev.findIndex((m) => m.id === msg.id)
                  if (idx !== -1) {
                    const copy = [...prev]
                    copy[idx] = msg
                    return copy
                  }
                  return [msg, ...prev]
                })
              }
            }
          }
        )
        .subscribe()
    }

    initRealtime()

    return () => {
      if (channel && supabaseClient) {
        supabaseClient.removeChannel(channel)
      }
    }
  }, [activeTab, eventId])

  async function handleProcessVolunteer(volId: string, status: 'approved' | 'rejected') {
    const res = await processVolunteer(volId, status)
    if (res.error) toast.error(res.error)
    else {
      setVolunteers(prev => prev.map(v => v.id === volId ? { ...v, status } : v))
      toast.success(`Volunteer ${status}`)
    }
  }

  async function handleToggleScannerAccess(volId: string, currentStatus: boolean) {
    const res = await updateVolunteerAccess(volId, !currentStatus)
    if (res.error) toast.error(res.error)
    else {
      setVolunteers(prev => prev.map(v => v.id === volId ? { ...v, can_scan: !currentStatus } : v))
      toast.success(!currentStatus ? 'Scanner access granted' : 'Scanner access revoked')
    }
  }

  async function handleVolunteerCheckIn(volId: string) {
    const res = await markVolunteerCheckIn(volId)
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Volunteer checked in! ✅')
      fetchEventVolunteers(eventId).then(r => setVolunteers(r.volunteers || []))
    }
  }

  async function handleVolunteerCheckOut(volId: string) {
    const res = await markVolunteerCheckOut(volId)
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Volunteer checked out! 👋')
      fetchEventVolunteers(eventId).then(r => setVolunteers(r.volunteers || []))
    }
  }


  // Students present either the event ticket QR ({ eventId, userId }) or the
  // Digital ID card QR ({ type: 'CAMPUS_ID', id }). Accept both, and when we
  // reject one say exactly why — a bare "invalid QR" is undebuggable in the field.
  function readScannedUserId(text: string): { userId: string } | { reason: string } {
    let payload: any
    try {
      payload = JSON.parse(text)
    } catch {
      return { reason: `Not a CampusDex QR — ask them to open this event and tap Show Ticket. (read: "${text.slice(0, 40)}")` }
    }
    if (payload?.eventId && payload.eventId !== eventId) {
      return { reason: 'That ticket is for a different event — ask them to open this event and tap Show Ticket.' }
    }
    const userId = payload?.userId || (payload?.type === 'CAMPUS_ID' ? payload.id : null)
    if (!userId) {
      return { reason: 'Ticket has no user ID — ask them to reload the ticket and try again.' }
    }
    return { userId }
  }

  async function handleScan(text: string) {
    const parsed = readScannedUserId(text)
    if ('reason' in parsed) {
      console.warn('[scan] rejected QR:', text)
      toast.error(parsed.reason)
      return
    }
    const scannedUserId = parsed.userId

    toast.info('Scanning ticket...')
    const date = new Date().toISOString().split('T')[0]

    let res
    try {
      res = await processSmartScan(eventId, scannedUserId, date, scannerMode)
    } catch (e) {
      toast.error(`Couldn't reach the server - check the connection and scan again. (${e instanceof Error ? e.message : String(e)})`)
      return
    }

    if (res.error) {
      // processSmartScan hands back Postgres messages verbatim; nobody at a gate
      // can act on "violates row-level security policy", so label those instead.
      toast.error(DB_NOISE.test(res.error)
        ? `Check-in failed on the server - send this to the organiser. (${res.error})`
        : res.error)
      return
    }
    if (res.status === 'checked_in') toast.success('Successfully checked in! ✅')
    else if (res.status === 'checked_out') toast.success('Successfully checked out! 👋')
    else if (res.status === 'already_completed') toast.warning('Attendance already completed for today!')

    fetchEventAttendees(eventId).then(r => setCheckedInList(r.checkedIn || []))
    fetchDailyAttendanceLogs(eventId, date).then(r => setDailyLogs(r.logs || []))
  }

  async function handleIssueCertificate(userId: string, isVolunteer: boolean) {
    if (event.certificate_template_url) {
      toast.info('Generating dynamic certificate...')
      try {
        const res = await fetch(`/api/events/${eventId}/issue-certificates`, { 
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, isVolunteer })
        })
        if (!res.ok) {
          const errText = await res.text()
          const isHtml = errText.trim().startsWith('<')
          throw new Error(isHtml ? `Server error (${res.status} ${res.statusText})` : errText)
        }
        toast.success('Successfully generated certificate!')
        fetchEventCertificates(eventId).then(r => setCertificates(r.certificates || []))
      } catch (e: any) {
        toast.error(e.message || 'Failed to generate certificate')
      }
      return
    }

    const title = isVolunteer ? `Certificate of Volunteering: ${event.title}` : `Certificate of Participation: ${event.title}`
    const desc = isVolunteer ? `Awarded for dedicated volunteer service at ${event.title}.` : `Awarded for actively participating in ${event.title}.`
    const res = await issueCertificate(eventId, userId, title, desc)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success('Certificate issued!')
    setCertificates(prev => [...prev, res.data])
  }

  async function handleUpdateGeneralDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const title = (formData.get('title') as string || '').trim()
    const location = (formData.get('location') as string || '').trim()
    const organizer_name = (formData.get('organizer_name') as string || '').trim() || null
    const description = (formData.get('description') as string || '').trim()

    if (!title || !description || !location) {
      toast.error('Please fill in Title, Location, and Description')
      return
    }

    setIsUpdatingGeneral(true)
    const updates = { title, location, organizer_name, description }
    const res = await updateEventDetails(eventId, updates)
    setIsUpdatingGeneral(false)

    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('General event info updated successfully!')
      setEvent((prev: any) => ({ ...prev, ...updates }))
    }
  }

  async function handleUpdateCapacityAndRules(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const rawMax = formData.get('max_attendees') as string
    const max_attendees = rawMax && parseInt(rawMax) > 0 ? parseInt(rawMax) : null
    const category = formData.get('category') as string || 'competitive'
    const is_club_only = formData.get('is_club_only') === 'on'
    const checkin_only = formData.get('checkin_only') === 'on'
    const require_daily_attendance = formData.get('require_daily_attendance') === 'on'
    const is_team_event = formData.get('is_team_event') === 'on'
    const min_team_size = parseInt(formData.get('min_team_size') as string) || 1
    const rawMaxTeam = formData.get('max_team_size') as string
    const max_team_size = rawMaxTeam && parseInt(rawMaxTeam) > 0 ? parseInt(rawMaxTeam) : null

    setIsUpdatingCapacity(true)
    const updates = {
      max_attendees,
      category,
      is_club_only,
      checkin_only,
      require_daily_attendance,
      is_team_event,
      min_team_size,
      max_team_size
    }
    const res = await updateEventDetails(eventId, updates)
    setIsUpdatingCapacity(false)

    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Capacity & registration rules updated!')
      setEvent((prev: any) => ({ ...prev, ...updates }))
    }
  }

  async function handleUpdateCategory(newCategory: string) {
    const res = await updateEventCategory(eventId, newCategory)
    if (res.error) toast.error(res.error)
    else {
      setEvent({ ...event, category: newCategory })
      toast.success('Event category updated successfully!')
    }
  }

  async function handleUpdateTiming(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    // datetime-local values are in the browser's zone with no offset; convert
    // to ISO/UTC here, otherwise Postgres stores the wall-clock time as UTC.
    const start_date = new Date(formData.get('start_date') as string).toISOString()
    const end_date = new Date(formData.get('end_date') as string).toISOString()
    
    if (new Date(start_date) > new Date(end_date)) {
      toast.error('End date cannot be before start date')
      return
    }

    setIsUpdatingTiming(true)
    const res = await updateEventTiming(eventId, start_date, end_date)
    setIsUpdatingTiming(false)

    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Event duration updated!')
      setEvent((prev: any) => ({ ...prev, start_date, end_date }))
    }
  }

  async function handleGrantCoordinatorAccess(e: React.FormEvent) {
    e.preventDefault()
    if (!facultyIdentifier.trim()) return
    setIsGrantingAccess(true)
    const res = await grantCoordinatorAccess(eventId, facultyIdentifier.trim())
    setIsGrantingAccess(false)
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Coordinator access granted successfully!')
      setFacultyIdentifier('')
      fetchEventVolunteers(eventId).then(r => setVolunteers(r.volunteers || []))
    }
  }

  async function handleUpdateBanner(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be less than 5MB')
      return
    }

    setIsUpdatingBanner(true)
    const formData = new FormData()
    formData.append('banner', file)
    
    const res = await updateEventBanner(eventId, formData)
    setIsUpdatingBanner(false)
    
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Banner updated successfully!')
      setEvent((prev: any) => ({ ...prev, banner_url: res.banner_url }))
    }
  }

  async function handleDeleteEvent() {
    if (!window.confirm('Are you sure you want to delete this event? This action cannot be undone and will remove all registrations, attendees, and teams associated with it.')) return
    
    setIsDeleting(true)
    const res = await deleteEvent(eventId)
    setIsDeleting(false)
    
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Event deleted successfully!')
      router.push('/events')
    }
  }

  async function handleIssueAllCertificates(type: 'participants' | 'volunteers') {
    setIssuingAllCerts(true)
    
    const isVolunteer = type === 'volunteers'
    const title = isVolunteer ? `Certificate of Volunteering: ${event.title}` : `Certificate of Participation: ${event.title}`
    const desc = isVolunteer ? `Awarded for dedicated volunteer service at ${event.title}.` : `Awarded for actively participating in ${event.title}.`
    
    let targets: any[] = []
    const isCheckinOnly = !!event?.checkin_only
    if (isVolunteer) {
      targets = volunteers.filter(v => 
        v.status === 'approved' && 
        (isCheckinOnly ? !!v.check_in_time : (!!v.check_in_time && !!v.check_out_time)) && 
        !certificates.some(c => c.user_id === v.user_id)
      )
    } else {
      targets = checkedInList.filter(a => {
        const log = dailyLogs.find(l => l.user_id === a.user_id)
        const checkIn = a.check_in_time || log?.check_in_time
        const checkOut = a.check_out_time || log?.check_out_time
        const isPresent = isCheckinOnly ? !!checkIn : (!!checkIn && !!checkOut)
        return isPresent && !certificates.some(c => c.user_id === a.user_id)
      })
    }

    if (targets.length === 0) {
      toast.info(`All ${type} have been issued certificates already.`)
      setIssuingAllCerts(false)
      return
    }

    toast.info(`Issuing ${targets.length} certificates...`)

    try {
      let successCount = 0
      let lastError = ''

      if (event.certificate_template_url) {
        // Dynamic certificates with template: process one by one to respect Cloudflare Worker resource limits (128MB RAM / CPU limit)
        for (let i = 0; i < targets.length; i++) {
          const target = targets[i]
          toast.loading(`Generating certificate (${i + 1}/${targets.length})...`, { id: 'bulk-cert-toast' })
          try {
            const res = await fetch(`/api/events/${eventId}/issue-certificates`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: target.user_id, isVolunteer, title, description: desc }),
            })
            if (res.ok) {
              successCount++
            } else {
              const errText = await res.text()
              const isHtml = errText.trim().startsWith('<')
              const msg = isHtml ? `Server error (${res.status} ${res.statusText})` : errText
              console.error(`Failed to issue certificate for ${target.user_id}:`, msg)
              lastError = msg
            }
          } catch (err: any) {
            const msg = err?.message || 'Network error'
            console.error(`Error issuing certificate for ${target.user_id}:`, err)
            lastError = msg
          }
        }
        toast.dismiss('bulk-cert-toast')
      } else {
        // Fallback to text-based certificates: issue in batches of 5
        for (let i = 0; i < targets.length; i += 5) {
          const batch = targets.slice(i, i + 5)
          await Promise.all(batch.map(async (target) => {
            const res = await issueCertificate(eventId, target.user_id, title, desc)
            if (!res.error || res.error === 'Certificate already issued for this user') {
              successCount++
            } else {
              lastError = res.error
            }
          }))
        }
      }

      if (successCount === 0) {
        toast.error(lastError ? `Failed to issue certificates: ${lastError}` : 'Failed to issue certificates.')
      } else if (successCount < targets.length) {
        toast.warning(`Issued ${successCount} of ${targets.length} certificates (${targets.length - successCount} failed).`)
      } else {
        toast.success(`Successfully issued ${successCount} certificate(s)!`)
      }
      fetchEventCertificates(eventId).then(r => setCertificates(r.certificates || []))
    } catch (e: any) {
      toast.error(e?.message || 'An error occurred during bulk issuance.')
    } finally {
      toast.dismiss('bulk-cert-toast')
      setIssuingAllCerts(false)
    }
  }

  async function handleResetCertificates() {
    if (!window.confirm('Are you sure you want to reset and delete ALL issued certificates for this event? This action cannot be undone.')) return
    
    setIssuingAllCerts(true)
    try {
      const res = await resetEventCertificates(eventId)
      if (res.error) throw new Error(res.error)
      toast.success('Successfully reset all certificates!')
      setCertificates([])
    } catch (e: any) {
      toast.error(e.message || 'Failed to reset certificates.')
    } finally {
      setIssuingAllCerts(false)
    }
  }

  async function handleAssignWinner(placement: number, subjectId: string) {
    if (!subjectId) return
    const payload = event.is_team_event ? { teamId: subjectId } : { userId: subjectId }
    const res = await markEventWinner(eventId, placement, payload)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Winner assigned!')
      fetchEventWinners(eventId).then(r => setWinners(r.winners || []))
    }
  }

  async function handleRemoveWinner(placement: number) {
    const res = await removeEventWinner(eventId, placement)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Winner removed')
      fetchEventWinners(eventId).then(r => setWinners(r.winners || []))
    }
  }

  async function handleExportExcel(teamsOnly = false) {
    setExporting(true)
    try {
      const [
        { registrations, attendees },
        logsRes,
        schedRes,
        volsRes,
        teamsRes,
        winnersRes
      ] = await Promise.all([
        fetchAllEventRegistrations(eventId),
        fetchAllDailyAttendanceLogs(eventId),
        fetchEventSchedule(eventId),
        fetchEventVolunteers(eventId),
        event?.is_team_event ? fetchEventTeamsWithMembers(eventId) : Promise.resolve({ teams: [] }),
        fetchEventWinners(eventId)
      ])
      
      const attendeesMap = new Map((attendees || []).map((a: any) => [a.user_id, a]))
      const vols = volsRes.volunteers || []
      const eventTeams = teamsRes.teams || []
      const eventWinners = winnersRes.winners || []
      
      // Group daily attendance logs by user_id
      const dailyLogsMap = new Map<string, any[]>()
      const allLogs = logsRes.logs || []
      allLogs.forEach((log: any) => {
        const userLogs = dailyLogsMap.get(log.user_id) || []
        userLogs.push(log)
        dailyLogsMap.set(log.user_id, userLogs)
      })
      
      const isCheckinOnly = !!event?.checkin_only

      let scheduleDates: string[] = []
      if (event?.require_daily_attendance) {
        scheduleDates = (schedRes.schedule || []).map((s: any) => s.date).sort()
      }

      const helperAttendance = (userId: string) => {
        const attendeeInfo = attendeesMap.get(userId)
        const userLogs = dailyLogsMap.get(userId) || []

        let checkInTimeStr = 'N/A'
        let checkOutTimeStr = 'N/A'

        if (userLogs.length > 0) {
          const sortedIn = userLogs.map(l => l.check_in_time).filter(Boolean).sort()
          const sortedOut = userLogs.map(l => l.check_out_time).filter(Boolean).sort()
          
          if (sortedIn.length > 0) {
            checkInTimeStr = formatISTDateTime(sortedIn[0])
          } else if (attendeeInfo?.check_in_time) {
            checkInTimeStr = formatISTDateTime(attendeeInfo.check_in_time)
          }

          if (sortedOut.length > 0) {
            checkOutTimeStr = formatISTDateTime(sortedOut[sortedOut.length - 1])
          }
        } else if (attendeeInfo?.check_in_time) {
          checkInTimeStr = formatISTDateTime(attendeeInfo.check_in_time)
        }

        const isPresent = isCheckinOnly 
          ? (checkInTimeStr !== 'N/A')
          : (checkInTimeStr !== 'N/A' && checkOutTimeStr !== 'N/A')

        const attendanceStatus = isPresent ? 'Present' : 'Absent'
        return { isPresent, attendanceStatus, checkInTimeStr, checkOutTimeStr, userLogs }
      }

      const { loadXLSX } = await import('@/lib/xlsx-loader')
      const XLSX = await loadXLSX()
      if (!XLSX) throw new Error('Excel library could not be loaded.')
      const wb = XLSX.utils.book_new()

      const setAutoWidth = (ws: any, data: any[][]) => {
        if (!data || data.length === 0) return
        const colWidths = data[0].map((_, colIdx) => {
          const maxLen = Math.max(
            ...data.map(row => {
              const val = row[colIdx]
              return val ? String(val).length : 0
            }),
            10
          )
          return { wch: Math.min(maxLen + 3, 50) }
        })
        ws['!cols'] = colWidths
      }

      // ─── 1. TEAM DETAILS & TEAM MEMBERS SHEETS (For Team Events) ───
      if (event?.is_team_event && eventTeams.length > 0) {
        // --- Sheet 1: Teams Summary ---
        const teamsSummaryHeaders = [
          'S.No',
          'Team Name',
          'Team Code',
          'Leader Name',
          'Leader Roll No',
          'Leader Email',
          'Leader Mobile',
          'Leader Department',
          'Leader Course & Sem',
          'Members Registered',
          'Max Team Size',
          'Team Members Roster (Names & Rolls)',
          'Team Attendance Summary',
          'Team Created Date'
        ]

        const teamsSummaryRows = eventTeams.map((t: any, idx: number) => {
          const members = t.event_registrations || []
          const leaderReg = members.find((r: any) => r.user_id === t.creator_id) || members[0]
          const leaderProf = leaderReg?.profiles || {}

          let presentCount = 0
          const memberListParts = members.map((r: any, mIdx: number) => {
            const p = r.profiles || {}
            const { isPresent } = helperAttendance(r.user_id)
            if (isPresent) presentCount++
            const isLeader = r.user_id === t.creator_id
            return `${mIdx + 1}. ${p.full_name || 'Unknown'}${p.roll_no ? ` (${p.roll_no})` : ''}${isLeader ? ' [Leader]' : ''}`
          })

          const attendanceSummaryStr = `${presentCount} / ${members.length} Present`

          return [
            idx + 1,
            t.name || 'N/A',
            t.code || 'N/A',
            leaderProf.full_name || 'N/A',
            leaderProf.roll_no || 'N/A',
            leaderProf.email || 'N/A',
            leaderProf.phone || 'N/A',
            leaderProf.department || 'N/A',
            leaderProf.course ? `${leaderProf.course} ${leaderProf.semester ? `(Sem ${leaderProf.semester})` : ''}` : 'N/A',
            members.length,
            event.max_team_size || 'N/A',
            memberListParts.join('; '),
            attendanceSummaryStr,
            t.created_at ? formatISTDateTime(t.created_at) : 'N/A'
          ]
        })

        const wsTeamsSummary = XLSX.utils.aoa_to_sheet([teamsSummaryHeaders, ...teamsSummaryRows])
        setAutoWidth(wsTeamsSummary, [teamsSummaryHeaders, ...teamsSummaryRows])
        XLSX.utils.book_append_sheet(wb, wsTeamsSummary, 'Teams Summary')

        // --- Sheet 2: Team Members Detailed Roster ---
        const teamRosterHeaders = [
          'S.No',
          'Team Name',
          'Team Code',
          'Member Name',
          'Team Role',
          'Roll Number',
          'Email Address',
          'Mobile Number',
          'Department',
          'Course',
          'Semester',
          'Batch',
          'Registration Date',
          'Attendance Status',
          'Check-In Time',
          'Check-Out Time'
        ]

        if (event?.require_daily_attendance) {
          scheduleDates.forEach((date, i) => {
            teamRosterHeaders.push(`Day ${i + 1} Check-In (${date})`, `Day ${i + 1} Check-Out (${date})`)
          })
        }

        const teamRosterRows: any[][] = []
        let rosterCount = 0

        eventTeams.forEach((t: any) => {
          const members = (t.event_registrations || []).slice().sort((a: any, b: any) => {
            if (a.user_id === t.creator_id) return -1
            if (b.user_id === t.creator_id) return 1
            return (a.profiles?.full_name || '').localeCompare(b.profiles?.full_name || '')
          })

          members.forEach((reg: any) => {
            rosterCount++
            const p = reg.profiles || {}
            const isLeader = reg.user_id === t.creator_id
            const { attendanceStatus, checkInTimeStr, checkOutTimeStr, userLogs } = helperAttendance(reg.user_id)

            const baseMemberRow = [
              rosterCount,
              t.name || 'N/A',
              t.code || 'N/A',
              p.full_name || 'N/A',
              isLeader ? 'Team Leader' : 'Member',
              p.roll_no || 'N/A',
              p.email || 'N/A',
              p.phone || 'N/A',
              p.department || 'N/A',
              p.course || 'N/A',
              p.semester || 'N/A',
              p.batch || 'N/A',
              reg.registered_at ? formatISTDateTime(reg.registered_at) : 'N/A',
              attendanceStatus,
              checkInTimeStr,
              checkOutTimeStr
            ]

            if (event?.require_daily_attendance) {
              scheduleDates.forEach(date => {
                const logForDay = userLogs.find((l: any) => l.date === date)
                const dayCheckIn = logForDay?.check_in_time ? formatISTTime(logForDay.check_in_time) : 'N/A'
                const dayCheckOut = logForDay?.check_out_time ? formatISTTime(logForDay.check_out_time) : 'N/A'
                baseMemberRow.push(dayCheckIn, dayCheckOut)
              })
            }

            teamRosterRows.push(baseMemberRow)
          })
        })

        const wsTeamRoster = XLSX.utils.aoa_to_sheet([teamRosterHeaders, ...teamRosterRows])
        setAutoWidth(wsTeamRoster, [teamRosterHeaders, ...teamRosterRows])
        XLSX.utils.book_append_sheet(wb, wsTeamRoster, 'Team Members Roster')
      }

      // ─── 2. ALL PARTICIPANTS SHEET ───
      if (!teamsOnly) {
        const baseParticipantHeaders = [
          'S.No',
          'Name', 
          'Roll No', 
          'Email', 
          'Phone', 
          'Department', 
          'Course', 
          'Semester', 
          'Batch',
          'Registered At', 
          'Attendance Status',
          'Check-In Time',
          'Check-Out Time'
        ]
        let participantHeaders = event.is_team_event ? [...baseParticipantHeaders, 'Team Name', 'Team Code', 'Team Role'] : baseParticipantHeaders

        if (event?.require_daily_attendance) {
          scheduleDates.forEach((date, i) => {
            participantHeaders.push(`Day ${i + 1} Check-In (${date})`, `Day ${i + 1} Check-Out (${date})`)
          })
        }
        
        const participantRows = registrations.map((reg: any, idx: number) => {
          const p = reg.profiles || {}
          const t = reg.event_teams || {}
          const isLeader = t.creator_id === reg.user_id
          const { attendanceStatus, checkInTimeStr, checkOutTimeStr, userLogs } = helperAttendance(reg.user_id)
          
          const baseRow = [
            idx + 1,
            p.full_name || 'N/A',
            p.roll_no || 'N/A',
            p.email || 'N/A',
            p.phone || 'N/A',
            p.department || 'N/A',
            p.course || 'N/A',
            p.semester || 'N/A',
            p.batch || 'N/A',
            formatISTDateTime(reg.registered_at),
            attendanceStatus,
            checkInTimeStr,
            checkOutTimeStr
          ]

          let row = event.is_team_event ? [...baseRow, t.name || 'N/A', t.code || 'N/A', isLeader ? 'Leader' : 'Member'] : baseRow

          if (event?.require_daily_attendance) {
            scheduleDates.forEach(date => {
              const logForDay = userLogs.find((l: any) => l.date === date)
              const dayCheckIn = logForDay?.check_in_time ? formatISTTime(logForDay.check_in_time) : 'N/A'
              const dayCheckOut = logForDay?.check_out_time ? formatISTTime(logForDay.check_out_time) : 'N/A'
              row.push(dayCheckIn, dayCheckOut)
            })
          }

          return row
        })

        const wsParticipants = XLSX.utils.aoa_to_sheet([participantHeaders, ...participantRows])
        setAutoWidth(wsParticipants, [participantHeaders, ...participantRows])
        XLSX.utils.book_append_sheet(wb, wsParticipants, 'All Participants')

        // ─── 3. VOLUNTEERS SHEET ───
        const volunteerHeaders = [
          'S.No',
          'Name',
          'Roll No',
          'Email',
          'Phone',
          'Department',
          'Course',
          'Role',
          'Status',
          'Attendance Status',
          'Check-In Time',
          'Check-Out Time'
        ]

        const volunteerRows = vols.map((v: any, idx: number) => {
          const p = v.profiles || {}
          const checkInStr = v.check_in_time ? formatISTDateTime(v.check_in_time) : 'N/A'
          const checkOutStr = v.check_out_time ? formatISTDateTime(v.check_out_time) : 'N/A'
          
          const isPresent = isCheckinOnly
            ? !!v.check_in_time
            : (!!v.check_in_time && !!v.check_out_time)

          const attendanceStatus = isPresent ? 'Present' : 'Absent'

          return [
            idx + 1,
            p.full_name || 'N/A',
            p.roll_no || 'N/A',
            p.email || 'N/A',
            p.phone || 'N/A',
            p.department || 'N/A',
            p.course || 'N/A',
            v.role || 'volunteer',
            (v.status || 'pending').toUpperCase(),
            attendanceStatus,
            checkInStr,
            checkOutStr
          ]
        })

        const wsVolunteers = XLSX.utils.aoa_to_sheet([volunteerHeaders, ...volunteerRows])
        setAutoWidth(wsVolunteers, [volunteerHeaders, ...volunteerRows])
        XLSX.utils.book_append_sheet(wb, wsVolunteers, 'Volunteers')

        // ─── 4. WINNERS SHEET (If any) ───
        if (eventWinners.length > 0) {
          const winnerHeaders = ['Placement', 'Title', 'Team / Participant Name', 'Team Code / Roll No', 'Leader / Member Details', 'Announced At']
          const winnerRows = eventWinners.map((w: any) => {
            const placementStr = w.placement === 1 ? '1st Place' : w.placement === 2 ? '2nd Place' : w.placement === 3 ? '3rd Place' : `${w.placement}th`
            return [
              placementStr,
              w.title || 'Winner',
              w.team_name || w.profiles?.full_name || 'N/A',
              w.team_code || w.profiles?.roll_no || 'N/A',
              w.profiles?.full_name ? `${w.profiles.full_name} (${w.profiles.roll_no || w.profiles.email})` : 'N/A',
              w.created_at ? formatISTDateTime(w.created_at) : 'N/A'
            ]
          })
          const wsWinners = XLSX.utils.aoa_to_sheet([winnerHeaders, ...winnerRows])
          setAutoWidth(wsWinners, [winnerHeaders, ...winnerRows])
          XLSX.utils.book_append_sheet(wb, wsWinners, 'Winners')
        }
      }

      // Write and download Excel workbook
      const cleanTitle = event.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()
      const fileName = teamsOnly 
        ? `${cleanTitle}_teams_details.xlsx` 
        : `${cleanTitle}_event_report.xlsx`

      XLSX.writeFile(wb, fileName)
      toast.success(teamsOnly ? 'Team details Excel sheet exported successfully!' : 'Event report Excel sheet exported successfully!')
    } catch (e) {
      console.error(e)
      toast.error('Failed to export Excel spreadsheet')
    } finally {
      setExporting(false)
    }
  }

  async function handleGenerateReport() {
    setGeneratingReport(true)
    setShowReportModal(false)
    try {
      const res = await fetch('/api/ai/event-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, userPrompt: reportInstructions })
      })
      if (res.status === 429) {
        throw new Error(`Too many requests. Try again in ${res.headers.get('Retry-After') || '10'} seconds.`)
      }
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to generate report')
      
      toast.success('Report generated successfully!')
      const updatedReport = await getEventReport(eventId)
      setEventReport(updatedReport)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setGeneratingReport(false)
    }
  }


  async function handleToggleFeedback() {
    if (!event.feedback_published) {
      // Open the modal to configure custom questions before publishing
      setCustomQuestions(event.feedback_questions || [])
      setShowFeedbackModal(true)
      return
    }
    // Close feedback
    setTogglingFeedback(true)
    try {
      const res = await publishEventFeedback(eventId, false)
      if (res.error) throw new Error(res.error)
      setEvent({ ...event, feedback_published: false })
      toast.success('Feedback form closed')
    } catch (e: any) {
      toast.error(e.message || 'Failed to close feedback')
    } finally {
      setTogglingFeedback(false)
    }
  }

  async function handlePublishFeedbackWithQuestions() {
    setTogglingFeedback(true)
    try {
      const res = await publishEventFeedback(eventId, true, customQuestions)
      if (res.error) throw new Error(res.error)
      setEvent({ ...event, feedback_published: true, feedback_questions: customQuestions })
      setShowFeedbackModal(false)
      toast.success('Feedback form published with custom questions!')
    } catch (e: any) {
      toast.error(e.message || 'Failed to publish feedback')
    } finally {
      setTogglingFeedback(false)
    }
  }

  async function handleSettleRewards() {
    setIsSettlingRewards(true)
    try {
      const res = await settleEventRewardsManually(eventId)
      if (res.error) {
        toast.error(res.error)
      } else {
        toast.success(`Rewards settled successfully for attendees and volunteers!`)
        setEvent((prev: any) => ({ ...prev, rewards_settled_at: new Date().toISOString() }))
      }
    } catch (e: any) {
      toast.error(e.message || 'Failed to settle rewards')
    } finally {
      setIsSettlingRewards(false)
    }
  }

  function addCustomQuestion() {
    setCustomQuestions(prev => [...prev, { id: crypto.randomUUID(), question: '', type: 'text' }])
  }

  function removeCustomQuestion(id: string) {
    setCustomQuestions(prev => prev.filter(q => q.id !== id))
  }

  function updateCustomQuestion(id: string, field: 'question' | 'type', value: string) {
    setCustomQuestions(prev => prev.map(q => q.id === id ? { ...q, [field]: value } : q))
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !eventReport) return

    setUploadingPhoto(true)
    try {
      // Upload to ImageKit
      const authRes = await fetch('/api/imagekit-auth')
      if (!authRes.ok) throw new Error('Failed to authenticate upload')
      const authParams = await authRes.json()

      const formData = new FormData()
      formData.append('file', file)
      formData.append('fileName', file.name)
      formData.append('folder', '/CampusDex/event-reports')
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

      // Update report_data
      const currentPhotos = eventReport.report_data?.photos || []
      const updatedPhotos = [...currentPhotos, uploadData.url]
      const updatedData = { ...eventReport.report_data, photos: updatedPhotos }
      
      const { createClient } = await import('@/lib/supabase/client')
      const supabase = createClient()
      const { error: updateError } = await supabase
        .from('event_reports')
        .update({ report_data: updatedData })
        .eq('id', eventReport.id)

      if (updateError) throw updateError
      
      setEventReport({ ...eventReport, report_data: updatedData })
      toast.success('Photo added to report')
    } catch (error: unknown) {
      toast.error('Failed to upload photo: ' + (error instanceof Error ? error.message : 'Unknown error'))
    } finally {
      setUploadingPhoto(false)
      if (e.target) e.target.value = ''
    }
  }

  async function handleSendBroadcast(e: React.FormEvent) {
    e.preventDefault()
    if (!broadcastForm.title || !broadcastForm.content) return
    setSendingBroadcast(true)
    try {
      const result = await sendEventBroadcast(eventId, broadcastForm)
      toast.success(`Broadcast sent to ${result.recipientCount} participants!`)
      setBroadcastForm({ title: '', content: '', message_type: 'general' })
      // Reload broadcasts
      getEventBroadcasts(eventId).then(data => setBroadcasts(data))
    } catch (err: any) {
      toast.error(err.message || 'Failed to send broadcast')
    } finally {
      setSendingBroadcast(false)
    }
  }

  async function handleSaveScheduleDay(e: React.FormEvent) {
    e.preventDefault()
    setSavingSchedule(true)
    const payload = {
      ...scheduleForm,
      faculty_coordinators: scheduleForm.faculty_coordinators ? scheduleForm.faculty_coordinators.split(',').map(s => s.trim()).filter(Boolean) : [],
      student_coordinators: scheduleForm.student_coordinators ? scheduleForm.student_coordinators.split(',').map(s => s.trim()).filter(Boolean) : []
    }
    const res = await upsertScheduleDay(eventId, payload)
    setSavingSchedule(false)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Schedule day saved successfully!')
      setIsEditingSchedule(false)
      setScheduleForm({ date: '', day_title: '', description: '', speaker: '', start_time: '', end_time: '', faculty_coordinators: '', student_coordinators: '' })
      fetchEventSchedule(eventId).then(r => setSchedule(r.schedule || []))
    }
  }

  async function handleRenameTeam(team: any) {
    const name = window.prompt('New team name', team.name)
    if (!name || name.trim() === team.name) return
    const res = await renameEventTeam(eventId, team.id, name)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Team renamed!')
      fetchEventTeamsWithMembers(eventId).then(r => setTeams(r.teams || []))
    }
  }

  async function handleDeleteTeam(team: any) {
    if (!window.confirm(`Remove team "${team.name}"? This also cancels the registration of all its members and cannot be undone.`)) return
    const res = await deleteEventTeam(eventId, team.id)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Team removed!')
      fetchEventTeamsWithMembers(eventId).then(r => setTeams(r.teams || []))
      fetchEventWinners(eventId).then(r => setWinners(r.winners || []))
    }
  }

  async function handleDeleteScheduleDay(date: string) {
    if (!window.confirm('Are you sure you want to delete this schedule day?')) return
    const res = await deleteScheduleDay(eventId, date)
    if (res.error) toast.error(res.error)
    else {
      toast.success('Schedule day deleted!')
      fetchEventSchedule(eventId).then(r => setSchedule(r.schedule || []))
    }
  }

  const studentVolunteers = volunteers.filter(v => v.profiles?.role !== 'faculty' && v.profiles?.role !== 'admin')
  const facultyCoordinators = volunteers.filter(v => (v.profiles?.role === 'faculty' || v.profiles?.role === 'admin') && v.status === 'approved')
  const grantedCoordinators = volunteers.filter(v => v.role === 'coordinator' && v.status === 'approved')

  if (loading) return <div className="max-w-4xl mx-auto p-6"><div className="glass h-64 rounded-2xl animate-pulse" /></div>
  if (!event) return null

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href={`/events/${eventId}`} className="w-10 h-10 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.6)] shadow-sm hover:shadow-md hover:bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--foreground))] transition-all inline-flex items-center justify-center cursor-pointer shrink-0" title="Back to Event Details">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Settings className="w-6 h-6 text-blue-400" />
            Manage Event
          </h1>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">{event.title}</p>
        </div>
      </div>

      {!isScannerOnly && (
        <div className="flex gap-2 p-1 glass rounded-xl overflow-x-auto">
          <button onClick={() => setActiveTab('overview')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'overview' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>Overview</button>
          <button onClick={() => setActiveTab('settings')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'settings' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
            <div className="flex items-center justify-center gap-2"><Settings className="w-4 h-4" /> Settings</div>
          </button>
          <button onClick={() => setActiveTab('scanner')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'scanner' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
            <div className="flex items-center justify-center gap-2"><QrCode className="w-4 h-4" /> QR Scanner</div>
          </button>
          <button onClick={() => setActiveTab('volunteers')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'volunteers' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
            <div className="flex items-center justify-center gap-2"><HandHeart className="w-4 h-4" /> Volunteers</div>
          </button>
          <button onClick={() => setActiveTab('certificates')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'certificates' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
            <div className="flex items-center justify-center gap-2"><Award className="w-4 h-4" /> Certificates</div>
          </button>
          {event.is_team_event && (
            <button onClick={() => setActiveTab('teams')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'teams' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
              <div className="flex items-center justify-center gap-2"><Users className="w-4 h-4" /> Teams</div>
            </button>
          )}
          {(!event?.category || event.category === 'competitive') && (
            <button onClick={() => setActiveTab('winners')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'winners' ? 'bg-amber-500 text-white shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
              <div className="flex items-center justify-center gap-2"><Trophy className="w-4 h-4" /> Winners</div>
            </button>
          )}
          <button onClick={() => setActiveTab('broadcast')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'broadcast' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
            <div className="flex items-center justify-center gap-2"><Megaphone className="w-4 h-4" /> Broadcast</div>
          </button>
          {event?.require_daily_attendance && (
            <>
              <button onClick={() => setActiveTab('schedule')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'schedule' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
                <div className="flex items-center justify-center gap-2"><Calendar className="w-4 h-4" /> Schedule</div>
              </button>
              <button onClick={() => setActiveTab('daily-attendance')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'daily-attendance' ? 'bg-[hsl(var(--background))] shadow-sm' : 'text-[hsl(var(--muted-foreground))]'}`}>
                <div className="flex items-center justify-center gap-2"><ClipboardCheck className="w-4 h-4" /> Daily Checks</div>
              </button>
            </>
          )}
        </div>
      )}
      {isScannerOnly && (
        <div className="flex gap-2 p-1 glass rounded-xl overflow-x-auto">
          <button onClick={() => setActiveTab('scanner')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'scanner' ? 'bg-[hsl(var(--background))] shadow-sm' : ''}`}>
            <div className="flex items-center justify-center gap-2"><QrCode className="w-4 h-4" /> QR Scanner</div>
          </button>
          {event?.require_daily_attendance && (
            <button onClick={() => setActiveTab('daily-attendance')} className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium whitespace-nowrap ${activeTab === 'daily-attendance' ? 'bg-[hsl(var(--background))] shadow-sm' : ''}`}>
              <div className="flex items-center justify-center gap-2"><ClipboardCheck className="w-4 h-4" /> Daily Checks</div>
            </button>
          )}
        </div>
      )}

      <div className="glass rounded-2xl p-6 min-h-[400px]">
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[hsl(var(--border)/0.5)]">
              <div>
                <h2 className="text-xl font-bold text-[hsl(var(--foreground))]">Event Overview</h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">Real-time metrics and administration controls</p>
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <button
                  onClick={handleToggleFeedback}
                  disabled={togglingFeedback}
                  className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all disabled:opacity-50 active:scale-[0.98] cursor-pointer ${
                    event.feedback_published
                      ? 'bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 border border-rose-200/50 dark:border-rose-500/25'
                      : 'bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 border border-blue-200/50 dark:border-blue-500/25'
                  }`}
                >
                  {togglingFeedback ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquare className="w-4 h-4" />}
                  {event.feedback_published ? 'Close Feedback' : 'Publish Feedback'}
                </button>
                <button
                  onClick={() => setShowDocxModal(true)}
                  className="px-4 py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-violet-500/10 hover:shadow-lg hover:shadow-violet-500/20 active:scale-[0.98] cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Generate DOCX
                </button>
                <button
                  onClick={() => handleExportExcel(false)}
                  disabled={exporting}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-emerald-500/10 hover:shadow-lg hover:shadow-emerald-500/20 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                  Export Excel Report
                </button>
                {event.rewards_settled_at ? (
                  <div className="px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                    <Check className="w-4 h-4 text-emerald-600" />
                    Rewards Settled
                  </div>
                ) : new Date(event.end_date) < new Date() ? (
                  <button
                    onClick={handleSettleRewards}
                    disabled={isSettlingRewards}
                    className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-amber-500/20 hover:shadow-lg active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                  >
                    {isSettlingRewards ? <Loader2 className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4" />}
                    Settle Rewards
                  </button>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Registrations */}
              <div className="relative group overflow-hidden rounded-2xl p-5 border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-2xl font-black tracking-tight text-[hsl(var(--foreground))]">{event.registered_count}</p>
                    <p className="text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Registrations</p>
                  </div>
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-blue-500/10 text-blue-500 dark:bg-blue-500/20 dark:text-blue-400 shrink-0">
                    <Users className="w-6 h-6" strokeWidth={1.5} />
                  </div>
                </div>
              </div>

              {/* Capacity */}
              <div className="relative group overflow-hidden rounded-2xl p-5 border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-2xl font-black tracking-tight text-[hsl(var(--foreground))]">{event.max_attendees || '∞'}</p>
                    <p className="text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Capacity</p>
                  </div>
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-emerald-500/10 text-emerald-500 dark:bg-emerald-500/20 dark:text-emerald-400 shrink-0">
                    <Award className="w-6 h-6" strokeWidth={1.5} />
                  </div>
                </div>
              </div>

              {/* Volunteers */}
              <div className="relative group overflow-hidden rounded-2xl p-5 border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-2xl font-black tracking-tight text-[hsl(var(--foreground))]">{volunteers.length}</p>
                    <p className="text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Volunteers</p>
                  </div>
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-amber-500/10 text-amber-500 dark:bg-amber-500/20 dark:text-amber-400 shrink-0">
                    <HandHeart className="w-6 h-6" strokeWidth={1.5} />
                  </div>
                </div>
              </div>

              {/* Checked-In */}
              <div className="relative group overflow-hidden rounded-2xl p-5 border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300">
                <div className="absolute inset-0 bg-gradient-to-br from-sky-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-2xl font-black tracking-tight text-[hsl(var(--foreground))]">{checkedInList.length}</p>
                    <p className="text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Checked-In</p>
                  </div>
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-sky-500/10 text-sky-500 dark:bg-sky-500/20 dark:text-sky-400 shrink-0">
                    <ClipboardCheck className="w-6 h-6" strokeWidth={1.5} />
                  </div>
                </div>
              </div>
            </div>

            {event.max_attendees && (
              <div className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm">
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="font-bold text-[hsl(var(--muted-foreground))]">Registration Fill Rate</span>
                  <span className="font-extrabold text-blue-500">{Math.round((event.registered_count / event.max_attendees) * 100)}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[hsl(var(--muted))] overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-600 transition-all duration-500" style={{ width: `${Math.min((event.registered_count / event.max_attendees) * 100, 100)}%` }} />
                </div>
              </div>
            )}

            {eventReport && eventReport.status === 'completed' && (
              <div className="mt-8">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
                  <h3 className="text-lg font-bold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-purple-500 shrink-0" />
                    <span className="break-words">AI Post-Event Analysis</span>
                  </h3>
                  <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                    <label className="cursor-pointer px-4 py-2 bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] rounded-xl text-sm font-medium flex items-center gap-2 transition-colors">
                      {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                      Add Photo
                      <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
                    </label>
                    <button onClick={() => window.print()} className="px-4 py-2 bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] rounded-xl text-sm font-medium flex items-center gap-2 transition-colors">
                      <Printer className="w-4 h-4" /> Print PDF
                    </button>
                  </div>
                </div>

                <div ref={reportRef} className="print:m-0 print:p-12 p-6 rounded-2xl border-2 border-[hsl(var(--border))] bg-white dark:bg-black text-black dark:text-white print:text-black print:bg-white relative overflow-hidden print-document font-sans">
                  {/* Print Styles */}
                  <style dangerouslySetInnerHTML={{__html: `
                    @media print {
                      @page { margin: 1in; size: A4; }
                      body { 
                        -webkit-print-color-adjust: exact !important; 
                        print-color-adjust: exact !important; 
                        background: white; 
                      }
                      body * { visibility: hidden; }
                      .print-document, .print-document * { visibility: visible; }
                      .print-document { 
                        position: absolute; left: 0; top: 0; width: 100%; min-height: 100vh; 
                        border: none !important; box-shadow: none !important; 
                        font-family: 'Times New Roman', Times, serif !important;
                        padding: 0 !important;
                        color: #000 !important;
                        background: white !important;
                      }
                      
                      /* Brand Elements */
                      .print-header { 
                        margin-bottom: 2rem; 
                        text-align: center;
                      }
                      .print-title { 
                        font-family: 'Times New Roman', Times, serif !important;
                        font-size: 20pt !important; 
                        font-weight: bold !important; 
                        color: #000 !important; 
                        text-transform: uppercase;
                        margin-bottom: 0.5rem;
                      }
                      .print-subtitle { 
                        font-family: 'Times New Roman', Times, serif !important;
                        font-size: 12pt !important; 
                        color: #000 !important; 
                      }
                      
                      /* Prose overrides for professional look */
                      .print-prose { 
                        max-width: 100% !important; 
                        font-size: 12pt !important; 
                        line-height: 1.5 !important; 
                        color: #000 !important; 
                        text-align: justify !important;
                      }
                      .print-prose * {
                        color: #000 !important;
                      }
                      .print-prose h2, .print-prose h3, .print-prose h4 { 
                        font-family: 'Times New Roman', Times, serif !important;
                        color: #000 !important; 
                        font-weight: bold !important; 
                        margin-top: 1.5rem !important; 
                        margin-bottom: 0.5rem !important;
                        border: none !important;
                      }
                      .print-prose table {
                        width: 100% !important;
                        border-collapse: collapse !important;
                        margin-top: 1.5rem !important;
                      }
                      .print-prose th, .print-prose td {
                        border: 1px solid #000 !important;
                        padding: 8px !important;
                      }
                      .print-prose strong { color: #000 !important; font-weight: bold !important; }
                      .print-prose ul { margin-top: 0.5rem !important; margin-bottom: 1rem !important; padding-left: 20px !important; }
                      .print-prose li { margin-bottom: 0.25rem !important; }
                      
                      /* Metrics */
                      .print-metrics { 
                        margin-top: 2rem !important; 
                        padding-top: 1rem !important; 
                        border-top: 1px solid #000 !important;
                        page-break-inside: avoid; 
                      }
                      .print-metrics h4 {
                        font-family: 'Times New Roman', Times, serif !important;
                        font-size: 14pt !important; 
                        color: #000 !important; 
                        font-weight: bold !important; 
                        margin-bottom: 1rem !important;
                      }
                      .print-metric-list {
                        list-style-type: none !important;
                        padding-left: 0 !important;
                        margin: 0 !important;
                      }
                      .print-metric-list li {
                        font-size: 12pt !important;
                        margin-bottom: 0.5rem !important;
                        color: #000 !important;
                      }
                      .print-metric-list strong {
                        font-weight: bold !important;
                        color: #000 !important;
                      }
                      
                      /* Photos */
                      .print-photos { margin-top: 2rem !important; page-break-inside: avoid; }
                      .print-photos h4 { 
                        font-family: 'Times New Roman', Times, serif !important;
                        font-size: 14pt !important; 
                        color: #000 !important; 
                        font-weight: bold !important; 
                        margin-bottom: 1rem !important; 
                      }
                      .print-photo-grid { display: grid !important; grid-template-columns: repeat(2, 1fr) !important; gap: 1rem !important; }
                      .print-photo-box { border-radius: 0 !important; overflow: hidden !important; border: 1px solid #000 !important; }
                      .print-photo-box img { width: 100% !important; height: auto !important; aspect-ratio: 16/9; object-fit: cover; }
                    }
                  `}} />
                  
              <div className="text-center mb-8 print-header print:text-center print:block">
                    <h1 className="text-3xl font-black mb-2 uppercase tracking-tight print-title">{event.title}</h1>
                    <p className="text-gray-500 dark:text-gray-400 font-medium text-sm print-subtitle">Post-Event Report</p>
                    <p className="hidden print:block text-sm mt-1 print-subtitle">Date Generated: {formatISTDate(eventReport.created_at)}</p>
                  </div>
                  
                  <div className="prose prose-sm dark:prose-invert max-w-none mb-8 print-prose">
                    <ReactMarkdown>{eventReport.ai_summary}</ReactMarkdown>

                    <h3 className="text-xl font-bold mt-12 mb-4 border-b pb-2">Formal Event Report Preview</h3>
                    <div className="border border-[hsl(var(--border))] print:border-black rounded-lg overflow-hidden my-6">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead>
                          <tr className="bg-[hsl(var(--muted)/0.5)] print:bg-gray-100 border-b border-[hsl(var(--border))] print:border-black">
                            <th className="p-3 border-r border-[hsl(var(--border))] print:border-black font-bold w-16">S. No.</th>
                            <th className="p-3 border-r border-[hsl(var(--border))] print:border-black font-bold w-1/3">Particulars</th>
                            <th className="p-3 font-bold">Remarks / Details</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">1</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Name of Event / Activity</td>
                            <td className="p-3">{event.title}</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">2</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Organizing Department</td>
                            <td className="p-3">{event.clubs?.name || '--'}</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">3</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Activity Coordinator</td>
                            <td className="p-3">{event.faculty_coordinators?.[0] || event.organizer_name || '--'}</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">4</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Date and Time</td>
                            <td className="p-3">{formatISTDateTime(event.start_time || event.start_date)}</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">5</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Target Audience / Participants</td>
                            <td className="p-3">Students</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">6</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Expected Outcome</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">7</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Chief Guest / Other Guest</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">8</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Judges Detail</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">9</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Total Number of Participants</td>
                            <td className="p-3">{checkedInList.length || event.registered_count || 0}</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">10</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Results / Winners Detail</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">11</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Assessment Criteria</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">12</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Rules and Regulations</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">13</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Copy of Glimpses (News etc.)</td>
                            <td className="p-3">{event.photos?.length ? 'Photos attached in Report' : 'Not attached'}</td>
                          </tr>
                          <tr className="border-b border-[hsl(var(--border))] print:border-black">
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">14</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Bills Details</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                          <tr>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">15</td>
                            <td className="p-3 border-r border-[hsl(var(--border))] print:border-black">Items Received and Issued</td>
                            <td className="p-3 italic text-[hsl(var(--muted-foreground))] print:text-gray-500">Generated upon DOCX download</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {eventReport.report_data?.photos?.length > 0 && (
                    <div className="mb-8 print-photos">
                      <h4 className="font-bold text-xl mb-4 text-gray-900 dark:text-gray-100 border-b pb-2 print:border-none print:pb-0">Event Highlights</h4>
                      <div className="grid grid-cols-2 gap-4 print-photo-grid">
                        {eventReport.report_data.photos.map((url: string, i: number) => (
                          <div key={i} className="aspect-video rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 print-photo-box">
                            <img src={url} alt={`Event highlight ${i+1}`} className="w-full h-full object-cover" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <div className="hidden print:block print-metrics">
                    <h4>At a Glance</h4>
                    <ul className="print-metric-list">
                      <li><strong>Overall Rating:</strong> {eventReport.report_data?.feedback_summary?.avg_overall || 'N/A'} / 5</li>
                      <li><strong>Feedback Responses:</strong> {eventReport.report_data?.feedback_summary?.total_responses || 0}</li>
                      <li><strong>Attendance Rate:</strong> {eventReport.report_data?.attendanceRate || 0}%</li>
                    </ul>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-6 border-t border-gray-200 dark:border-gray-800 print:hidden">
                    <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-xl">
                      <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Overall Rating</p>
                      <p className="font-black text-2xl text-blue-600 dark:text-blue-400">{eventReport.report_data?.feedback_summary?.avg_overall || 'N/A'} <span className="text-sm font-normal text-gray-400">/ 5</span></p>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-xl">
                      <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Feedback Responses</p>
                      <p className="font-black text-2xl text-gray-900 dark:text-white">{eventReport.report_data?.feedback_summary?.total_responses || 0}</p>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-xl">
                      <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Attendance Rate</p>
                      <p className="font-black text-2xl text-gray-900 dark:text-white">{eventReport.report_data?.attendanceRate || 0}%</p>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-xl">
                      <p className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">Generated On</p>
                      <p className="font-black text-lg text-gray-900 dark:text-white mt-1">{formatISTDate(eventReport.created_at)}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2 text-[hsl(var(--foreground))]">
                  <Settings className="w-6 h-6 text-blue-500" /> Event Settings
                </h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">Manage general event details, capacity, rules, duration, banner, and permissions.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start mt-6">
              {/* Left Column: General Details & Capacity */}
              <div className="space-y-6">
                {/* General Information Card */}
                <div className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm space-y-4">
                  <div className="border-b border-[hsl(var(--border)/0.5)] pb-3">
                    <h3 className="text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-500" /> General Information
                    </h3>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Edit title, location, organizer name, and description</p>
                  </div>

                  <form onSubmit={handleUpdateGeneralDetails} className="space-y-4">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Event Title *</label>
                      <input
                        type="text"
                        name="title"
                        defaultValue={event.title}
                        required
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Location / Venue *</label>
                        <input
                          type="text"
                          name="location"
                          defaultValue={event.location}
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Organizer Name</label>
                        <input
                          type="text"
                          name="organizer_name"
                          defaultValue={event.organizer_name || ''}
                          placeholder="e.g. ACM Student Chapter"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Description *</label>
                      <textarea
                        name="description"
                        defaultValue={event.description}
                        required
                        rows={4}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 resize-y"
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={isUpdatingGeneral}
                        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-blue-500/10 hover:shadow-lg active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {isUpdatingGeneral ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Save General Info
                      </button>
                    </div>
                  </form>
                </div>

                {/* Capacity & Registration Rules Card */}
                <div className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm space-y-4">
                  <div className="border-b border-[hsl(var(--border)/0.5)] pb-3">
                    <h3 className="text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                      <Users className="w-4 h-4 text-blue-500" /> Capacity & Registration Rules
                    </h3>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Control attendee limit, event category, team setup, and access restrictions</p>
                  </div>

                  <form onSubmit={handleUpdateCapacityAndRules} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Max Capacity / Attendees</label>
                        <input
                          type="number"
                          name="max_attendees"
                          defaultValue={event.max_attendees || ''}
                          placeholder="Unlimited (leave empty)"
                          min="1"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5">Leave empty for unlimited capacity</p>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Event Category</label>
                        <div className="relative">
                          <select
                            name="category"
                            defaultValue={event.category || 'competitive'}
                            className="w-full pl-3.5 pr-8 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 appearance-none font-medium cursor-pointer"
                          >
                            <option value="competitive">Competitive</option>
                            <option value="workshop">Workshop</option>
                            <option value="seminar">Seminar</option>
                          </select>
                          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))] pointer-events-none" />
                        </div>
                        <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-0.5">Competitive events feature Winner Leaderboard</p>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      <label className="flex items-center gap-3 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          name="is_club_only"
                          defaultChecked={!!event.is_club_only}
                          className="w-4 h-4 rounded border-[hsl(var(--border))] text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-[hsl(var(--foreground))]">Restrict to Club Members Only</span>
                      </label>

                      <label className="flex items-center gap-3 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          name="require_daily_attendance"
                          defaultChecked={!!event.require_daily_attendance}
                          className="w-4 h-4 rounded border-[hsl(var(--border))] text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-[hsl(var(--foreground))]">Require Daily Attendance (Multi-day check-in/out)</span>
                      </label>

                      <label className="flex items-center gap-3 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          name="checkin_only"
                          defaultChecked={!!event.checkin_only}
                          className="w-4 h-4 rounded border-[hsl(var(--border))] text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-[hsl(var(--foreground))]">Check-in Only (No check-out required for Present status)</span>
                      </label>

                      <label className="flex items-center gap-3 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          name="is_team_event"
                          defaultChecked={!!event.is_team_event}
                          onChange={(e) => setIsTeamEventChecked(e.target.checked)}
                          className="w-4 h-4 rounded border-[hsl(var(--border))] text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-[hsl(var(--foreground))]">Team Event (Group Registrations)</span>
                      </label>
                    </div>

                    {isTeamEventChecked && (
                      <div className="grid grid-cols-2 gap-4 p-3.5 rounded-xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)] animate-fade-in">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-[hsl(var(--muted-foreground))] uppercase">Min Team Size</label>
                          <input
                            type="number"
                            name="min_team_size"
                            defaultValue={event.min_team_size || 1}
                            min="1"
                            className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-[hsl(var(--muted-foreground))] uppercase">Max Team Size</label>
                          <input
                            type="number"
                            name="max_team_size"
                            defaultValue={event.max_team_size || ''}
                            placeholder="Unlimited"
                            min="1"
                            className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={isUpdatingCapacity}
                        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-blue-500/10 hover:shadow-lg active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {isUpdatingCapacity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        Save Capacity & Rules
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Right Column: Duration, Banner, Access & Danger Zone */}
              <div className="space-y-6">
                {/* Event Duration */}
                <div className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm space-y-4">
                  <label className="block text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-blue-500" /> Event Duration
                  </label>
                  <form onSubmit={handleUpdateTiming} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Start Date & Time</label>
                        <input
                          type="datetime-local"
                          name="start_date"
                          defaultValue={toLocalInput(event.start_date)}
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">End Date & Time</label>
                        <input
                          type="datetime-local"
                          name="end_date"
                          defaultValue={toLocalInput(event.end_date)}
                          required
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={isUpdatingTiming}
                        className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-blue-500/10 hover:shadow-lg active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        {isUpdatingTiming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calendar className="w-3.5 h-3.5" />}
                        Update Dates
                      </button>
                    </div>
                  </form>
                </div>

                {/* Event Banner */}
                <div className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm space-y-3">
                  <label className="block text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                    <ImagePlus className="w-4 h-4 text-blue-500" /> Event Banner
                  </label>
                  <div
                    className="relative border-2 border-dashed border-[hsl(var(--border))] rounded-2xl p-6 text-center hover:bg-[hsl(var(--muted)/0.3)] hover:border-blue-500/50 transition-all cursor-pointer group"
                    onClick={() => document.getElementById('banner-update-upload')?.click()}
                  >
                    {isUpdatingBanner ? (
                      <div className="flex flex-col items-center gap-2 py-6">
                        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                        <span className="text-sm font-semibold text-[hsl(var(--muted-foreground))]">Uploading Banner...</span>
                      </div>
                    ) : (
                      <>
                        {event.banner_url ? (
                          <div className="w-full h-40 relative rounded-xl overflow-hidden mb-2 border border-[hsl(var(--border))]">
                            <img src={event.banner_url} alt="Current banner" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <span className="text-white text-xs font-bold bg-black/60 px-4 py-2 rounded-full flex items-center gap-1.5"><ImagePlus className="w-4 h-4" /> Change Banner Image</span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center py-6 gap-3">
                            <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center">
                              <ImagePlus className="w-6 h-6" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-[hsl(var(--foreground))]">Click to upload a new banner</p>
                              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">PNG, JPG, WEBP up to 5MB</p>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                    <input
                      id="banner-update-upload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleUpdateBanner}
                      disabled={isUpdatingBanner}
                    />
                  </div>
                </div>

                {/* Event Coordinator Access */}
                <div className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-[hsl(var(--foreground))]">Event Coordinator Access</label>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 leading-normal">Grant administration permissions to other faculty or students</p>
                  </div>
                  <form onSubmit={handleGrantCoordinatorAccess} className="space-y-4 pt-1">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Grant Full Event Management Access</label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={facultyIdentifier}
                          onChange={(e) => setFacultyIdentifier(e.target.value)}
                          placeholder="Email or Roll No of coordinator"
                          className="w-full sm:flex-1 px-3.5 py-2.5 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                        <button
                          type="submit"
                          disabled={isGrantingAccess || !facultyIdentifier.trim()}
                          className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-bold flex items-center justify-center transition-all disabled:opacity-50 cursor-pointer active:scale-[0.98] shrink-0"
                        >
                          {isGrantingAccess ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Grant'}
                        </button>
                      </div>
                    </div>

                    {grantedCoordinators.length > 0 && (
                      <div className="space-y-2 pt-4 border-t border-[hsl(var(--border)/0.5)]">
                        <p className="text-xs font-semibold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Granted Coordinators</p>
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {grantedCoordinators.map(fc => (
                            <div key={fc.id} className="flex items-center justify-between p-3 rounded-xl bg-[hsl(var(--muted)/0.2)] border border-[hsl(var(--border)/0.5)]">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-7 h-7 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center text-[10px] font-bold flex-shrink-0 border border-blue-500/10">
                                  {getInitials(fc.profiles?.full_name)}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold truncate flex items-center gap-1.5 flex-wrap">
                                    {fc.profiles?.full_name}
                                    <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${
                                      fc.profiles?.role === 'faculty'
                                        ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400'
                                        : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                    }`}>
                                      {fc.profiles?.role === 'faculty' ? 'Faculty' : 'Student'}
                                    </span>
                                  </p>
                                  <p className="text-[10px] text-[hsl(var(--muted-foreground))] truncate mt-0.5">{fc.profiles?.roll_no || fc.profiles?.email}</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm('Revoke coordinator access for this user?')) {
                                    handleProcessVolunteer(fc.id, 'rejected')
                                  }
                                }}
                                className="p-2 text-[hsl(var(--muted-foreground))] hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer"
                                title="Revoke Access"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </form>
                </div>

                {/* Danger Zone */}
                <div className="p-5 rounded-2xl border border-rose-500/20 bg-rose-500/[0.02] dark:bg-rose-500/[0.01] shadow-sm space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-rose-500">Danger Zone</h3>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 leading-normal">Actions here are permanent and cannot be undone</p>
                  </div>
                  <div className="p-4 rounded-xl border border-rose-500/20 bg-rose-500/[0.03] dark:bg-rose-500/[0.02] space-y-3">
                    <h4 className="font-bold text-sm text-[hsl(var(--foreground))]">Delete Event</h4>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                      Permanently delete this event. All registrations, attendance records, coordinator assignments, and certificates will be permanently removed.
                    </p>
                    <button
                      onClick={handleDeleteEvent}
                      disabled={isDeleting}
                      className="w-full sm:w-auto px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-rose-500/10 hover:shadow-lg active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                      {isDeleting ? 'Deleting...' : 'Delete Event'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'scanner' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><QrCode className="w-5 h-5 text-blue-400" /> Scan Tickets</h3>
              
              {event?.checkin_only ? (
                <div className="mb-6 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-center font-bold text-xs flex items-center justify-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-emerald-500" /> Check-In Only Event — Scanning marks attendee as Present
                </div>
              ) : (
                <div className="flex items-center justify-center mb-6 bg-[hsl(var(--muted)/0.5)] p-1.5 rounded-xl border border-[hsl(var(--border)/0.5)] w-full max-w-sm mx-auto relative overflow-hidden">
                  <button
                    onClick={() => setScannerMode('in')}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-bold transition-all relative z-10 ${scannerMode === 'in' ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]'}`}
                  >
                    <ClipboardCheck className="w-4 h-4" /> Check In
                  </button>
                  <button
                    onClick={() => setScannerMode('out')}
                    className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-sm font-bold transition-all relative z-10 ${scannerMode === 'out' ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20' : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]'}`}
                  >
                    <LogOut className="w-4 h-4" /> Check Out
                  </button>
                </div>
              )}

              <div className={`relative rounded-2xl overflow-hidden border-2 shadow-xl transition-colors duration-300 ${scannerMode === 'in' ? 'border-emerald-500/30 shadow-emerald-500/10' : 'border-amber-500/30 shadow-amber-500/10'}`}>
                <Scanner 
                  onScan={(result) => { if (result[0]?.rawValue) handleScan(result[0].rawValue) }}
                  onError={(err: unknown) => toast.error(`Camera error — allow camera access and reload the page. (${err instanceof Error ? err.message : String(err)})`)}
                  allowMultiple={false}
                  components={{ finder: false }}
                >
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                    {/* Viewfinder Cutout Box */}
                    <div className="relative w-64 h-64 md:w-72 md:h-72 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] overflow-hidden">
                      
                      {/* Laser Scan Line */}
                      <div className={`absolute left-0 right-0 h-0.5 bg-gradient-to-r ${
                        scannerMode === 'in' 
                          ? 'from-transparent via-emerald-400 to-transparent shadow-[0_0_10px_2px_rgba(16,185,129,0.5)]' 
                          : 'from-transparent via-amber-400 to-transparent shadow-[0_0_10px_2px_rgba(245,158,11,0.5)]'
                      } animate-scan-line`} />

                      {/* Corner Brackets */}
                      {/* Top Left */}
                      <div className={`absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 rounded-tl-xl ${
                        scannerMode === 'in' ? 'border-emerald-500' : 'border-amber-500'
                      }`} />
                      {/* Top Right */}
                      <div className={`absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 rounded-tr-xl ${
                        scannerMode === 'in' ? 'border-emerald-500' : 'border-amber-500'
                      }`} />
                      {/* Bottom Left */}
                      <div className={`absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 rounded-bl-xl ${
                        scannerMode === 'in' ? 'border-emerald-500' : 'border-amber-500'
                      }`} />
                      {/* Bottom Right */}
                      <div className={`absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 rounded-br-xl ${
                        scannerMode === 'in' ? 'border-emerald-500' : 'border-amber-500'
                      }`} />

                      {/* Subtle Inner Border */}
                      <div className={`absolute inset-1 rounded-xl border border-dashed opacity-25 ${
                        scannerMode === 'in' ? 'border-emerald-500' : 'border-amber-500'
                      }`} />
                    </div>
                  </div>
                </Scanner>
              </div>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-4 text-center">
                {event?.checkin_only
                  ? "Point the camera at a student's CampusDex Ticket QR code to check them in and mark as Present."
                  : `Point the camera at a student's CampusDex Ticket QR code to check them ${scannerMode}.`}
              </p>
            </div>
            <div>
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-emerald-400" /> Recent Check-ins ({checkedInList.length})</h3>
              <div className="space-y-3 max-h-[600px] overflow-y-auto pb-6 pr-2 scrollbar-thin">
                {checkedInList.length === 0 && <p className="text-sm text-[hsl(var(--muted-foreground))]">No attendees checked in yet.</p>}
                {checkedInList.map(a => {
                  const log = dailyLogs.find(l => l.user_id === a.user_id)
                  
                  return (
                  <div key={a.id} className="p-4 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)] flex flex-col gap-3">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center flex-shrink-0 text-emerald-500 font-bold text-sm">
                        {getInitials(a.profiles?.full_name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{a.profiles?.full_name}</p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 truncate">Roll No: {a.profiles?.roll_no}</p>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 text-xs text-[hsl(var(--muted-foreground))] w-full bg-[hsl(var(--background))] p-3 rounded-lg border border-[hsl(var(--border)/0.5)]">
                      <div className="min-w-0">
                        <span className="block font-medium text-[hsl(var(--foreground))] truncate" title={a.profiles?.course || 'N/A'}>{a.profiles?.course || 'N/A'}</span>
                        <span className="text-[10px] uppercase tracking-wider">Course</span>
                      </div>
                      <div className="min-w-0">
                        <span className="block font-medium text-[hsl(var(--foreground))] truncate" title={a.profiles?.department || 'N/A'}>{a.profiles?.department || 'N/A'}</span>
                        <span className="text-[10px] uppercase tracking-wider">Branch</span>
                      </div>
                      <div className="min-w-0">
                        <span className="block font-medium text-[hsl(var(--foreground))] truncate" title={a.profiles?.semester ? `Sem ${a.profiles.semester}` : 'N/A'}>{a.profiles?.semester ? `Sem ${a.profiles.semester}` : 'N/A'}</span>
                        <span className="text-[10px] uppercase tracking-wider">Semester</span>
                      </div>
                      <div className="min-w-0">
                        <span className="block font-medium text-[hsl(var(--foreground))] truncate" title={a.profiles?.phone || 'N/A'}>{a.profiles?.phone || 'N/A'}</span>
                        <span className="text-[10px] uppercase tracking-wider">Mobile</span>
                      </div>
                    </div>

                    {(log || a.check_in_time) && (
                      <div className="flex gap-2 w-full mt-1">
                        <div className="flex-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg px-3 py-1.5 text-xs font-semibold flex items-center justify-between border border-emerald-500/20">
                          <span className="text-[10px] uppercase tracking-wider font-extrabold flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-500" /> {event?.checkin_only ? 'PRESENT' : 'IN'}
                          </span>
                          <span>{formatISTTime(log?.check_in_time || a.check_in_time || Date.now())}</span>
                        </div>
                        {!event?.checkin_only && log?.check_out_time && (
                          <div className="flex-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg px-3 py-1.5 text-xs font-semibold flex items-center justify-between border border-amber-500/20">
                            <span className="text-[10px] uppercase tracking-wider font-extrabold opacity-80">OUT</span>
                            <span>{formatISTTime(log.check_out_time)}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )})}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'volunteers' && (
          <div className="space-y-4">
            <h3 className="text-lg font-bold mb-4">Student Volunteer Applications</h3>
            {loadingVols ? <div className="animate-pulse space-y-3"><div className="h-16 bg-[hsl(var(--muted))] rounded-xl" /></div> : studentVolunteers.length === 0 ? <p className="text-[hsl(var(--muted-foreground))] text-sm">No student applications yet.</p> : (
              <div className="space-y-3">
                {studentVolunteers.map(v => (
                    <div key={v.id} className="flex flex-col gap-3 p-4 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full gradient-accent flex items-center justify-center text-white font-bold shrink-0">{getInitials(v.profiles?.full_name)}</div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm flex items-center gap-2 flex-wrap">
                              {v.profiles?.full_name}
                              {v.role === 'coordinator' && (
                                <span className="text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2.5 py-0.5 rounded-full">Coordinator</span>
                              )}
                              {v.status === 'approved' && (
                                <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                                  (event.checkin_only ? !!v.check_in_time : (!!v.check_in_time && !!v.check_out_time))
                                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                    : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                                }`}>
                                  {(event.checkin_only ? !!v.check_in_time : (!!v.check_in_time && !!v.check_out_time)) ? 'PRESENT' : 'ABSENT'}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{v.profiles?.department || 'Student'}</p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-3 sm:pt-0 border-t border-[hsl(var(--border)/0.3)] sm:border-t-0">
                          {v.status === 'pending' ? (
                            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                              <button onClick={() => handleProcessVolunteer(v.id, 'approved')} className="p-2 rounded-lg bg-green-500/10 text-green-500 hover:bg-green-500/20 cursor-pointer transition-colors" title="Approve"><Check className="w-4 h-4" /></button>
                              <button onClick={() => handleProcessVolunteer(v.id, 'rejected')} className="p-2 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 cursor-pointer transition-colors" title="Reject"><X className="w-4 h-4" /></button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto flex-wrap">
                              {v.status === 'approved' && (
                                <>
                                  <label className="flex items-center gap-2 cursor-pointer bg-[hsl(var(--background))] px-3 py-1.5 rounded-lg border border-[hsl(var(--border)/0.5)] select-none">
                                    <span className="text-xs font-medium text-[hsl(var(--muted-foreground))]">Scanner Access</span>
                                    <input 
                                      type="checkbox" 
                                      checked={!!v.can_scan}
                                      onChange={() => handleToggleScannerAccess(v.id, !!v.can_scan)}
                                      className="w-3.5 h-3.5 rounded border-[hsl(var(--border))] text-blue-500 focus:ring-blue-500/20 bg-[hsl(var(--muted))] cursor-pointer"
                                    />
                                  </label>
                                  
                                  {!v.check_in_time && (
                                    <button
                                      onClick={() => handleVolunteerCheckIn(v.id)}
                                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
                                    >
                                      <LogIn className="w-3.5 h-3.5" /> Check In
                                    </button>
                                  )}
                                  {v.check_in_time && !v.check_out_time && !event.checkin_only && (
                                    <button
                                      onClick={() => handleVolunteerCheckOut(v.id)}
                                      className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-all shadow-sm cursor-pointer"
                                    >
                                      <LogOut className="w-3.5 h-3.5" /> Check Out
                                    </button>
                                  )}
                                </>
                              )}
                              <span className={`text-xs font-bold px-3 py-1 rounded-full ${v.status === 'approved' ? 'bg-green-500/10 text-green-600 dark:text-green-400' : 'bg-red-500/10 text-red-600 dark:text-red-400'}`}>
                                {v.status.toUpperCase()}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {v.status === 'approved' && (v.check_in_time || v.check_out_time) && (
                        <div className="flex gap-2 w-full pt-2 border-t border-[hsl(var(--border)/0.3)] text-xs">
                          {v.check_in_time && (
                            <div className="flex-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg px-3 py-1.5 font-semibold flex flex-col items-center border border-emerald-500/20">
                              <span className="text-[9px] uppercase tracking-wider opacity-80 mb-0.5">Check-In</span>
                              <span>{formatISTTime(v.check_in_time)}</span>
                            </div>
                          )}
                          {!event?.checkin_only && v.check_out_time && (
                            <div className="flex-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg px-3 py-1.5 font-semibold flex flex-col items-center border border-amber-500/20">
                              <span className="text-[9px] uppercase tracking-wider opacity-80 mb-0.5">Check-Out</span>
                              <span>{formatISTTime(v.check_out_time)}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'certificates' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start mt-6 animate-in fade-in duration-200">
            {/* Left Column: Template Config */}
            <div className="space-y-6">
              <CertificateConfig 
                eventId={eventId}
                initialConfig={{
                  template_url: event.certificate_template_url,
                  text_x: event.cert_text_x,
                  text_y: event.cert_text_y,
                  font_size: event.cert_font_size,
                  text_color: event.cert_text_color
                }}
                onUpdate={() => {
                  fetchEvent(eventId).then(res => setEvent(res.event))
                }}
              />
            </div>

            {/* Right Column: Issue Certificates */}
            <div className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[hsl(var(--border)/0.5)]">
                <div>
                  <h3 className="text-lg font-bold text-[hsl(var(--foreground))]">Issue Certificates</h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 leading-normal">Award certificates to verified attendees and approved volunteers</p>
                </div>
                {certificates.length > 0 && (
                  <button
                    onClick={handleResetCertificates}
                    disabled={issuingAllCerts}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer active:scale-95 border border-rose-200/50 dark:border-rose-500/25 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset All
                  </button>
                )}
              </div>

              {/* Participants Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-500 shrink-0" />
                    Checked-in Participants
                  </h4>
                  {checkedInList.length > 0 && (
                    <button
                      onClick={() => handleIssueAllCertificates('participants')}
                      disabled={issuingAllCerts}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer active:scale-95 shadow-md shadow-blue-500/10 hover:shadow-lg"
                    >
                      {issuingAllCerts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
                      Issue All
                    </button>
                  )}
                </div>
                {checkedInList.length === 0 ? (
                  <p className="text-xs text-amber-500 p-4 bg-amber-500/10 rounded-xl font-medium border border-amber-500/20">No attendees have checked in yet.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {checkedInList.map(a => {
                      const hasCert = certificates.some(c => c.user_id === a.user_id)
                      return (
                        <div key={a.id} className="flex items-center justify-between p-3 rounded-xl bg-[hsl(var(--muted)/0.2)] border border-[hsl(var(--border)/0.5)]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold text-[10px] shrink-0 border border-blue-500/10">
                              {getInitials(a.profiles?.full_name)}
                            </div>
                            <p className="font-bold text-xs truncate">{a.profiles?.full_name}</p>
                          </div>
                          <button 
                            onClick={() => handleIssueCertificate(a.user_id, false)}
                            disabled={hasCert || issuingAllCerts}
                            className={`text-[10px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition-all active:scale-[0.98] ${
                              hasCert 
                                ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 cursor-not-allowed border border-blue-200/50 dark:border-blue-500/25' 
                                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-500/10 hover:shadow-lg cursor-pointer'
                            }`}
                          >
                            <Award className="w-3 h-3" />
                            {hasCert ? 'Issued' : 'Issue Cert'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Volunteers Section */}
              {volunteers.length > 0 && (
                <div className="space-y-4 pt-4 border-t border-[hsl(var(--border)/0.5)]">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-sm flex items-center gap-2">
                      <HandHeart className="w-4 h-4 text-purple-500 shrink-0" />
                      Approved Volunteers
                    </h4>
                    {volunteers.some(v => v.status === 'approved') && (
                      <button
                        onClick={() => handleIssueAllCertificates('volunteers')}
                        disabled={issuingAllCerts}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer active:scale-95 shadow-md shadow-purple-500/10 hover:shadow-lg"
                      >
                        {issuingAllCerts ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Award className="w-3.5 h-3.5" />}
                        Issue All
                      </button>
                    )}
                  </div>
                  {volunteers.filter(v => v.status === 'approved').length === 0 ? (
                    <p className="text-xs text-[hsl(var(--muted-foreground))] p-4 bg-[hsl(var(--muted)/0.5)] rounded-xl border border-[hsl(var(--border))]">No approved volunteers found.</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {volunteers.filter(v => v.status === 'approved').map(v => {
                        const hasCert = certificates.some(c => c.user_id === v.user_id)
                        return (
                          <div key={v.id} className="flex items-center justify-between p-3 rounded-xl bg-[hsl(var(--muted)/0.2)] border border-[hsl(var(--border)/0.5)]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-7 h-7 rounded-full bg-purple-500/10 text-purple-600 flex items-center justify-center font-bold text-[10px] shrink-0 border border-purple-500/10">
                                {getInitials(v.profiles?.full_name)}
                              </div>
                              <p className="font-bold text-xs truncate">{v.profiles?.full_name}</p>
                            </div>
                            <button 
                              onClick={() => handleIssueCertificate(v.user_id, true)}
                              disabled={hasCert || issuingAllCerts}
                              className={`text-[10px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition-all active:scale-[0.98] ${
                                hasCert 
                                  ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 cursor-not-allowed border border-purple-200/50 dark:border-purple-500/25' 
                                  : 'bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-500/10 hover:shadow-lg cursor-pointer'
                              }`}
                            >
                              <Award className="w-3 h-3" />
                              {hasCert ? 'Issued' : 'Issue Cert'}
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'teams' && event.is_team_event && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-bold">Registered Teams</h3>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">Manage team members, rosters, and export details</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleExportExcel(true)}
                  disabled={exporting || teams.length === 0}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                  Export Teams (Excel)
                </button>
                <span className="text-sm px-3 py-1 bg-blue-500/10 text-blue-500 rounded-full font-medium">
                  {teams.length} Teams
                </span>
              </div>
            </div>
            {loadingTeams ? (
              <div className="animate-pulse space-y-4">
                <div className="h-32 bg-[hsl(var(--muted))] rounded-xl" />
                <div className="h-32 bg-[hsl(var(--muted))] rounded-xl" />
              </div>
            ) : teams.length === 0 ? (
              <p className="text-[hsl(var(--muted-foreground))] text-sm">No teams registered yet.</p>
            ) : (
              <div className="space-y-6">
                {teams.map(team => (
                  <div key={team.id} className="rounded-2xl border border-[hsl(var(--border))] overflow-hidden bg-[hsl(var(--background))] transition-all">
                    <div className="flex justify-end gap-2 px-4 pt-3 bg-[hsl(var(--muted)/0.3)]">
                      <button onClick={() => handleRenameTeam(team)} className="text-xs px-2.5 py-1 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]">Rename</button>
                      <button onClick={() => handleDeleteTeam(team)} className="text-xs px-2.5 py-1 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Remove</button>
                    </div>
                    <button 
                      onClick={() => setExpandedTeamId(expandedTeamId === team.id ? null : team.id)}
                      className="w-full p-4 bg-[hsl(var(--muted)/0.3)] hover:bg-[hsl(var(--muted)/0.6)] transition-colors border-b border-[hsl(var(--border))] flex items-center justify-between flex-wrap gap-4 text-left"
                    >
                      <div>
                        <h4 className="font-bold text-lg">{team.name}</h4>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">Code: <span className="font-mono bg-[hsl(var(--background))] px-2 py-0.5 rounded text-[hsl(var(--foreground))] border border-[hsl(var(--border))]">{team.code}</span></p>
                      </div>
                      <div className="flex items-center gap-4 text-right">
                        <span className="text-sm font-medium">
                          {team.event_registrations?.length || 0} {event.max_team_size ? `/ ${event.max_team_size}` : ''} Members
                        </span>
                        <div className="p-1 rounded-full bg-[hsl(var(--background))] border border-[hsl(var(--border))]">
                          {expandedTeamId === team.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </div>
                      </div>
                    </button>
                    {expandedTeamId === team.id && (
                      <div className="p-4 grid gap-4 grid-cols-1 md:grid-cols-2 animate-in slide-in-from-top-2 duration-200">
                        {team.event_registrations?.map((reg: any) => (
                          <div key={reg.id} className="flex items-start gap-3 p-3 rounded-xl bg-[hsl(var(--muted)/0.5)] border border-[hsl(var(--border)/0.5)]">
                            <div className="w-10 h-10 rounded-full bg-[hsl(var(--background))] flex items-center justify-center overflow-hidden shrink-0">
                              {reg.profiles?.avatar_url ? (
                                <img src={reg.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-xs font-bold">{getInitials(reg.profiles?.full_name)}</span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate flex items-center gap-2">
                                {reg.profiles?.full_name}
                                {reg.user_id === team.creator_id && <Shield className="w-3.5 h-3.5 text-amber-500" />}
                              </p>
                              <div className="text-xs text-[hsl(var(--muted-foreground))] mt-1 space-y-0.5">
                                {reg.profiles?.roll_no && <p>Roll: {reg.profiles.roll_no}</p>}
                                {reg.profiles?.department && <p>{reg.profiles.department} {reg.profiles.course ? `(${reg.profiles.course})` : ''}</p>}
                                {reg.profiles?.semester && <p>Semester: {reg.profiles.semester}</p>}
                                {reg.profiles?.phone && <p>Phone: {reg.profiles.phone}</p>}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'winners' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-bold flex items-center gap-2"><Trophy className="w-5 h-5 text-amber-500" /> Event Winners</h3>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Announce the top 3 on the event page.</p>
            </div>
            
            {loadingWinners ? (
               <div className="flex justify-center p-10"><Loader2 className="w-6 h-6 animate-spin text-amber-500" /></div>
            ) : (
              <div className="grid gap-6 md:grid-cols-3">
                {[1, 2, 3].map(place => {
                  const winner = winners.find(w => w.placement === place)
                  const colors = place === 1 ? 'border-amber-500/50 bg-amber-500/10 text-amber-600' : place === 2 ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-amber-700/30 bg-amber-900/10 text-amber-800'
                  const title = place === 1 ? '1st Place' : place === 2 ? '2nd Place' : '3rd Place'
                  
                  return (
                    <div key={place} className={`rounded-2xl border-2 p-5 flex flex-col justify-between ${colors} dark:bg-transparent`}>
                      <div className="mb-4">
                        <h4 className="font-bold text-lg mb-1 flex items-center gap-2">
                          <Trophy className="w-5 h-5" /> {title}
                        </h4>
                        {!winner && <p className="text-xs opacity-70">Not assigned yet</p>}
                      </div>
                      
                      {winner ? (
                        <div className="bg-[hsl(var(--background))] rounded-xl p-4 shadow-sm border border-[hsl(var(--border))]">
                          <div className="flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center overflow-hidden shrink-0">
                              {winner.team_id ? (
                                <Users className="w-5 h-5 text-[hsl(var(--muted-foreground))]" />
                              ) : (
                                winner.profiles?.avatar_url ? <img src={winner.profiles.avatar_url} className="w-full h-full object-cover" /> : <span className="text-xs font-bold">{getInitials(winner.profiles?.full_name)}</span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-sm truncate text-[hsl(var(--foreground))]">
                                {winner.team_id ? winner.event_teams?.name : winner.profiles?.full_name}
                              </p>
                              <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">
                                {winner.team_id ? `Team Code: ${winner.event_teams?.code}` : winner.profiles?.roll_no}
                              </p>
                            </div>
                          </div>
                          <button onClick={() => handleRemoveWinner(place)} className="w-full py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors">
                            Remove
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2">
                          <select 
                            id={`winner-select-${place}`}
                            className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-amber-500 text-[hsl(var(--foreground))]"
                            defaultValue=""
                          >
                            <option value="" disabled>Select a {event.is_team_event ? 'team' : 'student'}</option>
                            {event.is_team_event ? (
                              teams.map(t => (
                                <option key={t.id} value={t.id}>{t.name} ({t.event_registrations?.length || 0} members)</option>
                              ))
                            ) : (
                              checkedInList.map(a => (
                                <option key={a.user_id} value={a.user_id}>{a.profiles?.full_name} ({a.profiles?.roll_no})</option>
                              ))
                            )}
                          </select>
                          <button 
                            onClick={() => {
                              const select = document.getElementById(`winner-select-${place}`) as HTMLSelectElement
                              handleAssignWinner(place, select.value)
                            }}
                            className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-colors"
                          >
                            Assign {title}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'broadcast' && (() => {
          const broadcastTypes = [
            { value: 'general', label: 'General', emoji: '📢' },
            { value: 'event_reminder', label: 'Reminder', emoji: '⏰' },
            { value: 'venue_change', label: 'Venue Change', emoji: '📍' },
            { value: 'food_announcement', label: 'Food Update', emoji: '🍕' },
            { value: 'emergency', label: 'Emergency', emoji: '🚨' },
            { value: 'deadline_update', label: 'Deadline Update', emoji: '📅' }
          ]

          return (
            <div className="space-y-6">
              <div>
                <h3 className="text-lg font-bold mb-1 flex items-center gap-2"><Megaphone className="w-5 h-5 text-blue-500" /> Broadcast to Participants</h3>
                <p className="text-sm text-[hsl(var(--muted-foreground))] mb-4">Send announcements to all registered participants of this event.</p>
              </div>

              {/* Compose Form */}
              <form onSubmit={handleSendBroadcast} className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm space-y-4">
                <div>
                  <label className="block text-sm font-bold mb-1.5 text-[hsl(var(--foreground))]">Title *</label>
                  <input type="text" required value={broadcastForm.title}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                    placeholder="e.g., Venue Changed to Hall B"
                    className="w-full px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.3)] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                </div>
                <div>
                  <label className="block text-sm font-bold mb-1.5 text-[hsl(var(--foreground))]">Message *</label>
                  <textarea required value={broadcastForm.content}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, content: e.target.value })}
                    placeholder="Write your announcement..."
                    rows={3}
                    className="w-full px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.3)] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  {/* Custom Dropdown Select */}
                  <div className="relative w-full sm:w-64">
                    <button
                      type="button"
                      onClick={() => setShowTypeDropdown(!showTypeDropdown)}
                      className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.3)] text-sm font-medium text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)] transition-all cursor-pointer select-none"
                    >
                      <span className="flex items-center gap-2">
                        <span>{broadcastTypes.find(t => t.value === broadcastForm.message_type)?.emoji}</span>
                        <span>{broadcastTypes.find(t => t.value === broadcastForm.message_type)?.label}</span>
                      </span>
                      <ChevronDown className={`w-4 h-4 text-[hsl(var(--muted-foreground))] transition-transform duration-200 ${showTypeDropdown ? 'rotate-180' : ''}`} />
                    </button>

                    {showTypeDropdown && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setShowTypeDropdown(false)} />
                        <div className="absolute left-0 right-0 mt-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-xl z-50 py-1.5 animate-in fade-in slide-in-from-top-2 duration-150">
                          {broadcastTypes.map(t => (
                            <button
                              key={t.value}
                              type="button"
                              onClick={() => {
                                setBroadcastForm({ ...broadcastForm, message_type: t.value })
                                setShowTypeDropdown(false)
                              }}
                              className={`w-full flex items-center gap-2.5 px-4 py-2 text-left text-sm transition-colors cursor-pointer select-none ${
                                broadcastForm.message_type === t.value 
                                  ? 'bg-[#0052FF]/10 text-[#0052FF] font-bold' 
                                  : 'text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)]'
                              }`}
                            >
                              <span>{t.emoji}</span>
                              <span>{t.label}</span>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <button type="submit" disabled={sendingBroadcast}
                    className="w-full sm:w-auto justify-center flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0052FF] hover:bg-[#0046d6] text-white text-sm font-bold disabled:opacity-50 shadow-md shadow-blue-500/10 hover:shadow-lg hover:shadow-blue-500/20 transition-all active:scale-[0.98] cursor-pointer">
                    {sendingBroadcast && <Loader2 className="w-4 h-4 animate-spin" />}
                    {sendingBroadcast ? 'Sending...' : 'Send Now'}
                  </button>
                </div>
              </form>

              {/* Broadcast History */}
              <div>
                <h4 className="text-sm font-bold text-[hsl(var(--muted-foreground))] mb-3">Broadcast History</h4>
                {loadingBroadcasts ? (
                  <div className="space-y-3">{Array.from({ length: 2 }).map((_, i) => <div key={i} className="h-16 bg-[hsl(var(--muted))] rounded-xl animate-pulse" />)}</div>
                ) : broadcasts.length === 0 ? (
                  <p className="text-sm text-[hsl(var(--muted-foreground))] p-4 bg-[hsl(var(--muted)/0.3)] rounded-xl text-center">No broadcasts sent for this event yet.</p>
                ) : (
                  <div className="space-y-3">
                    {broadcasts.map(b => (
                      <div key={b.id} className="p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm">
                        <div className="flex items-center justify-between mb-1">
                          <h5 className="font-semibold text-sm">{b.title}</h5>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 font-medium">
                            {b.recipients_count} recipients
                          </span>
                        </div>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] line-clamp-2 mb-2">{b.content}</p>
                        <span className="text-[10px] text-[hsl(var(--muted-foreground))]">
                          {b.sent_at ? formatISTDateTime(b.sent_at) : formatISTDateTime(b.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        })()}
        {activeTab === 'daily-attendance' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold mb-1 flex items-center gap-2"><ClipboardCheck className="w-5 h-5 text-blue-500" /> Daily Attendance</h3>
                <p className="text-sm text-[hsl(var(--muted-foreground))]">Track check-ins and check-outs for each day.</p>
              </div>
              <div className="flex items-center gap-2">
                <input 
                  type="date" 
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-[hsl(var(--border))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                <button 
                  onClick={() => {
                    const tz = 'Asia/Kolkata'
                    window.open(`/api/events/${eventId}/attendance-csv?date=${selectedDate}&tz=${encodeURIComponent(tz)}`, '_blank')
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-sm font-medium transition-colors"
                >
                  <Download className="w-4 h-4" /> Export Today
                </button>
              </div>
            </div>

            {loadingDaily ? (
              <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-16 bg-[hsl(var(--muted))] rounded-xl animate-pulse" />)}</div>
            ) : allRegistrations.length === 0 ? (
              <p className="text-sm text-[hsl(var(--muted-foreground))] p-4 bg-[hsl(var(--muted)/0.3)] rounded-xl text-center">No participants registered yet.</p>
            ) : (
              <div className="space-y-3">
                {allRegistrations.map((reg: any) => {
                  const log = dailyLogs.find(l => l.user_id === reg.user_id)
                  const hasCheckedIn = !!log?.check_in_time
                  const hasCheckedOut = !!log?.check_out_time

                  return (
                    <div key={reg.user_id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center font-bold text-xs text-[hsl(var(--muted-foreground))]">
                          {getInitials(reg.profiles?.full_name)}
                        </div>
                        <div>
                          <p className="font-medium text-sm">{reg.profiles?.full_name}</p>
                          <p className="text-xs text-[hsl(var(--muted-foreground))]">Roll No: {reg.profiles?.roll_no || 'N/A'}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        {!hasCheckedIn ? (
                          <button 
                            onClick={async () => {
                              const res = await markDailyCheckIn(eventId, reg.user_id, selectedDate)
                              if (res.error) toast.error(res.error)
                              else {
                                toast.success('Checked In')
                                setDailyLogs([...dailyLogs, { user_id: reg.user_id, date: selectedDate, check_in_time: res.check_in_time }])
                              }
                            }}
                            className="flex-1 sm:flex-none px-4 py-2 bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 rounded-lg text-xs font-bold transition-colors text-center"
                          >
                            Check In
                          </button>
                        ) : (
                          <span className="flex-1 sm:flex-none px-4 py-2 bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] rounded-lg text-xs font-bold text-center border border-[hsl(var(--border))]">
                            In: {formatISTTime(log.check_in_time)}
                          </span>
                        )}

                        {!hasCheckedOut && hasCheckedIn ? (
                          <button 
                            onClick={async () => {
                              const res = await markDailyCheckOut(eventId, reg.user_id, selectedDate)
                              if (res.error) toast.error(res.error)
                              else {
                                toast.success('Checked Out')
                                setDailyLogs(dailyLogs.map(l => l.user_id === reg.user_id ? { ...l, check_out_time: res.check_out_time } : l))
                              }
                            }}
                            className="flex-1 sm:flex-none px-4 py-2 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 rounded-lg text-xs font-bold transition-colors text-center"
                          >
                            Check Out
                          </button>
                        ) : hasCheckedOut ? (
                          <span className="flex-1 sm:flex-none px-4 py-2 bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] rounded-lg text-xs font-bold text-center border border-[hsl(var(--border))]">
                            Out: {formatISTTime(log.check_out_time)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
        {activeTab === 'schedule' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2"><Calendar className="w-5 h-5 text-blue-500" /> Event Schedule</h3>
                <p className="text-sm text-[hsl(var(--muted-foreground))]">Manage day-wise curriculum and agenda.</p>
              </div>
              <button 
                onClick={() => {
                  setScheduleForm({ date: event.start_date.split('T')[0], day_title: '', description: '', speaker: '', start_time: '', end_time: '', faculty_coordinators: '', student_coordinators: '' })
                  setIsEditingSchedule(true)
                }}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-sm font-medium transition-colors"
              >
                Add Schedule Day
              </button>
            </div>

            {isEditingSchedule && (
              <form onSubmit={handleSaveScheduleDay} className="p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.3)] space-y-4">
                <h4 className="font-semibold text-sm mb-2">{scheduleForm.date ? 'Edit' : 'Add'} Schedule Day</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1">Date</label>
                    <input type="date" required value={scheduleForm.date} onChange={e => setScheduleForm({...scheduleForm, date: e.target.value})} className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Day Title</label>
                    <input type="text" required value={scheduleForm.day_title} onChange={e => setScheduleForm({...scheduleForm, day_title: e.target.value})} placeholder="e.g. Day 1 - Introduction" className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium mb-1">Description / Curriculum</label>
                    <textarea value={scheduleForm.description} onChange={e => setScheduleForm({...scheduleForm, description: e.target.value})} rows={3} placeholder="What will be covered on this day?" className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm resize-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Speaker (Optional)</label>
                    <input type="text" value={scheduleForm.speaker} onChange={e => setScheduleForm({...scheduleForm, speaker: e.target.value})} placeholder="e.g. John Doe" className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Faculty Coordinators (Optional)</label>
                    <input type="text" value={scheduleForm.faculty_coordinators} onChange={e => setScheduleForm({...scheduleForm, faculty_coordinators: e.target.value})} placeholder="e.g. Dr. Smith (comma separated)" className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Student Coordinators (Optional)</label>
                    <input type="text" value={scheduleForm.student_coordinators} onChange={e => setScheduleForm({...scheduleForm, student_coordinators: e.target.value})} placeholder="e.g. Alice, Bob (comma separated)" className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium mb-1">Start Time</label>
                      <input type="time" value={scheduleForm.start_time} onChange={e => setScheduleForm({...scheduleForm, start_time: e.target.value})} className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">End Time</label>
                      <input type="time" value={scheduleForm.end_time} onChange={e => setScheduleForm({...scheduleForm, end_time: e.target.value})} className="w-full px-3 py-2 rounded-lg bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-sm" />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-[hsl(var(--border))]">
                  <button type="button" onClick={() => setIsEditingSchedule(false)} className="px-4 py-2 rounded-lg text-sm font-medium bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)]">Cancel</button>
                  <button type="submit" disabled={savingSchedule} className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium flex items-center gap-2">
                    {savingSchedule && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save Schedule
                  </button>
                </div>
              </form>
            )}

            {loadingSchedule ? (
              <div className="space-y-3">{Array.from({ length: 2 }).map((_, i) => <div key={i} className="h-24 bg-[hsl(var(--muted))] rounded-xl animate-pulse" />)}</div>
            ) : schedule.length === 0 ? (
              <p className="text-sm text-[hsl(var(--muted-foreground))] p-4 bg-[hsl(var(--muted)/0.3)] rounded-xl text-center">No schedule days added yet.</p>
            ) : (
              <div className="space-y-4">
                {schedule.map(day => (
                  <div key={day.date} className="p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] relative group">
                    <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => {
                          setScheduleForm({
                            date: day.date,
                            day_title: day.day_title,
                            description: day.description || '',
                            speaker: day.speaker || '',
                            start_time: day.start_time || '',
                            end_time: day.end_time || '',
                            faculty_coordinators: day.faculty_coordinators?.join(', ') || '',
                            student_coordinators: day.student_coordinators?.join(', ') || ''
                          })
                          setIsEditingSchedule(true)
                        }}
                        className="p-1.5 rounded-lg bg-blue-500/10 text-blue-500 hover:bg-blue-500/20"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDeleteScheduleDay(day.date)} className="p-1.5 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500/20"><X className="w-4 h-4" /></button>
                    </div>
                    <div className="flex gap-4">
                      <div className="flex flex-col items-center justify-center w-16 h-16 rounded-xl bg-blue-500/10 text-blue-500 shrink-0">
                        <span className="text-xs font-bold uppercase">{new Date(day.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' })}</span>
                        <span className="text-xl font-black">{new Date(day.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric' })}</span>
                      </div>
                      <div>
                        <h4 className="font-bold text-lg">{day.day_title}</h4>
                        {day.speaker && <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">By {day.speaker}</p>}
                        {(day.start_time || day.end_time) && (
                          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                            {day.start_time && new Date(`2000-01-01T${day.start_time}${day.start_time.length === 5 ? ':00' : ''}`).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute:'2-digit', hour12: true })} {day.start_time && day.end_time && '-'} {day.end_time && new Date(`2000-01-01T${day.end_time}${day.end_time.length === 5 ? ':00' : ''}`).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute:'2-digit', hour12: true })}
                          </p>
                        )}
                        {day.description && <p className="text-sm mt-2 text-[hsl(var(--muted-foreground))] leading-relaxed">{day.description}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Generate AI Report Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-[hsl(var(--border))] flex justify-between items-center bg-[hsl(var(--muted)/0.3)] shrink-0">
              <div>
                <h2 className="text-xl font-bold">Generate AI Report</h2>
                <p className="text-sm text-[hsl(var(--muted-foreground))]">Provide custom instructions for the AI</p>
              </div>
              <button onClick={() => setShowReportModal(false)} className="p-2 rounded-full bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <p className="text-sm text-[hsl(var(--muted-foreground))]">
                The AI will automatically analyze attendance, feedback, and demographics. You can provide specific instructions to focus the analysis:
              </p>
              <textarea
                value={reportInstructions}
                onChange={(e) => setReportInstructions(e.target.value)}
                placeholder="e.g., Please focus heavily on the feedback for the keynote speaker and suggest improvements for venue management."
                className="w-full h-32 p-3 bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
            </div>
            <div className="p-6 border-t border-[hsl(var(--border))] bg-[hsl(var(--background))] shrink-0 flex gap-3">
              <button onClick={() => setShowReportModal(false)} disabled={generatingReport} className="flex-1 py-3 px-4 rounded-xl text-sm font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)] transition-colors">
                Cancel
              </button>
              <button onClick={handleGenerateReport} disabled={generatingReport} className="flex-1 py-3 px-4 gradient-accent text-white rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg active:scale-95 disabled:opacity-50">
                {generatingReport ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {generatingReport ? 'Generating...' : 'Generate Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Feedback Questions Modal */}
      {showFeedbackModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
            <div className="p-6 border-b border-[hsl(var(--border))] flex justify-between items-center bg-[hsl(var(--muted)/0.3)] shrink-0">
              <div>
                <h2 className="text-xl font-bold">Publish Feedback</h2>
                <p className="text-sm text-[hsl(var(--muted-foreground))]">Add custom questions for attendees (optional)</p>
              </div>
              <button onClick={() => setShowFeedbackModal(false)} className="p-2 rounded-full bg-[hsl(var(--muted))] hover:bg-[hsl(var(--muted)/0.8)] transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                Standard ratings (Overall, Content, Organization, Venue) are always included. Add custom questions below to gather specific feedback.
              </p>

              {customQuestions.map((q, i) => (
                <div key={q.id} className="p-4 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.2)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider">Question {i + 1}</span>
                    <button onClick={() => removeCustomQuestion(q.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    value={q.question}
                    onChange={(e) => updateCustomQuestion(q.id, 'question', e.target.value)}
                    placeholder="e.g., How was the speaker?"
                    className="w-full bg-[hsl(var(--background))] border border-[hsl(var(--border))] rounded-xl p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => updateCustomQuestion(q.id, 'type', 'text')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${q.type === 'text' ? 'bg-blue-500/20 text-blue-500 border border-blue-500/30' : 'bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]'}`}
                    >
                      <MessageSquare className="w-3 h-3" /> Text Answer
                    </button>
                    <button
                      onClick={() => updateCustomQuestion(q.id, 'type', 'rating')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${q.type === 'rating' ? 'bg-amber-500/20 text-amber-500 border border-amber-500/30' : 'bg-[hsl(var(--muted)/0.5)] text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]'}`}
                    >
                      <Star className="w-3 h-3" /> Star Rating
                    </button>
                  </div>
                </div>
              ))}

              <button
                onClick={addCustomQuestion}
                className="w-full py-3 rounded-xl border-2 border-dashed border-[hsl(var(--border))] text-sm font-medium text-[hsl(var(--muted-foreground))] hover:border-blue-500/50 hover:text-blue-500 transition-colors flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" /> Add Custom Question
              </button>
            </div>

            <div className="p-6 border-t border-[hsl(var(--border))] bg-[hsl(var(--background))] shrink-0 flex gap-3">
              <button onClick={() => setShowFeedbackModal(false)} disabled={togglingFeedback} className="flex-1 py-3 px-4 rounded-xl text-sm font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.5)] transition-colors">
                Cancel
              </button>
              <button
                onClick={handlePublishFeedbackWithQuestions}
                disabled={togglingFeedback || customQuestions.some(q => !q.question.trim())}
                className="flex-1 py-3 px-4 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg active:scale-95 disabled:opacity-50"
              >
                {togglingFeedback && <Loader2 className="w-4 h-4 animate-spin" />}
                {togglingFeedback ? 'Publishing...' : `Publish${customQuestions.length > 0 ? ` with ${customQuestions.length} Question${customQuestions.length > 1 ? 's' : ''}` : ''}`}
              </button>
            </div>
          </div>
        </div>
      )}
      <DocxReportModal eventId={eventId} open={showDocxModal} onClose={() => setShowDocxModal(false)} />
    </div>
  )
}
