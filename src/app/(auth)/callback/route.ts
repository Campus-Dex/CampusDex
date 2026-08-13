import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { type EmailOtpType } from '@supabase/supabase-js'
import { logActivity } from '@/actions/activity-logs'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const next = searchParams.get('next') ?? '/feed'

  const supabase = await createClient()

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      if (data.user) {
        await logActivity({
          userId: data.user.id,
          action: 'auth.login',
          entityType: 'account',
          entityId: data.user.id,
          metadata: {
            email: data.user.email,
            method: data.user.app_metadata?.provider || 'oauth',
          },
          description: `Signed in via ${data.user.app_metadata?.provider || 'OAuth'}`,
        })
      }
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  if (token_hash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    })
    if (!error) {
      if (data.user) {
        await logActivity({
          userId: data.user.id,
          action: 'auth.otp_verified',
          entityType: 'account',
          entityId: data.user.id,
          metadata: { email: data.user.email, otp_type: type },
          description: `Verified ${type} email link`,
        })
      }
      return NextResponse.redirect(`${origin}${next}`)
    }
  }

  // If next is specified (e.g. /reset-password), redirect to next so client-side hash fragments can be processed
  if (next && next !== '/feed') {
    return NextResponse.redirect(`${origin}${next}`)
  }

  return NextResponse.redirect(`${origin}/portal?error=Could not authenticate`)
}

