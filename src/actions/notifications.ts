'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionProfile } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { logActivity } from './activity-logs'
import { isStaff } from '@/lib/roles'

export async function fetchNotifications() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { notifications: [] }

  const [profile, { data, error }] = await Promise.all([
    getSessionProfile(),
    supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
  ])

  if (error) return { error: error.message }
  if (!data) return { notifications: [] }

  // If user is staff (faculty / admin), filter out any XP/gamification notifications
  if (isStaff(profile?.role)) {
    const filtered = data.filter((n: any) => {
      const type = (n.type || '').toLowerCase()
      const title = (n.title || '').toLowerCase()
      const msg = (n.message || '').toLowerCase()
      const isXpNotif =
        ['xp', 'gamification', 'level_up', 'level', 'badge', 'streak'].includes(type) ||
        title.includes('xp') ||
        title.includes('level up') ||
        msg.includes(' xp') ||
        msg.includes('level up') ||
        msg.includes('earned') && msg.includes('xp')
      return !isXpNotif
    })
    return { notifications: filtered }
  }

  return { notifications: data }
}

export async function markAsRead(notificationId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  const { error } = await (supabase.from('notifications') as any)
    .update({ is_read: true })
    .eq('id', notificationId)

  if (error) return { error: error.message }

  if (user) {
    logActivity({
      userId: user.id,
      action: 'notification.read',
      entityType: 'notification',
      entityId: notificationId,
      description: 'Marked a notification as read',
    })
  }

  revalidatePath('/', 'layout')
  return { success: true }
}

export async function markAllAsRead() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await (supabase.from('notifications') as any)
    .update({ is_read: true })
    .eq('user_id', user.id)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'notification.read_all',
    entityType: 'notification',
    description: 'Marked all notifications as read',
  })

  revalidatePath('/', 'layout')
  return { success: true }
}

export async function clearAllNotifications() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { count } = await (supabase.from('notifications') as any)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)

  const { error } = await (supabase.from('notifications') as any)
    .delete()
    .eq('user_id', user.id)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'notification.clear_all',
    entityType: 'notification',
    metadata: { deletedCount: count ?? null },
    description: `Cleared ${count ?? 'all'} notifications`,
  })

  revalidatePath('/', 'layout')
  return { success: true }
}
