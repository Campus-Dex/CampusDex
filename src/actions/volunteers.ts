'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity } from './activity-logs'

// ─── Volunteer Applications ────────────────────────────────────────

export async function applyAsVolunteer(eventId: string, teamId?: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('event_volunteer_assignments')
    .insert({
      event_id: eventId,
      volunteer_id: user.id,
      team_id: teamId || null,
      status: 'pending',
    })
    .select()
    .single()

  if (error) throw error

  logActivity({
    userId: user.id,
    action: 'volunteer.apply',
    entityType: 'event',
    entityId: eventId,
    metadata: { assignmentId: (data as any)?.id, teamId: teamId || null },
    description: 'Applied as a volunteer',
  })

  return data
}

export async function withdrawVolunteerApplication(eventId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { error } = await supabase
    .from('event_volunteer_assignments')
    .delete()
    .eq('event_id', eventId)
    .eq('volunteer_id', user.id)
    .eq('status', 'pending')

  if (error) throw error

  logActivity({
    userId: user.id,
    action: 'volunteer.withdraw',
    entityType: 'event',
    entityId: eventId,
    description: 'Withdrew a volunteer application',
  })
}

// ─── Volunteer Team Management (Organizer) ──────────────────────────

export async function createVolunteerTeam(eventId: string, data: {
  name: string
  team_type: string
  max_members?: number
  description?: string
}) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: team, error } = await supabase
    .from('volunteer_teams')
    .insert({ event_id: eventId, ...data })
    .select()
    .single()

  if (error) throw error

  if (user) {
    logActivity({
      userId: user.id,
      action: 'volunteer.team_create',
      entityType: 'event',
      entityId: eventId,
      metadata: { teamId: (team as any)?.id, ...data },
      description: `Created volunteer team "${data.name}"`,
    })
  }

  return team
}

export async function getVolunteerTeams(eventId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('volunteer_teams')
    .select('*')
    .eq('event_id', eventId)
    .order('created_at', { ascending: true })

  if (error) throw error
  return data || []
}

export async function updateVolunteerStatus(assignmentId: string, status: string, teamId?: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: before } = await supabase
    .from('event_volunteer_assignments')
    .select('event_id, volunteer_id, status, team_id')
    .eq('id', assignmentId)
    .maybeSingle()

  const updateData: any = { status, updated_at: new Date().toISOString() }
  if (teamId) updateData.team_id = teamId

  const { error } = await supabase
    .from('event_volunteer_assignments')
    .update(updateData)
    .eq('id', assignmentId)

  if (error) throw error

  if (user) {
    logActivity({
      userId: user.id,
      action: 'volunteer.status_change',
      entityType: 'event',
      entityId: (before as any)?.event_id ?? undefined,
      metadata: { assignmentId, targetUserId: (before as any)?.volunteer_id ?? null },
      before: { status: (before as any)?.status ?? null, team_id: (before as any)?.team_id ?? null },
      after: { status, ...(teamId ? { team_id: teamId } : {}) },
      description: `Changed a volunteer assignment status to ${status}`,
    })
  }
}

export async function logVolunteerHours(assignmentId: string, data: {
  check_in_time?: string
  check_out_time?: string
  hours_logged?: number
}) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: before } = await supabase
    .from('event_volunteer_assignments')
    .select('event_id, volunteer_id, hours_logged')
    .eq('id', assignmentId)
    .maybeSingle()

  const { error } = await supabase
    .from('event_volunteer_assignments')
    .update({ ...data, updated_at: new Date().toISOString() })
    .eq('id', assignmentId)

  if (error) throw error

  if (user) {
    logActivity({
      userId: user.id,
      action: 'volunteer.hours_log',
      entityType: 'event',
      entityId: (before as any)?.event_id ?? undefined,
      metadata: { assignmentId, targetUserId: (before as any)?.volunteer_id ?? null, ...data },
      before: { hours_logged: (before as any)?.hours_logged ?? null },
      after: { hours_logged: data.hours_logged ?? null },
      description: `Logged volunteer hours${data.hours_logged != null ? ` (${data.hours_logged}h)` : ''}`,
    })
  }
}

export async function rateVolunteer(assignmentId: string, rating: number, notes?: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: before } = await supabase
    .from('event_volunteer_assignments')
    .select('event_id, volunteer_id, performance_rating, status')
    .eq('id', assignmentId)
    .maybeSingle()

  const { error } = await supabase
    .from('event_volunteer_assignments')
    .update({
      performance_rating: rating,
      performance_notes: notes,
      status: 'completed',
      updated_at: new Date().toISOString(),
    })
    .eq('id', assignmentId)

  if (error) throw error

  if (user) {
    logActivity({
      userId: user.id,
      action: 'volunteer.rate',
      entityType: 'event',
      entityId: (before as any)?.event_id ?? undefined,
      metadata: { assignmentId, targetUserId: (before as any)?.volunteer_id ?? null, notes: notes ?? null },
      before: {
        performance_rating: (before as any)?.performance_rating ?? null,
        status: (before as any)?.status ?? null,
      },
      after: { performance_rating: rating, status: 'completed' },
      description: `Rated a volunteer ${rating}/5`,
    })
  }
}

// ─── Volunteer Queries ──────────────────────────────────────────────

export async function getEventVolunteers(eventId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('event_volunteer_assignments')
    .select('*, profiles(id, full_name, avatar_url, department, roll_no), volunteer_teams(name, team_type)')
    .eq('event_id', eventId)
    .order('applied_at', { ascending: true })

  if (error) throw error
  return data || []
}

export async function getMyVolunteerHistory() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('event_volunteer_assignments')
    .select('*, events(id, title, start_date, end_date, banner_url), volunteer_teams(name, team_type)')
    .eq('volunteer_id', user.id)
    .order('applied_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function getMyVolunteerStats() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('volunteer_stats')
    .select('*')
    .eq('user_id', user.id)
    .single()

  if (error && error.code !== 'PGRST116') throw error
  return data || { total_hours: 0, total_events: 0, avg_rating: 0, leadership_score: 0, certificates_earned: 0 }
}

export async function getVolunteerLeaderboard(limit: number = 25) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('volunteer_stats')
    .select('*, profiles(id, full_name, avatar_url, department)')
    .order('total_hours', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data || []
}
