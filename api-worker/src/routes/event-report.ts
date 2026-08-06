import { createClient, withCookies } from '../supabase'
import { generateEventReportAI } from '../lib/ai'
import { isOptionalString, isUuid } from '../lib/validate'

export async function handleEventReport(request: Request): Promise<Response> {
  const { supabase, outgoing } = createClient(request)

  try {
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return withCookies(Response.json({ error: 'Unauthorized' }, { status: 401 }), outgoing)
    }

    const { eventId, userPrompt } = await request.json() as { eventId?: string; userPrompt?: string }

    if (!isUuid(eventId)) {
      return withCookies(Response.json({ error: 'A valid event ID is required' }, { status: 400 }), outgoing)
    }
    // userPrompt is interpolated into the AI prompt — bound its size.
    if (!isOptionalString(userPrompt, 2000)) {
      return withCookies(Response.json({ error: 'Prompt too long (max 2000 characters)' }, { status: 400 }), outgoing)
    }

    // Verify user is organizer, admin, superadmin, or coordinator
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    const { data: event } = await supabase
      .from('events')
      .select('*')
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
      return withCookies(Response.json({ error: 'Not authorized to generate report' }, { status: 403 }), outgoing)
    }

    // Create report record
    const { data: report, error: createError } = await supabase
      .from('event_reports')
      .insert({
        event_id: eventId,
        generated_by: user.id,
        status: 'generating',
      })
      .select()
      .single()

    if (createError) throw createError

    // Gather all event data
    const [
      { count: registrationCount },
      { data: attendees },
      { data: feedback },
      { data: volunteers },
      { data: winners },
    ] = await Promise.all([
      supabase.from('event_registrations').select('*', { count: 'exact', head: true }).eq('event_id', eventId),
      supabase.from('event_attendees').select('*, profiles(full_name, department)').eq('event_id', eventId),
      supabase.from('event_feedback').select('*').eq('event_id', eventId),
      supabase.from('event_volunteer_assignments').select('*, profiles(full_name, department)').eq('event_id', eventId),
      supabase.from('event_winners').select('*, profiles(full_name, department)').eq('event_id', eventId),
    ])

    // Calculate department breakdown
    const deptBreakdown: Record<string, number> = {}
    attendees?.forEach((a: any) => {
      const dept = a.profiles?.department || 'Unknown'
      deptBreakdown[dept] = (deptBreakdown[dept] || 0) + 1
    })

    // Calculate feedback averages
    const avgFeedback = feedback?.length
      ? feedback.reduce((sum: number, f: any) => sum + f.overall_rating, 0) / feedback.length
      : 0

    const checkinCount = attendees?.length || 0
    const attendanceRate = registrationCount ? Math.round((checkinCount / registrationCount) * 100) : 0

    const eventData = {
      title: event.title,
      start_date: event.start_date,
      end_date: event.end_date,
      location: event.location,
      registrations: registrationCount || 0,
      checkins: checkinCount,
      attendanceRate,
      departmentBreakdown: deptBreakdown,
      avgFeedback: avgFeedback.toFixed(1),
      volunteerCount: volunteers?.length || 0,
      winners: winners?.map((w: any) => ({
        name: w.profiles?.full_name,
        position: w.position,
      })) || [],
      totalFeedbackResponses: feedback?.length || 0,
      customFeedbackSummary: [] as { question: string, type: string, avgRating?: string, textResponses?: string[] }[],
    }

    // Aggregate custom feedback answers
    const feedbackQuestions = event.feedback_questions || []
    if (feedbackQuestions.length > 0 && feedback?.length) {
      for (const q of feedbackQuestions) {
        const answers = feedback
          .map((f: any) => f.custom_answers?.[q.id])
          .filter((a: any) => a !== undefined && a !== null && a !== '')

        if (q.type === 'rating') {
          const numericAnswers = answers.map(Number).filter((n: number) => !isNaN(n))
          const avg = numericAnswers.length ? (numericAnswers.reduce((s: number, v: number) => s + v, 0) / numericAnswers.length) : 0
          eventData.customFeedbackSummary.push({
            question: q.question,
            type: 'rating',
            avgRating: avg.toFixed(1),
          })
        } else {
          eventData.customFeedbackSummary.push({
            question: q.question,
            type: 'text',
            textResponses: answers.slice(0, 20) as string[], // cap at 20 for prompt size
          })
        }
      }
    }

    // Generate AI summary
    const aiSummary = await generateEventReportAI(eventData, userPrompt)

    // Update report with data
    const reportData = {
      ...eventData,
      feedback_summary: {
        total_responses: feedback?.length || 0,
        avg_overall: avgFeedback.toFixed(1),
        avg_content: feedback?.length
          ? (feedback.reduce((s: number, f: any) => s + (f.content_rating || 0), 0) / feedback.length).toFixed(1)
          : 0,
        avg_organization: feedback?.length
          ? (feedback.reduce((s: number, f: any) => s + (f.organization_rating || 0), 0) / feedback.length).toFixed(1)
          : 0,
        avg_venue: feedback?.length
          ? (feedback.reduce((s: number, f: any) => s + (f.venue_rating || 0), 0) / feedback.length).toFixed(1)
          : 0,
      },
      volunteer_details: volunteers?.map((v: any) => ({
        name: v.profiles?.full_name,
        department: v.profiles?.department,
        hours: v.hours_logged,
        rating: v.performance_rating,
      })),
      custom_feedback: eventData.customFeedbackSummary,
    }

    await supabase
      .from('event_reports')
      .update({
        report_data: reportData,
        ai_summary: aiSummary,
        status: 'completed',
      })
      .eq('id', report.id)

    return withCookies(
      Response.json({
        reportId: report.id,
        data: reportData,
        summary: aiSummary,
      }),
      outgoing
    )
  } catch (error: any) {
    console.error('Event report error:', error)
    return withCookies(
      Response.json({ error: error.message || 'Failed to generate report (Unknown error)' }, { status: 500 }),
      outgoing
    )
  }
}
