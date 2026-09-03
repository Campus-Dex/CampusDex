import { cookies, headers } from 'next/headers'

import { createClient } from '@/lib/supabase/server'
import { getClientIp } from '@/lib/security/rate-limit'
import { parseUserAgent } from '@/lib/user-agent'

/**
 * CampusDex — "New device signed in" alerts
 * ---------------------------------------------------------------------------
 * Called on every successful sign-in. Identity is a random id in a long-lived
 * cookie, because it is the only signal that actually means "this browser, on
 * this machine": every Chrome on Windows shares a user agent, and a phone's IP
 * changes on every tower handover.
 *
 * The database decides whether to alert (migration 194) — it holds the unique
 * index that makes "seen this browser before" one atomic question, and it stays
 * silent for the account's first device.
 */

const DEVICE_COOKIE = 'cd_device'
// Two years. A cookie that expires re-alerts a device the user has had all
// along, which is exactly the false alarm that trains people to ignore these.
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 730

/**
 * Records the device this sign-in came from and, when it is one the account has
 * not seen before, notifies the account owner.
 *
 * Never throws: a failure here must not block somebody signing in. A missed
 * alert is bad; a locked-out user because the alerting broke is worse.
 */
export async function noteSignInDevice(userId: string): Promise<void> {
  try {
    const jar = await cookies()
    const existing = jar.get(DEVICE_COOKIE)?.value

    const deviceId = existing || crypto.randomUUID()
    if (!existing) {
      jar.set(DEVICE_COOKIE, deviceId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: DEVICE_COOKIE_MAX_AGE,
        path: '/',
      })
    }

    const h = await headers()
    const ua = h.get('user-agent')
    const label = parseUserAgent(ua).label
    const ip = getClientIp(h)

    const supabase = await createClient()
    // Returns true only for a browser never seen on an account that already had
    // another. The session-scoped client is deliberate: the function reads
    // auth.uid() itself, so no user id crosses the boundary.
    const { data: isNewDevice } = await supabase.rpc('note_my_device' as any, {
      p_device_id: deviceId,
      p_label: label,
      p_ip: ip,
    })

    if (!isNewDevice) return

    const when = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit',
    })

    await (supabase.from('notifications') as any).insert({
      user_id: userId,
      type: 'security',
      title: 'New device signed in',
      // The IP is deliberately not shown. It means nothing to a student and
      // sends the one person who does recognise it down a false trail — the
      // device and the time are what they can actually judge.
      message: `Your account was signed in on ${label} at ${when}. If this was not you, change your password and sign that device out.`,
      link: '/settings/security',
    })

    // Best-effort second channel: the alert matters most when the person is
    // NOT at the machine that just signed in. Imported lazily so the push and
    // web-push dependencies stay out of every request that never alerts.
    try {
      const { sendPushNotificationToUsers } = await import('@/actions/push')
      await sendPushNotificationToUsers(
        [userId],
        'New device signed in',
        `${label} · ${when}. Not you? Change your password.`,
        '/settings/security',
      )
    } catch {
      // Push is not configured, or the user has no subscription. The in-app
      // notification above already landed, so this is not worth an error.
    }
  } catch {
    // Cookie jar unavailable, RPC failed, notification insert rejected — none
    // of it may interrupt the sign-in that is already succeeding.
  }
}
