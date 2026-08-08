import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()

    if (error || !user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const privateKey = (process.env.IMAGEKIT_PRIVATE_KEY || '').trim()
    const publicKey = (process.env.IMAGEKIT_PUBLIC_KEY || process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || '').trim()
    const urlEndpoint = (process.env.IMAGEKIT_URL_ENDPOINT || process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT || '').trim()

    const token = crypto.randomUUID()
    const expire = Math.floor(Date.now() / 1000) + 1800 // 30 minutes
    const signature = crypto
      .createHmac('sha1', privateKey)
      .update(token + expire)
      .digest('hex')

    return NextResponse.json({
      token,
      expire,
      signature,
      publicKey,
      urlEndpoint,
    })
  } catch (err) {
    console.error('ImageKit auth error:', err)
    return NextResponse.json({ error: 'Failed to generate authentication parameters' }, { status: 500 })
  }
}
