'use server'

import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/database'
import { unstable_cache } from 'next/cache'

export type Timeframe = 'weekly' | 'monthly' | 'semester' | 'all-time'
export type Scope = 'global' | 'department' | 'club'

// Cookie-less standalone Supabase client for static/cached queries
function getStaticClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

export async function getLeaderboard(timeframe: Timeframe, scope: Scope, scopeId?: string) {
  return unstable_cache(
    async () => {
      const supabase = getStaticClient()

      // Base query for profiles: Exclude admin and faculty
      let query = supabase
        .from('profiles')
        .select('id, roll_no, full_name, avatar_url, department, xp_points, level, reputation, role')
        .not('role', 'in', '("admin","superadmin","faculty")')

      if (scope === 'department' && scopeId) {
        query = query.eq('department', scopeId)
      }

      const { data: profiles, error } = await query

      if (error || !profiles) {
        return { error: error?.message || 'Failed to fetch leaderboard', leaderboard: [] }
      }

      if (timeframe === 'all-time') {
        return { leaderboard: profiles.sort((a, b) => (b.xp_points || 0) - (a.xp_points || 0)).slice(0, 100) }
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
      const { data: txs } = await supabase
        .from('xp_transactions')
        .select('user_id, amount')
        .gte('created_at', startDate.toISOString())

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

      return { leaderboard }
    },
    ['leaderboard-data', timeframe, scope, scopeId || 'global'],
    { revalidate: 60, tags: ['leaderboard'] }
  )()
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
