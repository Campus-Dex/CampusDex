import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/database'

let cachedClient: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createClient() {
  if (typeof window === 'undefined') {
    return createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  }

  if (!cachedClient) {
    cachedClient = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    // Handle mobile tab sleep/wake-up reconnect
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && cachedClient) {
        console.log('Visibility changed to visible. Reconnecting Supabase Realtime...')
        try {
          cachedClient.realtime.disconnect()
          cachedClient.realtime.connect()
        } catch (err) {
          console.error('Failed to reconnect Supabase Realtime:', err)
        }
      }
    })
  }

  return cachedClient
}
