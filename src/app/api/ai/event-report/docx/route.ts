import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { Packer } from 'docx'
import { buildEventReportDocx } from '@/lib/docx-report'
import { GoogleGenerativeAI } from '@google/generative-ai'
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

    const body = await request.json() as any
    const { eventId, userOverrides, creativeImage, photos } = body

    if (!isUuid(eventId)) {
      return NextResponse.json({ error: 'A valid event ID is required' }, { status: 400 })
    }

    const overrides = userOverrides || {}

    // Verify authorization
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
      return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
    }

    // Gather database info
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

    const club = event.clubs as any

    const organizingDepartment = overrides.organizingDepartment
      || club?.name
      || organizerProfile?.department
      || profile?.department
      || '--'

    const activityCoordinator = overrides.activityCoordinator || (() => {
      if (event.faculty_coordinators?.length > 0) return event.faculty_coordinators[0]
      if (event.organizer_name) return event.organizer_name
      return organizerProfile?.full_name || profile?.full_name || '--'
    })()

    const activityCoCoordinator = overrides.activityCoCoordinator || (() => {
      const coCoords: string[] = []
      if (event.faculty_coordinators?.length > 1) {
        coCoords.push(...event.faculty_coordinators.slice(1))
      }
      if (event.student_coordinators?.length > 0) {
        coCoords.push(...event.student_coordinators)
      }
      return coCoords.length > 0 ? coCoords.join(', ') : '--'
    })()

    const dateAndTime = overrides.dateAndTime || (() => {
      try {
        const start = format(new Date(event.start_date), 'dd MMM yyyy, hh:mm a')
        const end = event.end_date ? format(new Date(event.end_date), 'dd MMM yyyy, hh:mm a') : ''
        return end ? `${start}  to  ${end}` : start
      } catch {
        return event.start_date || '--'
      }
    })()

    const checkinCount = attendees?.length || 0
    const totalParticipants = overrides.totalParticipants || (() => {
      const regCount = registrationCount || 0
      if (regCount > 0 && checkinCount > 0) return `Registered: ${regCount}, Attended: ${checkinCount}`
      if (regCount > 0) return `${regCount}`
      return '--'
    })()

    const resultsWinners = overrides.resultsWinners || (() => {
      if (!winners || winners.length === 0) return '--'
      const placementLabels: Record<number, string> = { 1: '1st Place', 2: '2nd Place', 3: '3rd Place' }
      return winners.map((w: any) => {
        const label = placementLabels[w.placement] || `Position ${w.placement}`
        const name = w.event_teams?.name || w.profiles?.full_name || 'Unknown'
        return `${label}: ${name}`
      }).join(', ')
    })()

    const chiefGuest = overrides.chiefGuest || (() => {
      const speakers = schedule?.map((s: any) => s.speaker).filter(Boolean)
      if (speakers && speakers.length > 0) return speakers.join(', ')
      return '--'
    })()

    const targetAudience = overrides.targetAudience || (() => {
      const depts = new Set<string>()
      attendees?.forEach((a: any) => {
        if (a.profiles?.department) depts.add(a.profiles.department)
      })
      if (depts.size > 0) return `Students from ${Array.from(depts).join(', ')} departments`
      return event.description ? 'All students and faculty' : '--'
    })()

    // Generate AI content if missing
    let expectedOutcome = overrides.expectedOutcome
    let assessmentCriteria = overrides.assessmentCriteria
    let rulesAndRegulations = overrides.rulesAndRegulations

    const apiKey = (process.env.GEMINI_API_KEY || '').trim()
    if (apiKey && (!expectedOutcome || !assessmentCriteria || !rulesAndRegulations)) {
      try {
        const genAI = new GoogleGenerativeAI(apiKey)
        const textModel = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })

        const prompt = `Generate formal content for a college event report document.
Event Title: "${event.title}"
Event Category: "${event.category || 'General'}"
Description: "${event.description || ''}"

Return JSON:
{
  "expectedOutcome": "${expectedOutcome ? expectedOutcome : 'Generate 2-3 sentences on learning outcomes'}",
  "assessmentCriteria": "${assessmentCriteria ? assessmentCriteria : 'Generate 2-3 sentences on assessment criteria'}",
  "rulesAndRegulations": "${rulesAndRegulations ? rulesAndRegulations : 'Generate 2-3 sentences on rules and regulations'}"
}`

        const aiRes = await textModel.generateContent(prompt)
        const text = aiRes.response.text().trim()
        const match = text.match(/\{[\s\S]*\}/)
        if (match) {
          const parsed = JSON.parse(match[0])
          if (!expectedOutcome && parsed.expectedOutcome) expectedOutcome = parsed.expectedOutcome
          if (!assessmentCriteria && parsed.assessmentCriteria) assessmentCriteria = parsed.assessmentCriteria
          if (!rulesAndRegulations && parsed.rulesAndRegulations) rulesAndRegulations = parsed.rulesAndRegulations
        }
      } catch (aiErr) {
        console.warn('AI generation fallback error:', aiErr)
      }
    }

    const docxData = {
      eventName: event.title || '--',
      organizingDepartment,
      activityCoordinator,
      activityCoCoordinator,
      dateAndTime,
      targetAudience: targetAudience || '--',
      expectedOutcome: expectedOutcome || 'Students gained practical skills and collaborative exposure.',
      chiefGuest: chiefGuest || '--',
      judgesDetail: overrides.judgesDetail || '--',
      totalParticipants,
      resultsWinners,
      assessmentCriteria: assessmentCriteria || 'Evaluation based on technical clarity, innovation, and adherence to time.',
      rulesAndRegulations: rulesAndRegulations || 'Standard institutional guidelines and code of conduct applied.',
      glimpses: overrides.glimpses || 'Enclosed in Annexure',
      billsDetails: overrides.billsDetails || '--',
      itemsReceivedIssued: overrides.itemsReceivedIssued || '--',
      creativeImage,
      photos,
    }

    const doc = buildEventReportDocx(docxData)
    const buffer = await Packer.toBuffer(doc)

    const sanitizedTitle = (event.title || 'event_report')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .slice(0, 40)

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${sanitizedTitle}_report.docx"`,
      },
    })
  } catch (error: any) {
    console.error('Docx report generation failed:', error)
    return NextResponse.json({ error: error.message || 'Failed to generate docx report' }, { status: 500 })
  }
}
