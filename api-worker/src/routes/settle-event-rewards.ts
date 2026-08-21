import { createClient } from '@supabase/supabase-js'

// ─── Post-event reward payout (cron) ────────────────────────────────
// Attending an event pays XP/CC only once the event is over, so something has
// to run after the fact: this is that something. settle_event_rewards() finds
// every event past its end_date that hasn't been settled, pays the people who
// actually attended, and stamps rewards_settled_at so it never pays twice.
// See supabase/migrations/176_settle_event_rewards_after_end.sql.
//
// Service role, because the function is deliberately not granted to anon or
// authenticated — nobody should be able to trigger a payout from a browser.

export async function settleEventRewards(): Promise<number> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error('settleEventRewards: SUPABASE_SERVICE_ROLE_KEY is not configured on the worker')
  }

  const supabase = createClient(url, serviceKey)
  const { data, error } = await supabase.rpc('settle_event_rewards' as any)

  if (error) throw new Error(`settle_event_rewards failed: ${error.message}`)

  return (data as number) ?? 0
}
