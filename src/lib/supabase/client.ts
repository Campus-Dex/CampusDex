import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/database'

// iOS standalone PWA (Add-to-Home-Screen) uses a separate cookie jar that
// treats cookies without an explicit maxAge/expires as session cookies —
// wiped the moment the user swipes the app away.  These options ensure
// auth cookies persist across app restarts.
const COOKIE_OPTIONS = {
  maxAge: 60 * 60 * 24 * 400, // 400 days (browser ceiling)
  path: '/',
  sameSite: 'lax' as const,
  secure: typeof window !== 'undefined' && window.location.protocol === 'https:',
}

let cachedClient: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createClient() {
  if (typeof window === 'undefined') {
    return createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookieOptions: COOKIE_OPTIONS }
    )
  }

  if (!cachedClient) {
    cachedClient = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookieOptions: COOKIE_OPTIONS }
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
