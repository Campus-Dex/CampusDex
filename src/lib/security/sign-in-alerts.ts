import { createClient as createServiceClient } from '@supabase/supabase-js'
import { headers } from 'next/headers'

import { parseUserAgent } from '@/lib/user-agent'

/**
 * CampusDex — "Someone tried to sign in to your account"
 * ---------------------------------------------------------------------------
 * Runs on a FAILED sign-in, which means there is no session and auth.uid() is
 * null — so this writes with the service role, the same reasoning as the
 * activity-log writer. It is only ever reachable from a server action, never
 * from the browser, so it is not an insert vector.
 *
 * The hard part is not detecting failures, it is not crying wolf. Alerting on
 * every failure would mean alerting on the owner's own typo, and an alert that
 * usually means "you fat-fingered your password" is one nobody reads on the day
 * it means someone is guessing.
 */

/** Failures within the window before the owner is told. Two is a typo; three is a pattern. */
const THRESHOLD = 3
const WINDOW_MINUTES = 15

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && serviceKey ? createServiceClient(url, serviceKey) : null
}

/**
 * Called after a failed sign-in has been logged. Notifies the account owner on
 * the attempt that crosses the threshold — once per burst, not once per attempt.
 *
 * Never throws: this runs on a path that is already returning an error to the
 * visitor, and must not turn a wrong password into a server error.
 */
export async function notifyFailedSignIn(userId: string): Promise<void> {
  try {
    const supabase = serviceClient()
    if (!supabase) return

    const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString()

    // Counts attempts BEFORE this one: logActivity defers its write until after
    // the response is sent, so the current failure is not in the table yet and
    // counting it here would be off by one in a way that drifts with timing.
    const { count } = await supabase
      .from('activity_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('action', 'auth.login_failed')
      .gte('created_at', since)

    // Fires on exactly the threshold-crossing attempt. Later failures in the
    // same window stay silent — the owner has been told; repeating it every few
    // seconds during an actual attack is how the notification list becomes
    // unreadable at the moment it matters most.
    if ((count ?? 0) + 1 !== THRESHOLD) return

    const h = await headers()
    const label = parseUserAgent(h.get('user-agent')).label
    const when = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit',
    })

    await (supabase.from('notifications') as any).insert({
      user_id: userId,
      type: 'security',
      title: 'Failed sign-in attempts',
      // Says what to do, not just what happened. "Someone tried to sign in" with
      // no next step is alarming and useless in equal measure.
      message: `${THRESHOLD} failed sign-in attempts on your account from ${label} at ${when}. If this was not you, change your password.`,
      link: '/settings/security',
    })

    try {
      const { sendPushNotificationToUsers } = await import('@/actions/push')
      await sendPushNotificationToUsers(
        [userId],
        'Failed sign-in attempts',
        `${THRESHOLD} failed attempts from ${label}. Not you? Change your password.`,
        '/settings/security',
      )
    } catch {
      // Push unconfigured or no subscription — the in-app notification landed.
    }

    // Deliberately NOT recorded against the attacker's IP in the message: the
    // person reading it cannot act on an IP, and it is logged already.
  } catch {
    // Never let alerting break the sign-in error path.
  }
}
