'use server'

import { createClient } from '@supabase/supabase-js'
import { Database } from '@/types/database'
import { unstable_cache } from 'next/cache'

export interface LeaderboardFilters {
  department?: string
  college?: string
  year?: number
  course?: string
}

export type Timeframe = 'weekly' | 'monthly' | 'semester' | 'all-time'
export type Scope = 'global' | 'department' | 'club'

// Cookie-less standalone Supabase client for static/cached queries
function getStaticClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

export async function getLeaderboard(
  timeframe: Timeframe, 
  scope: Scope, 
  scopeId?: string,
  filters?: LeaderboardFilters
) {
  console.log(`[getLeaderboard] Action called with timeframe=${timeframe}, scope=${scope}, scopeId=${scopeId}, filters=`, filters)
  
  const result = await unstable_cache(
    async () => {
      console.log(`[getLeaderboard] CACHE MISS: Fetching from DB for timeframe=${timeframe}, filters=`, filters)
      const supabase = getStaticClient()

      // Base query for profiles: Exclude admin and faculty
      let query = supabase
        .from('profiles')
        .select('id, roll_no, full_name, avatar_url, department, xp_points, level, reputation, role, college, year, course, is_verified, verification_type')
        .not('role', 'in', '(admin,superadmin,super_admin,organization_admin,institution_admin,faculty)')
        // Never ranked: an unconfirmed signup has not proved it owns the address.
        .eq('email_confirmed', true)

      if (scope === 'department' && scopeId) {
        query = query.eq('department', scopeId)
      }

      // Apply filters if present
      if (filters?.department) {
        query = query.eq('department', filters.department)
      }
      if (filters?.college) {
        query = query.eq('college', filters.college)
      }
      if (filters?.year) {
        query = query.eq('year', filters.year)
      }
      if (filters?.course) {
        query = query.eq('course', filters.course)
      }

      const { data: profiles, error } = await query

      console.log(`[getLeaderboard] DB returned ${profiles?.length || 0} profiles. Error:`, error)

      if (error || !profiles) {
        return { error: error?.message || 'Failed to fetch leaderboard', leaderboard: [] }
      }

      if (timeframe === 'all-time') {
        const sorted = profiles.sort((a, b) => (b.xp_points || 0) - (a.xp_points || 0)).slice(0, 100)
        console.log(`[getLeaderboard] returning all-time sorted profiles, count=${sorted.length}`)
        return { leaderboard: sorted }
      }

      // Calculate dates
      const now = new Date()
      let startDate = new Date()
      if (timeframe === 'weekly') {
        startDate.setDate(now.getDate() - 7)
      } else if (timeframe === 'monthly') {
        startDate.setMonth(now.getMonth() - 1)
      } else if (timeframe === 'semester') {
        startDate.setMonth(now.getMonth() - 6) // Approx semester
      }

      // Fetch all transactions since start date
      const { data: txs, error: txError } = await supabase
        .from('xp_transactions')
        .select('user_id, amount')
        .gte('created_at', startDate.toISOString())

      console.log(`[getLeaderboard] fetched transactions since ${startDate.toISOString()}, count=${txs?.length || 0}. Error:`, txError)

      if (!txs) return { leaderboard: [] }

      // Aggregate XP per user
      const userXP: Record<string, number> = {}
      for (const tx of txs) {
        userXP[tx.user_id] = (userXP[tx.user_id] || 0) + tx.amount
      }

      // Map to profiles and sort
      const leaderboard = profiles.map(p => ({
        ...p,
        xp_points: userXP[p.id] || 0 // override total XP with timeframe XP
      }))
      .filter(p => p.xp_points > 0)
      .sort((a, b) => b.xp_points - a.xp_points)
      .slice(0, 100)

      console.log(`[getLeaderboard] returning timeframe leaderboard profiles, count=${leaderboard.length}`)
      return { leaderboard }
    },
    ['leaderboard-v6', timeframe, scope, scopeId || 'global', JSON.stringify(filters || {})],
    { revalidate: 60, tags: ['leaderboard'] }
  )()

  console.log(`[getLeaderboard] Action returning count=${result.leaderboard?.length || 0}, error=${result.error || 'none'}`)
  return result
}




const fetchClubLeaderboardCached = unstable_cache(
  async () => {
    const supabase = getStaticClient()

    // Clubs rank by total score: activity + engagement + growth
    const { data: clubs, error } = await supabase
      .from('clubs')
      .select('*')

    if (error || !clubs) return { error: error?.message, leaderboard: [] }

    const sortedClubs = (clubs as any[]).map(c => ({
      ...c,
      total_score: (c.activity_score || 0) + (c.engagement_score || 0) + (c.growth_score || 0)
    })).sort((a, b) => b.total_score - a.total_score)

    return { leaderboard: sortedClubs }
  },
  ['club-leaderboard-data'],
  { revalidate: 60, tags: ['leaderboard', 'clubs'] }
)

export async function getClubLeaderboard() {
  return fetchClubLeaderboardCached()
}
