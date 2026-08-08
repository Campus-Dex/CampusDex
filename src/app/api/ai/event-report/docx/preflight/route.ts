import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { format } from 'date-fns'

function isUuid(str?: string): boolean {
  if (!str || typeof str !== 'string') return false
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str)
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { eventId } = await request.json() as { eventId?: string }

    if (!isUuid(eventId)) {
      return NextResponse.json({ error: 'A valid event ID is required' }, { status: 400 })
    }

    // ── Verify authorization ──
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name, department')
      .eq('id', user.id)
      .maybeSingle()

    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('*, clubs(name)')
      .eq('id', eventId)
      .maybeSingle()

    if (eventError || !event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 })
    }

    // Fetch organizer profile separately
    let organizerProfile: { full_name?: string; department?: string } | null = null
    if (event.organizer_id) {
      const { data: orgData } = await supabase
        .from('profiles')
        .select('full_name, department')
        .eq('id', event.organizer_id)
        .maybeSingle()
      organizerProfile = orgData
    }

    const { data: volunteer } = await supabase
      .from('event_volunteers')
      .select('id')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('status', 'approved')
      .eq('role', 'coordinator')
      .maybeSingle()

    const isAuthorized =
      profile?.role === 'admin' ||
      profile?.role === 'superadmin' ||
      event.organizer_id === user.id ||
      !!volunteer

    if (!isAuthorized) {
      return NextResponse.json({ error: 'Not authorized to generate report for this event' }, { status: 403 })
    }

    // ── Gather all available data ──
    let registrationCount = 0
    let attendees: any[] = []
    let winners: any[] = []
    let schedule: any[] = []

    try {
      const { count } = await supabase.from('event_registrations').select('*', { count: 'exact', head: true }).eq('event_id', eventId)
      registrationCount = count || 0
    } catch {}

    try {
      const { data } = await supabase.from('event_attendees').select('*, profiles(full_name, department)').eq('event_id', eventId)
      attendees = data || []
    } catch {}

    try {
      const { data } = await supabase.from('event_winners').select('*, profiles(full_name, roll_no), event_teams(name)').eq('event_id', eventId).order('placement', { ascending: true })
      winners = data || []
    } catch {}

    try {
      const { data } = await supabase.from('event_schedule').select('*').eq('event_id', eventId).order('date', { ascending: true })
      schedule = data || []
    } catch {}

    // ── Derive fields ──
    const club = event.clubs as any

    const organizingDepartment = club?.name
      || organizerProfile?.department
      || profile?.department
      || ''

    const activityCoordinator = (() => {
      if (event.faculty_coordinators?.length > 0) return event.faculty_coordinators[0]
      if (event.organizer_name) return event.organizer_name
      return organizerProfile?.full_name || profile?.full_name || ''
    })()

    const activityCoCoordinator = (() => {
      const coCoords: string[] = []
      if (event.faculty_coordinators?.length > 1) {
        coCoords.push(...event.faculty_coordinators.slice(1))
      }
      if (event.student_coordinators?.length > 0) {
        coCoords.push(...event.student_coordinators)
      }
      return coCoords.length > 0 ? coCoords.join(', ') : ''
    })()

    const dateAndTime = (() => {
      try {
        const start = format(new Date(event.start_date), 'dd MMM yyyy, hh:mm a')
        const end = event.end_date ? format(new Date(event.end_date), 'dd MMM yyyy, hh:mm a') : ''
        return end ? `${start}  to  ${end}` : start
      } catch {
        return event.start_date || ''
      }
    })()

    const targetAudience = (() => {
      const depts = new Set<string>()
      attendees?.forEach((a: any) => {
        if (a.profiles?.department) depts.add(a.profiles.department)
      })
      if (depts.size > 0) {
        return `Students from ${Array.from(depts).join(', ')} departments`
      }
      return event.description ? 'All students and faculty' : ''
    })()

    const chiefGuest = (() => {
      const speakers = schedule
        ?.map((s: any) => s.speaker)
        .filter(Boolean)
      if (speakers && speakers.length > 0) return speakers.join(', ')
      return ''
    })()

    const checkinCount = attendees?.length || 0
    const totalParticipants = (() => {
      const regCount = registrationCount || 0
      if (regCount > 0 && checkinCount > 0) {
        return `Registered: ${regCount}, Attended: ${checkinCount}`
      }
      if (regCount > 0) return `${regCount}`
      return ''
    })()

    const resultsWinners = (() => {
      if (!winners || winners.length === 0) return ''
      const placementLabels: Record<number, string> = { 1: '1st Place', 2: '2nd Place', 3: '3rd Place' }
      return winners.map((w: any) => {
        const label = placementLabels[w.placement] || `Position ${w.placement}`
        const name = w.event_teams?.name || w.profiles?.full_name || 'Unknown'
        return `${label}: ${name}`
      }).join(', ')
    })()

    const isCompetitive = !event.category || event.category === 'competitive'

    // ── Build response ──
    const autoFilled = {
      eventName: event.title || '',
      organizingDepartment,
      activityCoordinator,
      activityCoCoordinator,
      dateAndTime,
      targetAudience,
      expectedOutcome: '',
      chiefGuest,
      judgesDetail: '',
      totalParticipants,
      resultsWinners,
      assessmentCriteria: '',
      rulesAndRegulations: '',
      glimpses: '',
      billsDetails: '',
      itemsReceivedIssued: '',
    }

    const missingFields: string[] = []
    if (!autoFilled.expectedOutcome) missingFields.push('expectedOutcome')
    if (!autoFilled.chiefGuest) missingFields.push('chiefGuest')
    if (!autoFilled.judgesDetail) missingFields.push('judgesDetail')
    if (!autoFilled.resultsWinners) missingFields.push('resultsWinners')
    if (!autoFilled.glimpses) missingFields.push('glimpses')
    if (!autoFilled.billsDetails) missingFields.push('billsDetails')
    if (!autoFilled.itemsReceivedIssued) missingFields.push('itemsReceivedIssued')

    return NextResponse.json({
      autoFilled,
      missingFields,
      isCompetitive,
      eventTitle: event.title,
    })
  } catch (error: any) {
    console.error('Preflight check error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to check event data' },
      { status: 500 }
    )
  }
}
