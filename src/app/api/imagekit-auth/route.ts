import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getAuthParams } from '@/lib/imagekit'

// ─── ImageKit Client-Side Upload Authentication ─────────────────────
// This endpoint generates short-lived auth tokens for client uploads.
// Only authenticated users can request tokens.

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    // Verify Supabase session
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()

    if (error || !user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    // Generate ImageKit auth parameters
    const authParams = getAuthParams()

    console.log('--- IMAGEKIT DEBUG ---')
    console.log('Public Key env:', process.env.IMAGEKIT_PUBLIC_KEY ? 'Present' : 'Missing')
    console.log('Private Key env:', process.env.IMAGEKIT_PRIVATE_KEY ? 'Present' : 'Missing')
    console.log('Generated Signature length:', authParams.signature?.length)
    console.log('Generated Token:', authParams.token)
    console.log('----------------------')

    return NextResponse.json({
      ...authParams,
      publicKey: (process.env.IMAGEKIT_PUBLIC_KEY || process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || '').trim(),
      urlEndpoint: (process.env.IMAGEKIT_URL_ENDPOINT || process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || '').trim(),
    })
  } catch (err) {
    console.error('ImageKit auth error:', err)
    return NextResponse.json(
      { error: 'Failed to generate authentication parameters' },
      { status: 500 }
    )
  }
}
