import { createClient, withCookies } from '../supabase'
import { getAuthParams } from '../lib/imagekit'

// ─── ImageKit Client-Side Upload Authentication ─────────────────────
// This endpoint generates short-lived auth tokens for client uploads.
// Only authenticated users can request tokens.

export async function handleImagekitAuth(request: Request): Promise<Response> {
  const { supabase, outgoing } = createClient(request)

  try {
    const { data: { user }, error } = await supabase.auth.getUser()

    if (error || !user) {
      return withCookies(Response.json({ error: 'Authentication required' }, { status: 401 }), outgoing)
    }

    // SECURITY: never log authParams — the token/signature grant upload access.
    const authParams = getAuthParams()

    return withCookies(
      Response.json({
        ...authParams,
        publicKey: (process.env.IMAGEKIT_PUBLIC_KEY || process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || '').trim(),
        urlEndpoint: (process.env.IMAGEKIT_URL_ENDPOINT || process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || '').trim(),
      }),
      outgoing
    )
  } catch (err) {
    console.error('ImageKit auth error:', err)
    return withCookies(Response.json({ error: 'Failed to generate authentication parameters' }, { status: 500 }), outgoing)
  }
}
