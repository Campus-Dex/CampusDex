'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity } from './activity-logs'

// ─── Broadcast Messages ─────────────────────────────────────────────

export async function createBroadcast(data: {
  title: string; content: string; message_type: string;
  target_type: string; target_id?: string; target_department?: string;
  target_batch?: string; send_in_app?: boolean; send_email?: boolean;
  send_push?: boolean; scheduled_at?: string;
}) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const status = data.scheduled_at ? 'scheduled' : 'draft'

  const { data: broadcast, error } = await supabase
    .from('broadcast_messages')
    .insert({ sender_id: user.id, status, ...data })
    .select()
    .single()

  if (error) throw error

  logActivity({
    userId: user.id,
    action: 'broadcast.create',
    entityType: 'broadcast',
    entityId: (broadcast as any)?.id,
    metadata: { status, ...data },
    description: `Created ${status} broadcast "${data.title}"`,
  })

  return broadcast
}

export async function sendBroadcastNow(broadcastId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  // 1. Fetch broadcast details
  const { data: broadcast } = await supabase
    .from('broadcast_messages')
    .select('*')
    .eq('id', broadcastId)
    .maybeSingle()

  // 2. Insert in-app notifications
  const { data: recipientCount, error } = await supabase.rpc('send_broadcast', {
    broadcast_id_param: broadcastId,
  })

  if (error) throw error

  // 3. Dispatch WebPush Push Notifications to target user devices!
  if (broadcast) {
    const { data: receipts } = await supabase
      .from('broadcast_receipts')
      .select('user_id')
      .eq('broadcast_id', broadcastId)

    const recipientUserIds = receipts?.map(r => r.user_id).filter(Boolean) || []

    const link = broadcast.target_type === 'event_participants' && broadcast.target_id
      ? `/events/${broadcast.target_id}`
      : '/notifications'

    const { sendPushNotificationToUsers } = await import('./push')
    await sendPushNotificationToUsers(
      recipientUserIds.length > 0 ? recipientUserIds : null,
      broadcast.title,
      broadcast.content,
      link
    ).catch(err => console.error('Push notification dispatch error:', err))

    // 4. Dispatch Email Notifications via Resend if send_email flag is set
    if (broadcast.send_email && recipientUserIds.length > 0) {
      (async () => {
        try {
          const { data: recipientProfiles } = await supabase
            .from('profiles')
            .select('email, full_name')
            .in('id', recipientUserIds)

          const validRecipients = (recipientProfiles || [])
            .filter(p => p.email)
            .map(p => ({ email: p.email!, name: p.full_name || undefined }))

          if (validRecipients.length > 0) {
            const { sendBroadcastEmail } = await import('@/lib/email')
            await sendBroadcastEmail({
              recipients: validRecipients,
              title: broadcast.title,
              content: broadcast.content,
            })
          }
        } catch (emailErr) {
          console.error('Broadcast email dispatch error:', emailErr)
        }
      })()
    }
  }

  if (user) {
    logActivity({
      userId: user.id,
      action: 'broadcast.send',
      entityType: 'broadcast',
      entityId: broadcastId,
      metadata: {
        title: broadcast?.title ?? null,
        content: broadcast?.content ?? null,
        targetType: broadcast?.target_type ?? null,
        targetId: broadcast?.target_id ?? null,
        recipientCount,
        sentEmail: Boolean(broadcast?.send_email),
      },
      description: `Sent broadcast "${broadcast?.title || 'untitled'}" to ${recipientCount ?? 0} recipients`,
    })
  }

  return recipientCount as number // returns recipient count
}

export async function getBroadcastHistory() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('broadcast_messages')
    .select('*')
    .eq('sender_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) throw error
  return data || []
}

export async function getMyBroadcasts() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const { data, error } = await supabase
    .from('broadcast_receipts')
    .select('*, broadcast_messages(title, content, message_type, sender_id, sent_at)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) throw error
  return data || []
}

export async function markBroadcastRead(receiptId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { error } = await supabase
    .from('broadcast_receipts')
    .update({ read_at: new Date().toISOString() })
    .eq('id', receiptId)

  if (error) throw error

  if (user) {
    logActivity({
      userId: user.id,
      action: 'broadcast.read',
      entityType: 'broadcast',
      entityId: receiptId,
      description: 'Read a broadcast message',
    })
  }
}

// ─── Event-Specific Broadcasts ──────────────────────────────────────

export async function sendEventBroadcast(eventId: string, data: {
  title: string
  content: string
  message_type: string
}) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) throw new Error('Not authenticated')

  // Create the broadcast targeted at event participants
  const { data: broadcast, error } = await supabase
    .from('broadcast_messages')
    .insert({
      sender_id: user.id,
      title: data.title,
      content: data.content,
      message_type: data.message_type,
      target_type: 'event_participants',
      target_id: eventId,
      send_in_app: true,
      status: 'draft',
    })
    .select()
    .single()

  if (error) throw error

  // Send it immediately
  const count = await sendBroadcastNow(broadcast.id)
  return { broadcast, recipientCount: count }
}

export async function getEventBroadcasts(eventId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('broadcast_messages')
    .select('*')
    .eq('target_type', 'event_participants')
    .eq('target_id', eventId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function getEventAnnouncements(eventId: string) {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('broadcast_messages')
    .select('*, profiles:sender_id(full_name, avatar_url)')
    .eq('target_type', 'event_participants')
    .eq('target_id', eventId)
    .eq('status', 'sent')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}
