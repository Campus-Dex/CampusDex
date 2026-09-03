import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { type EmailOtpType } from '@supabase/supabase-js'
import { logActivity } from '@/actions/activity-logs'
import { noteSignInDevice } from '@/lib/devices'

// /portal renders no error banner, so a failed link is explained on the
// reset-password page instead, which does (and hides its form when it sees one).
const LINK_DEAD = `/reset-password?error=${encodeURIComponent(
  'This link has expired or was already used. Please request a new reset link from your college sign-in page.'
)}`

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const next = searchParams.get('next') ?? '/feed'

  const supabase = await createClient()

  // Anything we were asked to verify must actually verify. Falling through to
  // `next` on failure used to drop the visitor on /reset-password still holding
  // whatever session the browser already had — and that session's password got
  // changed instead of theirs.
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) return NextResponse.redirect(`${origin}${LINK_DEAD}`)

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
      await noteSignInDevice(data.user.id)
    }
    return NextResponse.redirect(`${origin}${next}`)
  }

  if (token_hash && type) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    })
    if (error) return NextResponse.redirect(`${origin}${LINK_DEAD}`)

    if (data.user) {
      await logActivity({
        userId: data.user.id,
        action: 'auth.otp_verified',
        entityType: 'account',
        entityId: data.user.id,
        metadata: { email: data.user.email, otp_type: type },
        description: `Verified ${type} email link`,
      })
      // An email link is a sign-in too — following one on a borrowed laptop is
      // exactly the case worth warning about.
      await noteSignInDevice(data.user.id)
    }
    return NextResponse.redirect(`${origin}${next}`)
  }

  // No code and no token_hash: an implicit-flow link that carries its tokens in
  // the URL hash, which only the browser can read. Hand it to the page.
  if (next && next !== '/feed') {
    return NextResponse.redirect(`${origin}${next}`)
  }

  return NextResponse.redirect(`${origin}/portal?error=Could not authenticate`)
}
