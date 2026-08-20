'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'

// ─── Volunteer Queries ──────────────────────────────────────────────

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
