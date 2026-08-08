'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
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
    return
  }

  const supabase = await createClient()

  let query = supabase.from('push_subscriptions').select('endpoint, auth, p256dh')
  if (userIds && userIds.length > 0) {
    query = query.in('user_id', userIds)
  }

  const { data: subscriptions, error } = await query

  if (error || !subscriptions || subscriptions.length === 0) {
    if (error) console.error('Failed to fetch targeted subscriptions:', error)
    return
  }

  const payload = JSON.stringify({
    title,
    body,
    url,
    icon: '/icon-512x512.png',
  })

  const sendPromises = subscriptions.map((sub: any) => {
    const pushSubscription = {
      endpoint: sub.endpoint,
      keys: {
        auth: sub.auth,
        p256dh: sub.p256dh,
      },
    }
    return webpush.sendNotification(pushSubscription, payload).catch(async (err: any) => {
      console.error('Error sending push to endpoint:', sub.endpoint, err)
      if (err.statusCode === 410 || err.statusCode === 404) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      }
    })
  })

  await Promise.all(sendPromises)
}
