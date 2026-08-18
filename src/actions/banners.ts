'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionProfile } from '@/lib/auth'
import { revalidatePath, updateTag, unstable_cache } from 'next/cache'
import { isAdmin, canCreateBanners } from '@/lib/roles'
import { logActivity } from './activity-logs'
import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/database'

export interface EventBanner {
  id: string
  badge: string
  title: string
  subtitle: string | null
  date_text: string | null
  time_text: string | null
  location: string | null
  image_url: string
  going_count: number
  target_date: string | null
  is_active: boolean
  sort_order: number
  created_by: string | null
  created_at: string
}

/**
 * Who may touch banners: admins (everything) and faculty an admin has granted
 * banner creation to (their own rows only). Mirrors the RLS in migration 170 —
 * the DB is still the authority; this just gives a clean error instead of an
 * opaque policy violation.
 */
async function verifyBannerAccess() {
  const profile = await getSessionProfile()
  if (!profile) return { allowed: false as const }
  if (!canCreateBanners(profile)) return { allowed: false as const }
  return { allowed: true as const, userId: profile.id, ownOnly: !isAdmin(profile.role) }
}

function getStaticClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

const fetchActiveBannersCached = unstable_cache(
  async () => {
    const supabase = getStaticClient()
    const { data, error } = await supabase
      .from('event_banners')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching active banners:', error)
      return []
    }
    return data as EventBanner[]
  },
  ['active-banners-data'],
  { revalidate: 300, tags: ['active-banners'] }
)

export async function fetchActiveBanners() {
  const banners = await fetchActiveBannersCached()
  return { banners }
}

export async function fetchAdminBanners() {
  const access = await verifyBannerAccess()
  if (!access.allowed) return { error: 'Unauthorized', banners: [] }

  const supabase = await createClient()
  let query = supabase
    .from('event_banners')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })

  // Granted faculty manage only what they created; admins see every banner.
  if (access.ownOnly) query = query.eq('created_by', access.userId)

  const { data, error } = await query
  if (error) return { error: error.message, banners: [] }
  return { banners: data as EventBanner[] }
}

export interface BannerPayload {
  badge: string
  title: string
  subtitle: string
  date_text: string
  time_text: string
  location: string
  going_count: number
  is_active: boolean
  target_date: string | null
  image_url: string
}

export async function createBanner(payload: BannerPayload) {
  try {
    const access = await verifyBannerAccess()
    if (!access.allowed) return { error: 'Unauthorized' }

    const { badge, title, subtitle, date_text, time_text, location, going_count, is_active } = payload
    let { target_date, image_url } = payload
    
    if (target_date === '') target_date = null

    const supabase = await createClient()

    const { error } = await supabase
      .from('event_banners')
      .insert({
        badge,
        title,
        subtitle,
        date_text,
        time_text,
        location,
        going_count,
        is_active,
        target_date,
        created_by: access.userId,
        image_url: image_url || 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?q=80&w=1200&auto=format&fit=crop'
      })

    if (error) {
      console.error("Supabase insert error:", error)
      return { error: error.message }
    }

    const user = await getSessionUser()
    if (user) {
      logActivity({
        userId: user.id,
        action: 'banner.create',
        entityType: 'banner',
        metadata: { ...payload },
        description: `Created feed banner "${title}"`,
      })
    }

    revalidatePath('/admin')
    revalidatePath('/feed')
    updateTag('active-banners')
    return { success: true }
  } catch (err: any) {
    console.error("Unhandled error in createBanner:", err)
    return { error: err.message || 'An unexpected error occurred' }
  }
}

export async function updateBanner(id: string, payload: BannerPayload) {
  try {
    const access = await verifyBannerAccess()
    if (!access.allowed) return { error: 'Unauthorized' }

    const { badge, title, subtitle, date_text, time_text, location, going_count, is_active } = payload
    let { target_date, image_url } = payload
    if (target_date === '') target_date = null

    const updates: any = {
      badge,
      title,
      subtitle,
      date_text,
      time_text,
      location,
      going_count,
      is_active,
      target_date
    }

    if (image_url) {
      updates.image_url = image_url
    }

    const supabase = await createClient()

    const { data: before } = await supabase.from('event_banners').select('*').eq('id', id).maybeSingle()

    const { error } = await supabase
      .from('event_banners')
      .update(updates)
      .eq('id', id)

    if (error) {
      console.error("Supabase update error:", error)
      return { error: error.message }
    }

    const user = await getSessionUser()
    if (user) {
      logActivity({
        userId: user.id,
        action: 'banner.update',
        entityType: 'banner',
        entityId: id,
        before: before as any,
        after: updates,
        description: `Updated feed banner "${title}"`,
      })
    }

    revalidatePath('/admin')
    revalidatePath('/feed')
    updateTag('active-banners')
    return { success: true }
  } catch (err: any) {
    console.error("Unhandled error in updateBanner:", err)
    return { error: err.message || 'An unexpected error occurred' }
  }
}

export async function deleteBanner(id: string) {
  const access = await verifyBannerAccess()
  if (!access.allowed) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: banner } = await supabase.from('event_banners').select('title').eq('id', id).maybeSingle()

  const { error } = await supabase.from('event_banners').delete().eq('id', id)

  if (error) return { error: error.message }

  const user = await getSessionUser()
  if (user) {
    logActivity({
      userId: user.id,
      action: 'banner.delete',
      entityType: 'banner',
      entityId: id,
      metadata: { title: (banner as any)?.title ?? null },
      description: `Deleted feed banner "${(banner as any)?.title || 'untitled'}"`,
    })
  }

  revalidatePath('/admin')
  revalidatePath('/feed')
  updateTag('active-banners')
  return { success: true }
}
