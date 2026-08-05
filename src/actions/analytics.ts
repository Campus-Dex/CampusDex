'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isAdmin } from '@/lib/roles'

export async function getPlatformAnalytics() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const role = await getSessionRole()
  if (!isAdmin(role)) return { error: 'Unauthorized' }

  // Total users, posts, events over time via optimized PostgreSQL count queries
  const [users, posts, events] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('posts').select('id', { count: 'exact', head: true }),
    supabase.from('events').select('registered_count'),
  ])

  const totalEventRegistrations = (events.data || []).reduce((acc: number, cur: any) => acc + (cur.registered_count || 0), 0)

  return {
    metrics: {
      totalUsers: users.count || 0,
      totalPosts: posts.count || 0,
      totalEvents: (events.data || []).length,
      totalEventRegistrations
    }
  }
}

export async function getClubAnalytics(clubId: string) {
  const supabase = await createClient()
  
  const { data: club } = await supabase.from('clubs').select('member_count').eq('id', clubId).single()
  const { data: events } = await supabase.from('events').select('registered_count').eq('club_id', clubId)

  const totalEventRegistrations = events?.reduce((acc: number, cur: any) => acc + (cur.registered_count || 0), 0) || 0

  return {
    metrics: {
      memberCount: club?.member_count || 0,
      totalEvents: events?.length || 0,
      totalEventRegistrations,
      avgRegistrationsPerEvent: events?.length ? Math.round(totalEventRegistrations / events.length) : 0
    }
  }
}
