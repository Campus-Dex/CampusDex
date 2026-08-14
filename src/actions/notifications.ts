'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { logActivity } from './activity-logs'

export async function fetchNotifications() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { notifications: [] }

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) return { error: error.message }
  return { notifications: data || [] }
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
