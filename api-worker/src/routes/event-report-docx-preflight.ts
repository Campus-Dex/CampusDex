import { createClient, withCookies } from '../supabase'
import { format } from 'date-fns'
import { isUuid } from '../lib/validate'

// Returns auto-filled data and which fields are missing, so the UI can ask the user
export async function handleEventReportDocxPreflight(request: Request): Promise<Response> {
  const { supabase, outgoing } = createClient(request)

  try {
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return withCookies(Response.json({ error: 'Unauthorized' }, { status: 401 }), outgoing)
    }

    const { eventId } = await request.json() as { eventId?: string }

    if (!isUuid(eventId)) {
      return withCookies(Response.json({ error: 'A valid event ID is required' }, { status: 400 }), outgoing)
    }

    // ── Verify authorization ──
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name, department')
      .eq('id', user.id)
      .single()

    const { data: event } = await supabase
      .from('events')
      .select('*, profiles!events_organizer_id_fkey(full_name, department), clubs(name)')
      .eq('id', eventId)
      .single()

    if (!event) {
      return withCookies(Response.json({ error: 'Event not found' }, { status: 404 }), outgoing)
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
      return withCookies(Response.json({ error: 'Not authorized' }, { status: 403 }), outgoing)
    }

    // ── Gather all available data ──
    const [
      { count: registrationCount },
      { data: attendees },
      { data: winners },
      { data: schedule },
    ] = await Promise.all([
      supabase.from('event_registrations').select('*', { count: 'exact', head: true }).eq('event_id', eventId),
      supabase.from('event_attendees').select('*, profiles(full_name, department)').eq('event_id', eventId),
      supabase.from('event_winners').select('*, profiles(full_name, roll_no), event_teams(name)').eq('event_id', eventId).order('placement', { ascending: true }),
      supabase.from('event_schedule').select('*').eq('event_id', eventId).order('date', { ascending: true }),
    ])

    // ── Derive fields ──
    const organizerProfile = event.profiles as any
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
    // Empty string = missing, non-empty = auto-filled
    const autoFilled = {
      eventName: event.title || '',
      organizingDepartment,
      activityCoordinator,
      activityCoCoordinator,
      dateAndTime,
      targetAudience,
      expectedOutcome: '', // always ask
      chiefGuest,
      judgesDetail: '', // always ask
      totalParticipants,
      resultsWinners,
      assessmentCriteria: '', // always ask (AI will generate if user skips)
      rulesAndRegulations: '', // always ask (AI will generate if user skips)
      glimpses: '', // always ask
      billsDetails: '', // always ask
      itemsReceivedIssued: '', // always ask
    }

    // Determine which fields need user input
    const missingFields: string[] = []
    if (!autoFilled.expectedOutcome) missingFields.push('expectedOutcome')
    if (!autoFilled.chiefGuest) missingFields.push('chiefGuest')
    if (!autoFilled.judgesDetail) missingFields.push('judgesDetail')
    if (!autoFilled.resultsWinners) missingFields.push('resultsWinners')
    if (!autoFilled.glimpses) missingFields.push('glimpses')
    if (!autoFilled.billsDetails) missingFields.push('billsDetails')
    if (!autoFilled.itemsReceivedIssued) missingFields.push('itemsReceivedIssued')

    return withCookies(
      Response.json({
        autoFilled,
        missingFields,
        isCompetitive,
        eventTitle: event.title,
      }),
      outgoing
    )
  } catch (error: any) {
    console.error('Preflight check error:', error)
    return withCookies(
      Response.json({ error: error.message || 'Failed to check event data' }, { status: 500 }),
      outgoing
    )
  }
}
