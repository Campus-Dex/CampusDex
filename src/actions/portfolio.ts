'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity } from './activity-logs'

// ─── Portfolio Data Aggregation ─────────────────────────────────────

export async function getPortfolio(userId?: string) {
  const supabase = await createClient()

  let targetUserId = userId
  if (!targetUserId) {
    const user = await getSessionUser()
    if (!user) throw new Error('Not authenticated')
    targetUserId = user.id
  }

  // Fetch portfolio data in parallel
  const [
    { data: profile },
    { data: clubs },
    { data: events },
    { data: volunteerHistory },
    { data: badges },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', targetUserId).single(),
    supabase.from('club_members')
      .select('role, joined_at, clubs(id, name, logo_url, category)')
      .eq('user_id', targetUserId),
    supabase.from('event_registrations')
      .select('registered_at, events(id, title, start_date, banner_url)')
      .eq('user_id', targetUserId)
      .order('registered_at', { ascending: false })
      .limit(20),
    supabase.from('event_volunteer_assignments')
      .select('status, hours_logged, performance_rating, events(title, start_date)')
      .eq('volunteer_id', targetUserId)
      .eq('status', 'completed'),
    supabase.from('user_badges')
      .select('earned_at, badges(name, description, icon_url)')
      .eq('user_id', targetUserId)
      .order('earned_at', { ascending: false }),
  ])

  // Merge profile skills
  const skillsList = (profile?.skills || []).map((skill: string) => ({ name: skill, level: 'intermediate' }))

  return {
    profile,
    certificates: [],
    skills: skillsList,
    clubs: clubs || [],
    events: events || [],
    volunteerHistory: volunteerHistory || [],
    badges: badges || [],
  }
}

// ─── Public Portfolio ────────────────────────────────────────────────

export async function getPublicPortfolio(slug: string) {
  const supabase = await createClient()

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('portfolio_slug', slug)
    .eq('is_portfolio_public', true)
    .single()

  if (!profile) return null

  return getPortfolio(profile.id)
}

// ─── Portfolio Settings ──────────────────────────────────────────────

export async function updatePortfolio(data: {
  portfolio_bio?: string
  portfolio_projects?: any[]
  is_portfolio_public?: boolean
}) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { data: before } = await supabase
    .from('profiles')
    .select('portfolio_bio, portfolio_projects, is_portfolio_public')
    .eq('id', user.id)
    .maybeSingle()

  const { error } = await supabase
    .from('profiles')
    .update({ ...data, updated_at: new Date().toISOString() })
    .eq('id', user.id)

  if (error) throw error

  logActivity({
    userId: user.id,
    action: 'portfolio.update',
    entityType: 'profile',
    entityId: user.id,
    before: before as any,
    after: data,
    description: 'Updated portfolio settings',
  })
}

export async function getPortfolioSlug() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('profiles')
    .select('portfolio_slug')
    .eq('id', user.id)
    .single()

  if (error) throw error
  return data?.portfolio_slug
}

