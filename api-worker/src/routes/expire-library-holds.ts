import { createClient } from '@supabase/supabase-js'

// ─── Hold expiry (cron) ─────────────────────────────────────────────────────
// A thin call: library_expire_reservations (migration 191) does the whole job
// in one transaction — expire the hold, notify the member, and pass the copy to
// the next person in the queue or back to the shelf. Splitting that across the
// wire would leave a copy stuck in 'reserved_hold' if the worker died between
// two statements.

export async function expireLibraryHolds(): Promise<number> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error('expireLibraryHolds: SUPABASE_SERVICE_ROLE_KEY is not configured on the worker')
  }

  const supabase = createClient(url, serviceKey)
  const { data, error } = await supabase.rpc('library_expire_reservations' as any)
  if (error) throw new Error(`library_expire_reservations: ${error.message}`)

  return (data as number) ?? 0
}
