'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity } from './activity-logs'
import webpush from 'web-push'

function ensureVapidConfig() {
  const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim()
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim()
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@campusdex.com').trim()

  if (publicKey && privateKey) {
    try {
      webpush.setVapidDetails(subject, publicKey, privateKey)
      return true
    } catch (e) {
      console.error('Failed to set VAPID details:', e)
      return false
    }
  }
  console.warn('VAPID keys missing. Public:', !!publicKey, 'Private:', !!privateKey)
  return false
}

export async function savePushSubscription(subscription: any) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase.from('push_subscriptions').upsert({
    user_id: user.id,
    endpoint: subscription.endpoint,
    auth: subscription.keys.auth,
    p256dh: subscription.keys.p256dh,
    updated_at: new Date().toISOString()
  }, { onConflict: 'endpoint' })

  if (error) {
    console.error('Error saving push subscription:', error)
    return { error: error.message }
  }

  logActivity({
    userId: user.id,
    action: 'push.subscribe',
    entityType: 'notification',
    metadata: { endpoint: subscription.endpoint },
    description: 'Enabled push notifications on a device',
  })

  return { success: true }
}

export async function broadcastNativePushNotification(title: string, body: string, url: string = '/') {
  return sendPushNotificationToUsers(null, title, body, url)
}

export async function sendPushNotificationToUsers(
  userIds: string[] | null | undefined,
  title: string,
  body: string,
  url: string = '/'
) {
  if (!ensureVapidConfig()) {
    console.error('Cannot send push notification: VAPID details could not be configured.')
    return { error: 'Server is missing VAPID keys', sent: 0, failed: 0, total: 0 }
  }

  const supabase = await createClient()

  // Use SECURITY DEFINER RPC function to bypass RLS restrictions when querying target subscriptions
  const targetIds = userIds && userIds.length > 0 ? userIds : null
  const { data: subscriptions, error } = await supabase.rpc('get_push_subscriptions', {
    p_user_ids: targetIds,
  })

  if (error) {
    console.error('Failed to fetch targeted push subscriptions via RPC:', error)
    return { error: error.message, sent: 0, failed: 0, total: 0 }
  }
  if (!subscriptions || subscriptions.length === 0) {
    return { error: 'No subscribed devices', sent: 0, failed: 0, total: 0 }
  }

  const payload = JSON.stringify({
    title,
    body,
    url,
    icon: '/icon-512x512.png',
  })

  const results = await Promise.all(
    subscriptions.map((sub: any) => {
      const pushSubscription = {
        endpoint: sub.endpoint,
        keys: {
          auth: sub.auth,
          p256dh: sub.p256dh,
        },
      }
      return webpush
        .sendNotification(pushSubscription, payload)
        .then(() => true)
        .catch(async (err: any) => {
          console.error('Error sending push:', sub.endpoint, err?.statusCode, err?.body || err?.message)
          // Clean up expired subscriptions (HTTP 410 Gone / HTTP 404 Not Found)
          if (err.statusCode === 410 || err.statusCode === 404) {
            await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
          }
          return String(err?.statusCode || err?.message || 'send failed')
        })
    })
  )

  const failures = results.filter(r => r !== true) as string[]
  return {
    total: results.length,
    sent: results.length - failures.length,
    failed: failures.length,
    ...(failures.length ? { error: failures[0] } : {}),
  }
}

/**
 * Sends a push to the caller's own devices and reports what actually happened —
 * the only way to tell "no subscription on this phone" apart from "server has no
 * VAPID keys" apart from "FCM rejected it" from a phone.
 */
export async function sendTestPushToSelf() {
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated', sent: 0, failed: 0, total: 0 }
  return sendPushNotificationToUsers([user.id], 'CampusDex', 'Push notifications are working on this device.', '/notifications')
}
