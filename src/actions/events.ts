'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { XP_REWARDS } from '@/lib/constants'
import { sanitizeFilterValue } from '@/lib/sanitize'
import { isAdmin, isClubLeader, canCreateEvents } from '@/lib/roles'
import { logActivity, logView } from './activity-logs'
import { getMissingProfileFields, INCOMPLETE_PROFILE_ERROR } from '@/lib/profile-completion'
import { revalidatePath } from 'next/cache'

/**
 * Registration is gated on a complete profile: attendance sheets, certificates
 * and organiser exports all read these columns, so a half-filled profile makes
 * the registration useless downstream. Enforced here, not just in the UI,
 * because server actions are callable directly.
 */
async function profileIncomplete(supabase: any, userId: string) {
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, department, roll_no, batch, phone, year')
    .eq('id', userId)
    .maybeSingle()
  return getMissingProfileFields(profile).length > 0
}

export async function fetchEvents(filter?: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  let isFacultyOrAdmin = false
  if (user) {
    const role = await getSessionRole()
    isFacultyOrAdmin = role === 'faculty' || role === 'admin' || role === 'superadmin'
  }

  let query = supabase
    .from('events')
    .select('*, profiles!events_organizer_id_fkey(id, full_name, avatar_url, department, role), clubs(id, name, logo_url)')
    .order('created_at', { ascending: false })
    // ponytail: flat cap, no pagination. The events list decoded every row in
    // the table into the isolate; 100 newest covers every real filter view.
    // Swap for cursor pagination if a campus ever runs more than that.
    .limit(100)

  // Non-faculty users should only see non-faculty events
  if (!isFacultyOrAdmin) {
    query = query.eq('is_faculty_only', false)
  }

  const now = new Date().toISOString()

  if (filter === 'faculty-only' && isFacultyOrAdmin) {
    query = query.gte('end_date', now).eq('is_faculty_only', true)
  } else if (filter === 'upcoming' || filter === 'all' || !filter) {
    query = query.gte('end_date', now)
  } else if (filter === 'club-organized') {
    query = query.gte('end_date', now).not('club_id', 'is', null)
  } else if (filter === 'past') {
    query = query.lt('end_date', now)
  } else if (filter === 'my-events' && user) {
    const { data: registrations } = await supabase
      .from('event_registrations')
      .select('event_id')
      .eq('user_id', user.id)
    const eventIds = (registrations as any[] || []).map((r: any) => r.event_id)
    if (eventIds.length > 0) {
      query = query.in('id', eventIds)
    } else {
      return { events: [] }
    }
  } else if (filter === 'bookmarks' && user) {
    const { data: bookmarks } = await (supabase as any)
      .from('event_bookmarks')
      .select('event_id')
      .eq('user_id', user.id)
    const eventIds = (bookmarks as any[] || []).map((r: any) => r.event_id)
    if (eventIds.length > 0) {
      query = query.in('id', eventIds)
    } else {
      return { events: [] }
    }
  }

  const { data, error } = await query

  if (error) return { error: error.message, events: [] }

  const nowMs = Date.now()
  const sortedEvents = (data || []).sort((a: any, b: any) => {
    const aStart = new Date(a.start_date).getTime()
    const aEnd = new Date(a.end_date).getTime()
    const bStart = new Date(b.start_date).getTime()
    const bEnd = new Date(b.end_date).getTime()

    const aOngoing = aStart <= nowMs && aEnd >= nowMs
    const bOngoing = bStart <= nowMs && bEnd >= nowMs

    // 1. Ongoing events always come first
    if (aOngoing && !bOngoing) return -1
    if (!aOngoing && bOngoing) return 1

    // 2. Then order by created_at descending (most recently listed first)
    const aCreated = new Date(a.created_at || a.start_date).getTime()
    const bCreated = new Date(b.created_at || b.start_date).getTime()
    return bCreated - aCreated
  })

  return { events: sortedEvents }
}

export async function fetchEvent(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: event, error } = await supabase
    .from('events')
    .select('*, profiles!events_organizer_id_fkey(*), clubs(*)')
    .eq('id', eventId)
    .single()

  if (error) return { error: error.message }

  if (event?.is_faculty_only) {
    let isFacultyOrAdmin = false
    if (user) {
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
      const role = profile?.role
      isFacultyOrAdmin = role === 'faculty' || role === 'admin' || role === 'superadmin'
    }
    if (!isFacultyOrAdmin && event.organizer_id !== user?.id) {
      return { error: 'This event is restricted to faculty members only.' }
    }
  }

  if (user) {
    logView({
      userId: user.id,
      action: 'event.view',
      entityId: eventId,
      metadata: { title: (event as any)?.title ?? null },
      description: `Viewed event "${(event as any)?.title || eventId}"`,
    })
  }

  let isRegistered = false
  let isBookmarked = false
  let isReminded = false
  let userRegistration: any = null
  let userTeam: any = null
  let teamMembers: any[] = []

  if (user) {
    const { data: reg } = await supabase
      .from('event_registrations')
      .select('*, event_teams(*)')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle()
    
    if (reg) {
      isRegistered = true
      userRegistration = reg
      userTeam = reg.event_teams || null

      if (reg.team_id) {
        const { data: members } = await supabase
          .from('event_registrations')
          .select('*, profiles(*)')
          .eq('team_id', reg.team_id)
          .order('registered_at', { ascending: true })
        teamMembers = members || []
      }
    }

    const { data: bmk } = await (supabase as any)
      .from('event_bookmarks')
      .select('id')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle()
    isBookmarked = !!bmk

    const { data: rem } = await (supabase as any)
      .from('event_reminders')
      .select('id')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .maybeSingle()
    isReminded = !!rem
  }

  // Fetch attendees (for avatar preview / general attendee list)
  const { data: attendees } = await supabase
    .from('event_registrations')
    .select('*, profiles(*), event_teams(*)')
    .eq('event_id', eventId)
    .order('registered_at', { ascending: true })
    .limit(50)

  return {
    event,
    isRegistered,
    isBookmarked,
    isReminded,
    userRegistration,
    userTeam,
    teamMembers,
    attendees: attendees || []
  }
}

async function getClientForEvent(eventId: string, userId: string) {
  const supabase = await createClient()
  
  // 1. Check if admin
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).single()
  if (isAdmin(profile?.role)) {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY
      )
    }
    return supabase
  }

  // 2. Check if main organizer
  const { data: event } = await supabase.from('events').select('organizer_id').eq('id', eventId).single()
  if (event?.organizer_id === userId) {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY
      )
    }
    return supabase
  }

  // 3. Check if approved coordinator
  const { data: volunteer } = await supabase
    .from('event_volunteers')
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .eq('status', 'approved')
    .eq('role', 'coordinator')
    .maybeSingle()

  if (volunteer) {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY
      )
    }
    console.warn("SUPABASE_SERVICE_ROLE_KEY is not defined. Falling back to default user client. RLS policies will apply.")
    return supabase
  }

  throw new Error('Unauthorized')
}

export async function fetchAllEventRegistrations(eventId: string) {
  const supabase = await createClient()
  
  // Get all registrations
  const { data: registrations } = await supabase
    .from('event_registrations')
    .select('*, profiles(*), event_teams(*)')
    .eq('event_id', eventId)
    .order('registered_at', { ascending: true })

  // Get all check-ins to map attendance status
  const { data: attendees } = await supabase
    .from('event_attendees')
    .select('user_id, check_in_time')
    .eq('event_id', eventId)

  return { registrations: registrations || [], attendees: attendees || [] }
}

export async function registerForEvent(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  if (await profileIncomplete(supabase, user.id)) {
    return { error: INCOMPLETE_PROFILE_ERROR }
  }

  // Check capacity
  const { data: event } = await supabase
    .from('events')
    .select('max_attendees, registered_count, club_id, is_club_only')
    .eq('id', eventId)
    .single()

  const ev = event as any

  if (ev?.is_club_only && ev?.club_id) {
    const { data: membership } = await supabase
      .from('club_members')
      .select('id')
      .eq('club_id', ev.club_id)
      .eq('user_id', user.id)
      .maybeSingle()
      
    if (!membership) {
      return { error: 'This event is restricted to club members only' }
    }
  }

  // Prevent volunteers from registering as participants, unless rejected
  const { data: volunteer } = await (supabase.from('event_volunteers') as any)
    .select('id, status')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .neq('status', 'rejected')
    .maybeSingle()
  if (volunteer) return { error: 'You are already a volunteer for this event' }
  if (ev?.max_attendees && ev.registered_count >= ev.max_attendees) {
    return { error: 'Event is full' }
  }

  const { data: registrationData, error } = await supabase
    .from('event_registrations')
    .insert({ event_id: eventId, user_id: user.id } as any)
    .select('id')
    .single()

  if (error) {
    if (error.code === '23505') return { error: 'Already registered' }
    return { error: error.message }
  }

  // Dispatch transactional ticket email asynchronously via Resend
  (async () => {
    try {
      const [{ data: eventDetails }, { data: profileDetails }] = await Promise.all([
        supabase.from('events').select('title, start_time, location').eq('id', eventId).maybeSingle(),
        supabase.from('profiles').select('email, full_name').eq('id', user.id).maybeSingle(),
      ])

      const userEmail = profileDetails?.email || user.email
      if (userEmail && eventDetails?.title) {
        const { sendEventRegistrationTicketEmail } = await import('@/lib/email')
        await sendEventRegistrationTicketEmail({
          toEmail: userEmail,
          toName: profileDetails?.full_name || 'Student',
          eventTitle: eventDetails.title,
          eventDate: eventDetails.start_time ? new Date(eventDetails.start_time).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : undefined,
          eventLocation: eventDetails.location || undefined,
          ticketId: registrationData?.id,
        })
      }
    } catch (err) {
      console.error('Failed to send registration ticket email:', err)
    }
  })()

  logActivity({
    userId: user.id,
    action: 'event.register',
    entityType: 'event',
    entityId: eventId,
    metadata: { registrationId: registrationData?.id },
    description: 'Registered for an event',
  })

  return { success: true }
}

function generateTeamCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let result = ''
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

export async function registerForTeamEvent(
  eventId: string,
  type: 'create' | 'join',
  payload: { teamName?: string; teamCode?: string }
) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  if (await profileIncomplete(supabase, user.id)) {
    return { error: INCOMPLETE_PROFILE_ERROR }
  }

  // Check event capacity
  const { data: event } = await supabase
    .from('events')
    .select('max_attendees, registered_count, max_team_size, club_id, is_club_only')
    .eq('id', eventId)
    .single()

  const ev = event as any

  if (ev?.is_club_only && ev?.club_id) {
    const { data: membership } = await supabase
      .from('club_members')
      .select('id')
      .eq('club_id', ev.club_id)
      .eq('user_id', user.id)
      .maybeSingle()
      
    if (!membership) {
      return { error: 'This event is restricted to club members only' }
    }
  }

  // Prevent volunteers from registering as participants, unless rejected
  const { data: volunteer } = await (supabase.from('event_volunteers') as any)
    .select('id, status')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .neq('status', 'rejected')
    .maybeSingle()
  if (volunteer) return { error: 'You are already a volunteer for this event' }
  if (ev?.max_attendees && ev.registered_count >= ev.max_attendees) {
    return { error: 'Event is full' }
  }

  let teamId: string

  if (type === 'create') {
    const teamName = payload.teamName?.trim()
    if (!teamName) return { error: 'Team name is required' }
    
    // Generate unique code
    let code = ''
    let isUnique = false
    while (!isUnique) {
      code = generateTeamCode()
      const { data: existingTeam } = await supabase
        .from('event_teams')
        .select('id')
        .eq('code', code)
        .maybeSingle()
      if (!existingTeam) isUnique = true
    }

    const { data: newTeam, error: teamErr } = await supabase
      .from('event_teams')
      .insert({
        event_id: eventId,
        name: teamName,
        code,
        creator_id: user.id
      } as any)
      .select('id')
      .single()

    if (teamErr) return { error: teamErr.message }
    teamId = (newTeam as any).id

  } else if (type === 'join') {
    const teamCode = payload.teamCode?.trim().toUpperCase()
    if (!teamCode) return { error: 'Team code is required' }

    const { data: team, error: teamErr } = await supabase
      .from('event_teams')
      .select('id, event_id')
      .eq('code', teamCode)
      .single()

    if (teamErr || !team) return { error: 'Invalid team code' }
    if ((team as any).event_id !== eventId) return { error: 'This code belongs to a different event' }

    teamId = (team as any).id

    // Check team capacity
    if (ev?.max_team_size) {
      const { count } = await supabase
        .from('event_registrations')
        .select('*', { count: 'exact', head: true })
        .eq('team_id', teamId)
      
      if (count && count >= ev.max_team_size) {
        return { error: 'Team is already full' }
      }
    }
  } else {
    return { error: 'Invalid registration type' }
  }

  // Check if user is already registered for this event
  const { data: existingReg } = await supabase
    .from('event_registrations')
    .select('id, team_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle()

  let finalRegistrationId: string | undefined

  if (existingReg) {
    if (existingReg.team_id && existingReg.team_id === teamId) {
      return { success: true, teamId }
    }
    if (existingReg.team_id) {
      return { error: 'You are already registered in a team for this event. Please unregister first if you wish to switch teams.' }
    }
    // Attach existing solo registration to this team
    const { error: updateErr } = await supabase
      .from('event_registrations')
      .update({ team_id: teamId } as any)
      .eq('id', existingReg.id)

    if (updateErr) return { error: updateErr.message }
    finalRegistrationId = existingReg.id
  } else {
    // Register user with team_id
    const { data: insertedReg, error: insertErr } = await supabase
      .from('event_registrations')
      .insert({ event_id: eventId, user_id: user.id, team_id: teamId } as any)
      .select('id')
      .single()

    if (insertErr) {
      if (insertErr.code === '23505') return { error: 'Already registered' }
      return { error: insertErr.message }
    }
    finalRegistrationId = (insertedReg as any)?.id
  }

  // Dispatch transactional ticket email asynchronously via Resend
  (async () => {
    try {
      const [{ data: eventDetails }, { data: profileDetails }, { data: teamDetails }] = await Promise.all([
        supabase.from('events').select('title, start_time, location').eq('id', eventId).maybeSingle(),
        supabase.from('profiles').select('email, full_name').eq('id', user.id).maybeSingle(),
        supabase.from('event_teams').select('name, code').eq('id', teamId).maybeSingle(),
      ])

      const userEmail = profileDetails?.email || user.email
      if (userEmail && eventDetails?.title) {
        const { sendEventRegistrationTicketEmail } = await import('@/lib/email')
        await sendEventRegistrationTicketEmail({
          toEmail: userEmail,
          toName: profileDetails?.full_name || 'Student',
          eventTitle: `${eventDetails.title}${teamDetails?.name ? ` (Team: ${teamDetails.name})` : ''}`,
          eventDate: eventDetails.start_time ? new Date(eventDetails.start_time).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : undefined,
          eventLocation: eventDetails.location || undefined,
          ticketId: finalRegistrationId,
        })
      }
    } catch (err) {
      console.error('Failed to send team registration ticket email:', err)
    }
  })()

  logActivity({
    userId: user.id,
    action: 'event.register',
    entityType: 'event',
    entityId: eventId,
    metadata: {
      teamId,
      mode: type,
      teamName: payload.teamName?.trim() ?? null,
      teamCode: payload.teamCode?.trim().toUpperCase() ?? null,
    },
    description: type === 'create'
      ? `Created team "${payload.teamName?.trim()}" and registered for an event`
      : 'Joined a team and registered for an event',
  })

  return { success: true, teamId }
}

export async function unregisterFromEvent(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase
    .from('event_registrations')
    .delete()
    .eq('event_id', eventId)
    .eq('user_id', user.id)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.unregister',
    entityType: 'event',
    entityId: eventId,
    description: 'Cancelled event registration',
  })

  return { success: true }
}

export async function createEvent(formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, can_create_events')
    .eq('id', user.id)
    .single()
  if (!canCreateEvents(profile as any)) {
    return { error: 'You do not have permission to create events. Ask an admin to enable event creation for your account.' }
  }

  const title = formData.get('title') as string
  const description = formData.get('description') as string
  const location = formData.get('location') as string
  const start_date = formData.get('start_date') as string
  const end_date = formData.get('end_date') as string

  if (start_date && end_date) {
    const start = new Date(start_date)
    const end = new Date(end_date)
    if (end < start) {
      return { error: 'Event end date must be after start date.' }
    }
    if (end.getTime() < Date.now() - 5 * 60 * 1000) {
      return { error: 'Event end date cannot be in the past.' }
    }
  }
  const club_id = formData.get('club_id') as string || null
  const max_attendees = parseInt(formData.get('max_attendees') as string) || null
  const organizer_name = formData.get('organizer_name') as string || null
  const banner = formData.get('banner') as File | null
  
  const is_team_event = formData.get('is_team_event') === 'on' || formData.get('is_team_event') === 'true'
  const is_club_only = formData.get('is_club_only') === 'on' || formData.get('is_club_only') === 'true'
  const is_faculty_only = formData.get('is_faculty_only') === 'on' || formData.get('is_faculty_only') === 'true'
  const checkin_only = formData.get('checkin_only') === 'on' || formData.get('checkin_only') === 'true'
  const require_daily_attendance = formData.get('require_daily_attendance') === 'on'
  const faculty_coordinators_str = formData.get('faculty_coordinators') as string
  const faculty_coordinators = faculty_coordinators_str 
    ? faculty_coordinators_str.split(',').map(s => s.trim()).filter(Boolean)
    : []
  
  const faculty_coordinators_emails_str = formData.get('faculty_coordinators_emails') as string
  const faculty_coordinators_emails = faculty_coordinators_emails_str
    ? faculty_coordinators_emails_str.split(',').map(s => s.trim()).filter(Boolean)
    : []
  
  const student_coordinators_str = formData.get('student_coordinators') as string
  const student_coordinators = student_coordinators_str
    ? student_coordinators_str.split(',').map(s => s.trim()).filter(Boolean)
    : []

  const student_coordinators_emails_str = formData.get('student_coordinators_emails') as string
  const student_coordinators_emails = student_coordinators_emails_str
    ? student_coordinators_emails_str.split(',').map(s => s.trim()).filter(Boolean)
    : []
    
  const category = formData.get('category') as string || 'competitive'
  const min_team_size = parseInt(formData.get('min_team_size') as string) || 1
  const max_team_size = parseInt(formData.get('max_team_size') as string) || null

  let banner_url = null
  let banner_file_id = null
  if (banner && banner.size > 0) {
    const { uploadToImageKit } = await import('./imagekit-actions')
    const uploadResult = await uploadToImageKit(banner, 'events')
    if (uploadResult.error) return { error: 'Failed to upload banner: ' + uploadResult.error }
    banner_url = uploadResult.data!.url
    banner_file_id = uploadResult.data!.fileId
  }

  let clientToUse = supabase
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    clientToUse = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
  }

  const cleanClubId = club_id && club_id !== 'null' && club_id !== 'undefined' && club_id.trim() !== '' ? club_id.trim() : null

  const { data, error } = await clientToUse
    .from('events')
    .insert({
      title, description, location, start_date, end_date,
      club_id: cleanClubId, organizer_id: user.id, max_attendees,
      organizer_name, banner_url, banner_file_id,
      is_team_event, min_team_size, max_team_size, is_club_only, is_faculty_only, checkin_only,
      require_daily_attendance, faculty_coordinators, student_coordinators,
      faculty_coordinators_emails, student_coordinators_emails, category
    } as any)
    .select()
    .single()

  if (error) return { error: error.message }

  // Assign direct/full access to coordinators by inserting into event_volunteers
  const eventId = (data as any).id
  const allEmails = [...faculty_coordinators_emails, ...student_coordinators_emails].map(e => e.toLowerCase().trim())
  if (allEmails.length > 0) {
    const { data: matchedProfiles } = await supabase
      .from('profiles')
      .select('id, email')
      .in('email', allEmails)

    if (matchedProfiles && matchedProfiles.length > 0) {
      const volunteersToInsert = matchedProfiles.map(p => ({
        event_id: eventId,
        user_id: p.id,
        role: 'coordinator',
        status: 'approved',
        can_scan: true
      }))

      const { error: upsertError } = await clientToUse
        .from('event_volunteers')
        .upsert(volunteersToInsert, { onConflict: 'event_id, user_id' })
      
      if (upsertError) {
        console.error("Failed to upsert coordinators:", upsertError)
      }
    }
  }

  // Award XP
  try {
    await supabase.rpc('increment_xp', {
      target_user_id: user.id,
      xp_amount: XP_REWARDS.CREATE_EVENT,
      xp_reason: 'Created an event',
      xp_source_type: 'event',
      xp_source_id: (data as any).id,
    } as any)
  } catch (xpErr) {
    console.error('Failed to increment XP for event creation:', xpErr)
  }

  logActivity({
    userId: user.id,
    action: 'event.create',
    entityType: 'event',
    entityId: (data as any).id,
    metadata: { title, category },
    description: `Created event "${title}"`,
  })

  return { data }
}

export async function deleteEvent(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Must be admin or organizer
  const [profileRes, eventRes] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('events').select('organizer_id').eq('id', eventId).single()
  ])
  
  if (!isAdmin(profileRes.data?.role) && eventRes.data?.organizer_id !== user.id) {
    return { error: 'Unauthorized to delete this event' }
  }

  let clientToUse = supabase
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    clientToUse = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
  }

  const { error } = await clientToUse.from('events').delete().eq('id', eventId)
  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.delete',
    entityType: 'event',
    entityId: eventId,
    description: `Deleted an event`,
  })

  return { success: true }
}

export async function updateEventCategory(eventId: string, category: string) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const { data: before } = await client.from('events').select('category').eq('id', eventId).single()

  const { error } = await client.from('events').update({ category } as any).eq('id', eventId)
  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.update',
    entityType: 'event',
    entityId: eventId,
    before: before as any,
    after: { category },
    description: `Changed event category to ${category}`,
  })

  return { success: true }
}

export async function updateEventTiming(eventId: string, start_date: string, end_date: string) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const { data: before } = await client
    .from('events')
    .select('start_date, end_date')
    .eq('id', eventId)
    .single()

  const { error } = await client
    .from('events')
    .update({ start_date, end_date } as any)
    .eq('id', eventId)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.update',
    entityType: 'event',
    entityId: eventId,
    before: before as any,
    after: { start_date, end_date },
    description: 'Changed event timing',
  })

  return { success: true }
}

export async function updateEventBanner(eventId: string, formData: FormData) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const banner = formData.get('banner') as File | null
  if (!banner || banner.size === 0) return { error: 'No banner provided' }

  const { uploadToImageKit } = await import('./imagekit-actions')
  const uploadResult = await uploadToImageKit(banner, 'events')
  if (uploadResult.error) return { error: 'Failed to upload banner: ' + uploadResult.error }

  // Clean up old banner if it has a file ID
  const { data: oldEvent } = await client.from('events').select('banner_file_id').eq('id', eventId).single()
  
  const { error } = await client.from('events').update({
    banner_url: uploadResult.data!.url,
    banner_file_id: uploadResult.data!.fileId,
  } as any).eq('id', eventId)
  if (error) return { error: error.message }

  // Clean up old file (fire-and-forget)
  if (oldEvent?.banner_file_id) {
    const { deleteImageKitFile } = await import('./imagekit-actions')
    deleteImageKitFile(oldEvent.banner_file_id).catch(console.error)
  }

  logActivity({
    userId: user.id,
    action: 'event.update',
    entityType: 'event',
    entityId: eventId,
    metadata: { fileName: banner.name, size: banner.size },
    before: { banner_file_id: oldEvent?.banner_file_id ?? null },
    after: { banner_file_id: uploadResult.data!.fileId },
    description: 'Changed event banner',
  })

  return { success: true, banner_url: uploadResult.data!.url }
}

export async function updateEventDetails(eventId: string, updates: Record<string, any>) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const { data: before } = await client.from('events').select('*').eq('id', eventId).single()

  const { error } = await client
    .from('events')
    .update(updates as any)
    .eq('id', eventId)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.update',
    entityType: 'event',
    entityId: eventId,
    before: before as any,
    after: updates,
    description: `Updated event details (${Object.keys(updates).join(', ')})`,
  })

  return { success: true }
}

export async function volunteerForEvent(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Prevent participants from volunteering
  const { data: participant } = await (supabase.from('event_registrations') as any)
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (participant) return { error: 'You are already registered as a participant' }

  const { error } = await (supabase.from('event_volunteers') as any)
    .insert({ event_id: eventId, user_id: user.id })

  if (error && error.code !== '23505') return { error: error.message }

  // (event_id, user_id) is unique and a rejected application leaves its row
  // behind, so re-applying collides. Reopen that row instead of blocking them.
  // RLS only grants UPDATE on this table to organizers, hence the admin client;
  // the row is still pinned to the caller's own user_id below.
  if (error) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return { error: 'Could not reopen your application - the server is missing SUPABASE_SERVICE_ROLE_KEY.' }
    }
    const admin = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
    const { data: reopened, error: reopenErr } = await (admin.from('event_volunteers') as any)
      .update({ status: 'pending', created_at: new Date().toISOString() })
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('status', 'rejected')
      .select('id')
      .maybeSingle()

    if (reopenErr) return { error: reopenErr.message }
    if (!reopened) return { error: 'Already applied to volunteer' }
  }

  // Notify organizer
  const { data: ev } = await supabase.from('events').select('organizer_id, title').eq('id', eventId).single()
  if (ev && ev.organizer_id) {
    await supabase.rpc('create_notification', {
      p_user_id: ev.organizer_id,
      p_type: 'announcement',
      p_title: 'New Volunteer',
      p_message: `Someone volunteered for ${ev.title}.`,
      p_link: `/events/${eventId}`
    })
  }

  logActivity({
    userId: user.id,
    action: 'volunteer.apply',
    entityType: 'event',
    entityId: eventId,
    metadata: { eventTitle: ev?.title ?? null },
    description: `Applied to volunteer for "${ev?.title || 'an event'}"`,
  })

  return { success: true }
}

export async function fetchEventVolunteers(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('event_volunteers')
    .select('*, profiles(*)')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })

  if (error) return { error: error.message, volunteers: [] }
  return { volunteers: data || [] }
}

export async function fetchEventTeamsWithMembers(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('event_teams')
    .select('*, event_registrations(*, profiles(*))')
    .eq('event_id', eventId)
    .order('created_at', { ascending: true })

  if (error) return { error: error.message, teams: [] }
  return { teams: data || [] }
}

export async function renameEventTeam(eventId: string, teamId: string, name: string) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const trimmed = name.trim()
  if (!trimmed) return { error: 'Team name is required' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch {
    // Not an organiser — the team's own creator may rename it (RLS allows it).
    const { data: own } = await supabaseUser
      .from('event_teams')
      .select('creator_id')
      .eq('id', teamId)
      .eq('event_id', eventId)
      .maybeSingle()
    if ((own as any)?.creator_id !== user.id) return { error: 'Unauthorized' }
    client = supabaseUser
  }

  const { data: team, error } = await (client.from('event_teams') as any)
    .update({ name: trimmed })
    .eq('id', teamId)
    .eq('event_id', eventId)
    .select('id, name')
    .maybeSingle()

  if (error) return { error: error.message }
  if (!team) return { error: 'Team not found for this event' }

  logActivity({
    userId: user.id,
    action: 'event.team_rename',
    entityType: 'event',
    entityId: eventId,
    metadata: { teamId, name: trimmed },
    description: `Renamed a team to "${trimmed}"`,
  })

  return { success: true }
}

export async function deleteEventTeam(eventId: string, teamId: string) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  // Cascades to the members' registrations (and any winner entry for the team).
  const { data: team, error } = await (client.from('event_teams') as any)
    .delete()
    .eq('id', teamId)
    .eq('event_id', eventId)
    .select('id, name')
    .maybeSingle()

  if (error) return { error: error.message }
  if (!team) return { error: 'Team not found for this event' }

  logActivity({
    userId: user.id,
    action: 'event.team_delete',
    entityType: 'event',
    entityId: eventId,
    metadata: { teamId, name: team.name },
    description: `Removed the team "${team.name}"`,
  })

  return { success: true }
}

/**
 * Team creators manage their own roster: removing a member detaches them from
 * the team but keeps their event registration, so they can create or join
 * another team. Needs the service-role client because public.event_registrations
 * has no UPDATE policy — the caller is verified as the team creator here.
 */
export async function removeTeamMember(eventId: string, teamId: string, targetUserId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }
  if (targetUserId === user.id) return { error: 'You cannot remove yourself. Unregister from the event instead.' }

  const { data: team } = await supabase
    .from('event_teams')
    .select('id, name, creator_id, event_id')
    .eq('id', teamId)
    .maybeSingle()

  if (!team || (team as any).event_id !== eventId) return { error: 'Team not found for this event' }
  if ((team as any).creator_id !== user.id) return { error: 'Only the team creator can remove members' }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return { error: 'Server is not configured to remove members' }
  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  const { data: removed, error } = await (admin.from('event_registrations') as any)
    .update({ team_id: null })
    .eq('event_id', eventId)
    .eq('team_id', teamId)
    .eq('user_id', targetUserId)
    .select('id')
    .maybeSingle()

  if (error) return { error: error.message }
  if (!removed) return { error: 'That member is not in this team' }

  await supabase.rpc('create_notification', {
    p_user_id: targetUserId,
    p_type: 'announcement',
    p_title: 'Removed from team',
    p_message: `You were removed from the team "${(team as any).name}". You are still registered — create or join another team.`,
    p_link: `/events/${eventId}`
  })

  logActivity({
    userId: user.id,
    action: 'event.team_member_remove',
    entityType: 'event',
    entityId: eventId,
    metadata: { teamId, targetUserId },
    description: `Removed a member from the team "${(team as any).name}"`,
  })

  return { success: true }
}

export async function processVolunteer(volunteerId: string, status: 'approved' | 'rejected') {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  // Get event_id from volunteer record
  const { data: volRecord } = await supabaseUser
    .from('event_volunteers')
    .select('event_id')
    .eq('id', volunteerId)
    .single()

  if (!volRecord) return { error: 'Volunteer record not found' }

  let client;
  try {
    client = await getClientForEvent(volRecord.event_id, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }
  
  const { data: vol, error: updateErr } = await (client.from('event_volunteers') as any)
    .update({ status })
    .eq('id', volunteerId)
    .select('*, events(title)')
    .single()

  if (updateErr) return { error: updateErr.message }

  // Notify user
  const notifyClient = await createClient()
  await notifyClient.rpc('create_notification', {
    p_user_id: vol.user_id,
    p_type: 'announcement',
    p_title: 'Volunteer Application Update',
    p_message: `Your volunteer application for ${vol.events?.title} was ${status}.`,
    p_link: `/events/${vol.event_id}`
  })

  logActivity({
    userId: user.id,
    action: status === 'approved' ? 'volunteer.approve' : 'volunteer.reject',
    entityType: 'event',
    entityId: vol.event_id,
    metadata: { volunteerId, targetUserId: vol.user_id, eventTitle: vol.events?.title ?? null },
    description: `${status === 'approved' ? 'Approved' : 'Rejected'} a volunteer application for "${vol.events?.title || 'an event'}"`,
  })

  return { success: true }
}

export async function updateVolunteerAccess(volunteerId: string, canScan: boolean) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: volRecord } = await supabaseUser
    .from('event_volunteers')
    .select('event_id')
    .eq('id', volunteerId)
    .single()

  if (!volRecord) return { error: 'Volunteer record not found' }

  let client;
  try {
    client = await getClientForEvent(volRecord.event_id, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }
  
  const { error } = await client
    .from('event_volunteers')
    .update({ can_scan: canScan } as any)
    .eq('id', volunteerId)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'volunteer.access_change',
    entityType: 'event',
    entityId: volRecord.event_id,
    metadata: { volunteerId },
    after: { can_scan: canScan },
    description: canScan
      ? 'Granted a volunteer QR-scanning access'
      : 'Revoked a volunteer\'s QR-scanning access',
  })

  return { success: true }
}


export async function checkInAttendee(eventId: string, targetUserId: string) {
  const supabase = await createClient()
  
  const { data: event } = await supabase.from('events').select('checkin_only').eq('id', eventId).single()
  const isCheckinOnly = !!event?.checkin_only

  const { error } = await (supabase.from('event_attendees') as any)
    .insert({ event_id: eventId, user_id: targetUserId })

  if (error) {
    if (error.code !== '23505') return { error: error.message }
  }

  // Notify user
  await supabase.rpc('create_notification', {
    p_user_id: targetUserId,
    p_type: 'announcement',
    p_title: 'Checked In! ✅',
    p_message: `You have successfully checked in. Thanks for attending!`,
    p_link: `/events/${eventId}`
  })

  // No XP/CC here — settle_event_rewards() pays attendees once the event ends
  // (migration 176).

  const actor = await getSessionUser()
  if (actor) {
    logActivity({
      userId: actor.id,
      action: 'event.attendance',
      entityType: 'event',
      entityId: eventId,
      metadata: { targetUserId, checkinOnly: isCheckinOnly },
      description: 'Checked in an attendee',
    })
  }

  return { success: true }
}

export async function fetchEventAttendees(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('event_attendees')
    .select('*, profiles(*)')
    .eq('event_id', eventId)
    .order('check_in_time', { ascending: false })

  if (error) return { error: error.message, checkedIn: [] }
  return { checkedIn: data || [] }
}

// --- Bookmarks & Reminders ---

export async function toggleEventBookmark(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: existing } = await (supabase as any).from('event_bookmarks')
    .select('id')
    .eq('user_id', user.id)
    .eq('event_id', eventId)
    .single()

  if (existing) {
    await (supabase as any).from('event_bookmarks').delete().eq('id', existing.id)
    logActivity({
      userId: user.id,
      action: 'event.unbookmark',
      entityType: 'event',
      entityId: eventId,
      description: 'Removed an event bookmark',
    })
    return { bookmarked: false }
  } else {
    await (supabase as any).from('event_bookmarks').insert({ user_id: user.id, event_id: eventId })
    logActivity({
      userId: user.id,
      action: 'event.bookmark',
      entityType: 'event',
      entityId: eventId,
      description: 'Bookmarked an event',
    })
    return { bookmarked: true }
  }
}

export async function toggleEventReminder(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: existing } = await (supabase as any).from('event_reminders')
    .select('id')
    .eq('user_id', user.id)
    .eq('event_id', eventId)
    .single()

  if (existing) {
    await (supabase as any).from('event_reminders').delete().eq('id', existing.id)
    logActivity({
      userId: user.id,
      action: 'event.reminder_off',
      entityType: 'event',
      entityId: eventId,
      description: 'Turned off an event reminder',
    })
    return { reminded: false }
  } else {
    await (supabase as any).from('event_reminders').insert({ user_id: user.id, event_id: eventId })
    
    // Stub: Schedule a reminder notification in the future
    // In a real app, this would use a cron job or background worker
    // For now, we just insert a notification that they opted in
    await supabase.rpc('create_notification', {
      p_user_id: user.id,
      p_type: 'announcement',
      p_title: 'Reminder Set! ⏰',
      p_message: `We'll remind you 24 hours before this event starts.`,
      p_link: `/events/${eventId}`
    })

    logActivity({
      userId: user.id,
      action: 'event.reminder_on',
      entityType: 'event',
      entityId: eventId,
      description: 'Set a reminder for an event',
    })

    return { reminded: true }
  }
}

// --- Phase 12: Event Winners ---

export async function fetchEventWinners(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('event_winners')
    .select('*, profiles(full_name, roll_no, avatar_url), event_teams(name, code, creator_id)')
    .eq('event_id', eventId)
    .order('placement', { ascending: true })

  if (error) return { error: error.message, winners: [] }
  return { winners: data || [] }
}

export async function markEventWinner(eventId: string, placement: number, payload: { userId?: string, teamId?: string }) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  // Ensure placement uniqueness via upsert on constraint
  const { error } = await (client.from('event_winners') as any).upsert({
    event_id: eventId,
    placement,
    user_id: payload.userId || null,
    team_id: payload.teamId || null,
  }, { onConflict: 'event_id, placement' })

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.winner_mark',
    entityType: 'event',
    entityId: eventId,
    metadata: { placement, targetUserId: payload.userId ?? null, teamId: payload.teamId ?? null },
    description: `Marked the #${placement} winner for an event`,
  })

  return { success: true }
}

export async function removeEventWinner(eventId: string, placement: number) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const { error } = await client.from('event_winners').delete().eq('event_id', eventId).eq('placement', placement)
  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.winner_remove',
    entityType: 'event',
    entityId: eventId,
    metadata: { placement },
    description: `Removed the #${placement} winner from an event`,
  })

  return { success: true }
}

export async function publishEventFeedback(eventId: string, published: boolean, questions?: { id: string, question: string, type: 'text' | 'rating' }[]) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const updatePayload: any = { feedback_published: published }
  if (published && questions) {
    updatePayload.feedback_questions = questions
  }

  const { error } = await client
    .from('events')
    .update(updatePayload)
    .eq('id', eventId)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.feedback_publish',
    entityType: 'event',
    entityId: eventId,
    metadata: { questionCount: questions?.length ?? 0 },
    after: { feedback_published: published },
    description: published ? 'Published an event feedback form' : 'Unpublished an event feedback form',
  })

  return { success: true }
}

export async function submitEventFeedback(eventId: string, payload: {
  overall_rating: number,
  content_rating: number,
  organization_rating: number,
  venue_rating: number,
  comments: string,
  suggestions: string,
  would_recommend: boolean,
  custom_answers?: Record<string, string | number>
}) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase
    .from('event_feedback')
    .upsert({
      event_id: eventId,
      user_id: user.id,
      overall_rating: payload.overall_rating,
      content_rating: payload.content_rating,
      organization_rating: payload.organization_rating,
      venue_rating: payload.venue_rating,
      comments: payload.comments,
      suggestions: payload.suggestions,
      would_recommend: payload.would_recommend,
      custom_answers: payload.custom_answers || {}
    }, { onConflict: 'event_id, user_id' })

  if (error) return { error: error.message }
  
  // Award CC for submitting feedback
  const { awardCC } = await import('./gamification')
  await awardCC(user.id, 10, 'Event Feedback Submission')

  logActivity({
    userId: user.id,
    action: 'event.feedback_submit',
    entityType: 'event',
    entityId: eventId,
    metadata: {
      overall_rating: payload.overall_rating,
      content_rating: payload.content_rating,
      organization_rating: payload.organization_rating,
      venue_rating: payload.venue_rating,
      would_recommend: payload.would_recommend,
      comments: payload.comments,
      suggestions: payload.suggestions,
      custom_answers: payload.custom_answers || {},
    },
    description: `Submitted event feedback (${payload.overall_rating}/5 overall)`,
  })

  return { success: true }
}

// --- Daily Attendance ---

export async function fetchDailyAttendanceLogs(eventId: string, date: string) {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('event_daily_attendance')
    .select('*, profiles(full_name, roll_no, email, avatar_url, department)')
    .eq('event_id', eventId)
    .eq('date', date)

  if (error) return { error: error.message, logs: [] }
  return { logs: data || [] }
}

export async function fetchAllDailyAttendanceLogs(eventId: string) {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('event_daily_attendance')
    .select('*')
    .eq('event_id', eventId)

  if (error) return { error: error.message, logs: [] }
  return { logs: data || [] }
}

export async function markDailyCheckIn(eventId: string, targetUserId: string, date: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const now = new Date().toISOString()
  
  const { data: event } = await supabase.from('events').select('checkin_only').eq('id', eventId).single()
  const isCheckinOnly = !!event?.checkin_only

  const logData: any = {
    event_id: eventId,
    user_id: targetUserId,
    date: date,
    check_in_time: now
  }
  if (isCheckinOnly) {
    logData.check_out_time = now
  }

  const { error } = await supabase
    .from('event_daily_attendance')
    .upsert(logData, { onConflict: 'event_id, user_id, date' })

  if (error) return { error: error.message }
  
  // Create a base check-in record in event_attendees as well for overall metrics
  const attendeeData: any = { 
    event_id: eventId, 
    user_id: targetUserId,
    check_in_time: now
  }
  if (isCheckinOnly) {
    attendeeData.check_out_time = now
  }

  await (supabase.from('event_attendees') as any).upsert(attendeeData, { onConflict: 'event_id, user_id' })

  // No XP/CC here — settle_event_rewards() pays out once the event ends (migration 176).

  logActivity({
    userId: user.id,
    action: 'event.attendance',
    entityType: 'event',
    entityId: eventId,
    metadata: { targetUserId, date, checkinOnly: isCheckinOnly, check_in_time: now },
    description: `Marked a daily check-in for ${date}`,
  })

  return { success: true, check_in_time: now }
}

export async function markDailyCheckOut(eventId: string, targetUserId: string, date: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const now = new Date().toISOString()
  
  // We only update check_out_time if the record already exists (meaning they checked in)
  // Or upsert if we want to allow check-out without check-in
  const { error } = await supabase
    .from('event_daily_attendance')
    .upsert({
      event_id: eventId,
      user_id: targetUserId,
      date: date,
      check_out_time: now
    }, { onConflict: 'event_id, user_id, date' })

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.attendance',
    entityType: 'event',
    entityId: eventId,
    metadata: { targetUserId, date, check_out_time: now },
    description: `Marked a daily check-out for ${date}`,
  })

  return { success: true, check_out_time: now }
}

export async function processVolunteerScan(eventId: string, targetUserId: string, mode: 'in' | 'out' = 'in') {
  const supabase = await createClient()
  const now = new Date().toISOString()

  const { data: volunteer } = await supabase
    .from('event_volunteers')
    .select('*')
    .eq('event_id', eventId)
    .eq('user_id', targetUserId)
    .eq('status', 'approved')
    .maybeSingle()

  if (!volunteer) {
    return { error: 'User is not an approved volunteer for this event.' }
  }

  const { data: event } = await supabase.from('events').select('checkin_only').eq('id', eventId).single()
  const isCheckinOnly = !!event?.checkin_only
  const vol = volunteer as any

  if (mode === 'in') {
    if (vol.check_in_time) {
      return { error: 'Volunteer is already checked in!' }
    }

    const { error } = await (supabase.from('event_volunteers') as any)
      .update({ check_in_time: now })
      .eq('id', vol.id)

    if (error) return { error: error.message }

    // No XP/CC here — settle_event_rewards() pays volunteers once the event ends.

    const scanner = await getSessionUser()
    if (scanner) {
      logActivity({
        userId: scanner.id,
        action: 'volunteer.checkin',
        entityType: 'event',
        entityId: eventId,
        metadata: { targetUserId, volunteerId: vol.id, check_in_time: now },
        description: 'Scanned a volunteer in',
      })
    }

    return { status: 'checked_in', time: now }
  } else {
    // mode === 'out'
    if (!vol.check_in_time) {
      return { error: 'Volunteer must check in before checking out!' }
    }
    if (vol.check_out_time) {
      return { error: 'Volunteer is already checked out!' }
    }

    const { error } = await (supabase.from('event_volunteers') as any)
      .update({ check_out_time: now })
      .eq('id', vol.id)

    if (error) return { error: error.message }

    // No XP/CC here — settle_event_rewards() pays volunteers once the event ends.

    const scanner = await getSessionUser()
    if (scanner) {
      logActivity({
        userId: scanner.id,
        action: 'volunteer.checkout',
        entityType: 'event',
        entityId: eventId,
        metadata: { targetUserId, volunteerId: vol.id, check_out_time: now },
        description: 'Scanned a volunteer out',
      })
    }

    return { status: 'checked_out', time: now }
  }
}

export async function markVolunteerCheckIn(volunteerId: string) {
  const supabase = await createClient()
  const now = new Date().toISOString()

  const { data: vol } = await supabase
    .from('event_volunteers')
    .select('*, events(checkin_only)')
    .eq('id', volunteerId)
    .single()

  if (!vol) return { error: 'Volunteer record not found' }

  const { error } = await (supabase.from('event_volunteers') as any)
    .update({ check_in_time: now })
    .eq('id', volunteerId)

  if (error) return { error: error.message }

  // No XP/CC here — settle_event_rewards() pays out once the event ends (migration 176).

  const actor = await getSessionUser()
  if (actor) {
    logActivity({
      userId: actor.id,
      action: 'volunteer.checkin',
      entityType: 'event',
      entityId: vol.event_id,
      metadata: { volunteerId, targetUserId: vol.user_id, check_in_time: now },
      description: 'Checked a volunteer in',
    })
  }

  return { success: true, time: now }
}

export async function markVolunteerCheckOut(volunteerId: string) {
  const supabase = await createClient()
  const now = new Date().toISOString()

  const { data: vol } = await supabase
    .from('event_volunteers')
    .select('*, events(checkin_only)')
    .eq('id', volunteerId)
    .single()

  if (!vol) return { error: 'Volunteer record not found' }

  const { error } = await (supabase.from('event_volunteers') as any)
    .update({ check_out_time: now })
    .eq('id', volunteerId)

  if (error) return { error: error.message }

  // No XP/CC here — settle_event_rewards() pays out once the event ends (migration 176).

  const actor = await getSessionUser()
  if (actor) {
    logActivity({
      userId: actor.id,
      action: 'volunteer.checkout',
      entityType: 'event',
      entityId: vol.event_id,
      metadata: { volunteerId, targetUserId: vol.user_id, check_out_time: now },
      description: 'Checked a volunteer out',
    })
  }

  return { success: true, time: now }
}

export async function processSmartScan(eventId: string, targetUserId: string, date: string, mode: 'in' | 'out' = 'in') {
  const supabase = await createClient()

  // First check if target is an approved volunteer scanning
  const { data: volunteer } = await supabase
    .from('event_volunteers')
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', targetUserId)
    .eq('status', 'approved')
    .maybeSingle()

  if (volunteer) {
    return processVolunteerScan(eventId, targetUserId, mode)
  }

  const { data: event } = await supabase.from('events').select('checkin_only').eq('id', eventId).single()
  const isCheckinOnly = !!event?.checkin_only

  if (isCheckinOnly && mode === 'out') {
    return { error: 'Check-out is not required for Check-In Only events.' }
  }

  const effectiveMode = isCheckinOnly ? 'in' : mode

  if (effectiveMode === 'in') {
    // Base check-in handles one-time event attendee registration, gamification, and notifications
    await checkInAttendee(eventId, targetUserId)
  }

  // Daily Attendance Logic (always runs so check-in/out works for all events)
  const now = new Date().toISOString()
  
  const { data: existingLog } = await supabase
    .from('event_daily_attendance')
    .select('*')
    .eq('event_id', eventId)
    .eq('user_id', targetUserId)
    .eq('date', date)
    .maybeSingle()

  if (effectiveMode === 'in') {
    if (!existingLog) {
      const logData: any = {
        event_id: eventId,
        user_id: targetUserId,
        date: date,
        check_in_time: now
      }
      if (isCheckinOnly) {
        logData.check_out_time = now
      }

      const { error } = await supabase.from('event_daily_attendance').insert(logData)
      if (error) return { error: error.message }

      // Also upsert into event_attendees
      const attendeeData: any = { 
        event_id: eventId, 
        user_id: targetUserId,
        check_in_time: now
      }
      if (isCheckinOnly) {
        attendeeData.check_out_time = now
      }

      await (supabase.from('event_attendees') as any).upsert(attendeeData, { onConflict: 'event_id, user_id' })

      return { status: 'checked_in', time: now }
    } else {
      return { error: 'Already checked in for today!' }
    }
  } else {
    // mode === 'out'
    if (!existingLog) {
      return { error: 'Cannot check out before checking in!' }
    } else if (!existingLog.check_out_time) {
      const { error } = await supabase.from('event_daily_attendance').update({
        check_out_time: now
      }).eq('id', existingLog.id)
      if (error) return { error: error.message }

      // Update check_out_time on event_attendees
      await (supabase.from('event_attendees') as any).update({ 
        check_out_time: now
      }).eq('event_id', eventId).eq('user_id', targetUserId)

      // No XP/CC here — settle_event_rewards() pays out once the event ends (migration 176).

      // The 'in' path is already logged by checkInAttendee above; only the
      // check-out branch needs its own entry.
      const scanner = await getSessionUser()
      if (scanner) {
        logActivity({
          userId: scanner.id,
          action: 'event.attendance',
          entityType: 'event',
          entityId: eventId,
          metadata: { targetUserId, date, check_out_time: now, via: 'smart_scan' },
          description: `Scanned an attendee out for ${date}`,
        })
      }

      return { status: 'checked_out', time: now }
    } else {
      return { error: 'Already checked out for today!' }
    }
  }
}

// --- Event Schedule / Curriculum ---

export async function fetchEventSchedule(eventId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('event_schedule')
    .select('*')
    .eq('event_id', eventId)
    .order('date', { ascending: true })

  if (error) return { error: error.message, schedule: [] }
  return { schedule: data || [] }
}

export async function upsertScheduleDay(eventId: string, payload: {
  date: string
  day_title: string
  description?: string
  speaker?: string
  start_time?: string
  end_time?: string
  faculty_coordinators?: string[]
  student_coordinators?: string[]
}) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const { error } = await client
    .from('event_schedule')
    .upsert({
      event_id: eventId,
      date: payload.date,
      day_title: payload.day_title,
      description: payload.description || null,
      speaker: payload.speaker || null,
      start_time: payload.start_time || null,
      end_time: payload.end_time || null,
      faculty_coordinators: payload.faculty_coordinators || [],
      student_coordinators: payload.student_coordinators || [],
    }, { onConflict: 'event_id, date' })

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.schedule_upsert',
    entityType: 'event',
    entityId: eventId,
    metadata: { ...payload },
    description: `Saved the schedule for ${payload.date} ("${payload.day_title}")`,
  })

  return { success: true }
}

export async function deleteScheduleDay(eventId: string, date: string) {
  const supabaseUser = await createClient()
  const { data: { user } } = await supabaseUser.auth.getUser()
  if (!user) return { error: 'Not authenticated' }

  let client;
  try {
    client = await getClientForEvent(eventId, user.id)
  } catch (e: any) {
    return { error: e.message || 'Unauthorized' }
  }

  const { error } = await client
    .from('event_schedule')
    .delete()
    .eq('event_id', eventId)
    .eq('date', date)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.schedule_delete',
    entityType: 'event',
    entityId: eventId,
    metadata: { date },
    description: `Deleted the schedule for ${date}`,
  })

  return { success: true }
}

export async function grantFacultyAccess(eventId: string, identifier: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Must be admin or organizer
  const [profileRes, eventRes] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('events').select('organizer_id').eq('id', eventId).single()
  ])
  
  if (!isAdmin(profileRes.data?.role) && eventRes.data?.organizer_id !== user.id) {
    return { error: 'Unauthorized' }
  }

  // Find the faculty by email or roll no
  const searchIdentifier = identifier.toLowerCase().trim()
  const { data: faculty } = await supabase
    .from('profiles')
    .select('id, role')
    .or(`email.eq."${sanitizeFilterValue(searchIdentifier)}",roll_no.eq."${sanitizeFilterValue(identifier)}"`)
    .maybeSingle()

  if (!faculty) return { error: 'User not found with that Email or Roll No' }
  if (faculty.role !== 'faculty' && faculty.role !== 'admin') return { error: 'User is not a faculty member' }

  // Add to volunteers with can_scan, bypassing RLS as this is an administrative action
  let clientToUse = supabase
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    clientToUse = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
  } else {
    console.warn("SUPABASE_SERVICE_ROLE_KEY is not defined. Using user client for faculty access grant.")
  }

  const { error } = await clientToUse
    .from('event_volunteers')
    .upsert({
      event_id: eventId,
      user_id: faculty.id,
      role: 'coordinator',
      status: 'approved',
      can_scan: true
    }, { onConflict: 'event_id, user_id' })

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.access_grant',
    entityType: 'event',
    entityId: eventId,
    metadata: { targetUserId: faculty.id, identifier, grantedRole: 'coordinator', accessType: 'faculty' },
    description: `Granted faculty coordinator access to ${identifier}`,
  })

  return { success: true }
}

export async function grantCoordinatorAccess(eventId: string, identifier: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Must be admin or organizer or existing coordinator
  const [profileRes, eventRes] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('events').select('organizer_id').eq('id', eventId).single()
  ])
  
  let isCo = false
  if (user) {
    const { data: vol } = await supabase
      .from('event_volunteers')
      .select('role, status')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('status', 'approved')
      .maybeSingle()
    if (vol?.role === 'coordinator') isCo = true
  }

  if (!isAdmin(profileRes.data?.role) && eventRes.data?.organizer_id !== user.id && !isCo) {
    return { error: 'Unauthorized' }
  }

  // Find user by email or roll no
  const searchIdentifier = identifier.toLowerCase().trim()
  const { data: targetUser } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .or(`email.eq."${sanitizeFilterValue(searchIdentifier)}",roll_no.eq."${sanitizeFilterValue(identifier)}"`)
    .maybeSingle()

  if (!targetUser) return { error: 'User not found with that Email or Roll No' }

  // Add/Upsert to event_volunteers with role: 'coordinator' and status: 'approved'
  let clientToUse = supabase
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    clientToUse = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
  } else {
    console.warn("SUPABASE_SERVICE_ROLE_KEY is not defined. Using user client for coordinator access grant.")
  }

  const { error } = await clientToUse
    .from('event_volunteers')
    .upsert({
      event_id: eventId,
      user_id: targetUser.id,
      role: 'coordinator',
      status: 'approved',
      can_scan: true
    }, { onConflict: 'event_id, user_id' })

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'event.access_grant',
    entityType: 'event',
    entityId: eventId,
    metadata: {
      targetUserId: targetUser.id,
      targetName: targetUser.full_name,
      identifier,
      grantedRole: 'coordinator',
      accessType: 'coordinator',
    },
    description: `Granted coordinator access to ${targetUser.full_name || identifier}`,
  })

  return { success: true }
}

export async function settleEventRewardsManually(eventId?: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const role = await getSessionRole()
  if (!isAdmin(role) && role !== 'faculty') {
    return { error: 'Only administrators and faculty can settle event rewards' }
  }

  const { data, error } = await (supabase.rpc as any)('admin_settle_event_rewards')
  if (error) {
    console.error('Failed to manually settle event rewards:', error)
    return { error: error.message }
  }

  logActivity({
    userId: user.id,
    action: 'event.rewards_settle',
    entityType: 'event',
    entityId: eventId,
    metadata: { settledEventsCount: data },
    description: `Settled rewards for ${data} event(s)`,
  })

  revalidatePath('/events')
  if (eventId) {
    revalidatePath(`/events/${eventId}`)
    revalidatePath(`/events/${eventId}/manage`)
  }

  return { success: true, settledCount: (data as number) ?? 0 }
}


