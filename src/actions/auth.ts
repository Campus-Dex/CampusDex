'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { validatePasswordSecurity } from '@/lib/password-validator'

export async function signUp(formData: FormData) {
  const supabase = await createClient()
  const headersList = await headers()
  const origin = headersList.get('origin')

  const email = (formData.get('email') as string || '').trim()
  const password = formData.get('password') as string
  const username = ((formData.get('username') as string) || '').trim().toLowerCase()
  const fullName = (formData.get('fullName') as string || '').trim()
  const mobileNumber = (formData.get('mobileNumber') as string || '').trim()
  const rollNo = (formData.get('rollNo') as string || '').trim()
  const department = (formData.get('department') as string || '').trim()

  const passwordError = validatePasswordSecurity(password)
  if (passwordError) {
    return { error: passwordError }
  }

  // Validate mobile number to be exactly 10 digits
  if (mobileNumber && !/^\d{10}$/.test(mobileNumber)) {
    return { error: 'Mobile number must be exactly 10 digits.' }
  }

  if (rollNo) {
    const { data: existingRollNo } = await supabase
      .from('profiles')
      .select('id')
      .eq('roll_no', rollNo)
      .maybeSingle()

    if (existingRollNo) {
      return { error: 'This Roll Number is already registered with another account.' }
    }
  }

  if (username) {
    const { data: existingUsername } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle()

    if (existingUsername) {
      return { error: 'This username is already taken. Please choose another one.' }
    }
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: username || undefined,
        full_name: fullName,
        roll_no: rollNo || undefined,
        mobile_number: mobileNumber || undefined,
        department: department || undefined,
      },
      emailRedirectTo: `${origin}/callback`,
    },
  })

  if (error) {
    if (error.message.includes('User already registered') || error.message.includes('already exists')) {
      return { error: 'This email is already registered. Please sign in instead.' }
    }
    return { error: error.message }
  }

  if (data.session) {
    // Email confirmations are turned off, user is logged in automatically
    redirect('/feed')
  }

  return { success: 'Check your email to confirm your account!' }
}

export async function signIn(formData: FormData) {
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    return { error: error.message }
  }

  redirect('/feed')
}

export async function getUserRole() {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return null
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  return profile?.role || 'student'
}

export async function signInWithGoogle() {
  const supabase = await createClient()
  const headersList = await headers()
  const origin = headersList.get('origin')

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}/callback`,
    },
  })

  if (error) {
    return { error: error.message }
  }

  if (data.url) {
    redirect(data.url)
  }
}

async function getRootLandingUrl(): Promise<string> {
  try {
    const headersList = await headers()
    const host = headersList.get('host') || 'campusdex.com'
    const proto = headersList.get('x-forwarded-proto') || 'https'
    
    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      const port = host.split(':')[1] ? `:${host.split(':')[1]}` : ''
      return `${proto}://localhost${port}/`
    }

    const cleanHost = host.replace(/^www\./, '')
    const parts = cleanHost.split('.')
    const baseDomain = parts.length >= 2 ? parts.slice(-2).join('.') : cleanHost
    return `${proto}://${baseDomain}/`
  } catch {
    return 'https://campusdex.com/'
  }
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  const target = await getRootLandingUrl()
  redirect(target)
}

export async function changePassword(formData: FormData) {
  const currentPassword = formData.get('currentPassword') as string
  const newPassword = formData.get('newPassword') as string
  const confirmPassword = formData.get('confirmPassword') as string

  if (!currentPassword || !newPassword) {
    return { error: 'Please fill in all password fields.' }
  }

  const passwordError = validatePasswordSecurity(newPassword)
  if (passwordError) {
    return { error: passwordError }
  }

  if (confirmPassword && newPassword !== confirmPassword) {
    return { error: 'New passwords do not match.' }
  }

  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user || !user.email) {
    return { error: 'Not authenticated.' }
  }

  // 1. Verify current password by signing in
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword,
  })

  if (signInError) {
    return { error: 'Incorrect current password. Please try again.' }
  }

  // 2. Update to new password
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  })

  if (updateError) {
    return { error: updateError.message }
  }

  try {
    const { logActivity } = await import('./activity-logs')
    logActivity({
      userId: user.id,
      action: 'profile.update',
      entityType: 'profile',
      entityId: user.id,
      description: 'Changed account password',
    })
  } catch {}

  return { success: true }
}

export async function requestPasswordReset(formData: FormData) {
  const email = (formData.get('email') as string || '').trim().toLowerCase()

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Please enter a valid email address.' }
  }

  const supabase = await createClient()

  // 1. Verify if an account exists for this email address
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id, email')
    .eq('email', email)
    .maybeSingle()

  if (!existingProfile) {
    return { error: 'No account found with this email address. Please check your email or create an account.' }
  }

  // 2. Resolve request origin
  const headersList = await headers()
  let origin = headersList.get('origin')
  if (!origin) {
    const host = headersList.get('x-forwarded-host') || headersList.get('host')
    const proto = headersList.get('x-forwarded-proto') || 'https'
    if (host) {
      origin = `${proto}://${host}`
    }
  }

  if (!origin) {
    origin = process.env.NEXT_PUBLIC_APP_URL || 'https://campusdex.com'
  }

  // 3. Request password reset email from Supabase Auth
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/callback?next=/reset-password`,
  })

  if (error) {
    if (error.message.includes('Error sending recovery email') || error.status === 429) {
      return { error: 'Email rate limit reached for now. Please wait 2-3 minutes before trying again.' }
    }
    return { error: error.message }
  }

  return { success: 'Password reset link sent! Please check your email inbox.' }
}

export async function resetPasswordWithSession(formData: FormData) {
  const newPassword = (formData.get('newPassword') as string || '').trim()
  const confirmPassword = (formData.get('confirmPassword') as string || '').trim()

  if (!newPassword || !confirmPassword) {
    return { error: 'Please fill in all password fields.' }
  }

  if (newPassword !== confirmPassword) {
    return { error: 'Passwords do not match.' }
  }

  const passwordError = validatePasswordSecurity(newPassword)
  if (passwordError) {
    return { error: passwordError }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  })

  if (error) {
    return { error: error.message }
  }

  return { success: 'Your password has been successfully reset!' }
}


