'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { logActivity, logView } from './activity-logs'
import { isStaff } from '@/lib/roles'

export async function updateProfile(formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const full_name = formData.get('full_name') as string
  const bio = formData.get('bio') as string
  const department = formData.get('department') as string
  const designation = formData.get('designation') as string
  const college = formData.get('college') as string
  const course = formData.get('course') as string
  const domain = formData.get('domain') as string
  const phone = formData.get('phone') as string | null
  const email = formData.get('email') as string | null
  const year = parseInt(formData.get('year') as string) || null
  const semester = parseInt(formData.get('semester') as string) || null
  // The forms cap these with min/max, which is client-side only.
  if (year !== null && (year < 1 || year > 4)) return { error: 'Year must be between 1 and 4.' }
  if (semester !== null && (semester < 1 || semester > 8)) return { error: 'Semester must be between 1 and 8.' }
  const skillsStr = formData.get('skills') as string
  const skills = skillsStr ? skillsStr.split(',').map(s => s.trim()).filter(Boolean) : []
  const instagram_url = formData.get('instagram_url') as string | null
  const linkedin_url = formData.get('linkedin_url') as string | null
  const github_url = formData.get('github_url') as string | null
  
  const roll_no = formData.get('roll_no') as string
  const batch = formData.get('batch') as string | null
  const username = formData.get('username') as string | null
  
  // First, get the current profile to check if roll_no_updated and batch_updated are true.
  // Selecting the whole row also gives the activity log a real before/after diff.
  const { data: currentProfile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  
  const updates: any = { 
    full_name, bio, department, designation, course, year, semester, skills,
    instagram_url, linkedin_url, github_url,
    updated_at: new Date().toISOString() 
  }

  // Only update username if provided (and maybe trim/lowercase it)
  if (username !== null) {
    updates.username = username.trim().toLowerCase() || null
  }
  
  // Only update roll_no if they haven't updated it yet
  if (roll_no && currentProfile && !currentProfile.roll_no_updated && roll_no !== currentProfile.roll_no) {
    updates.roll_no = roll_no
    updates.roll_no_updated = true
  }

  // Only update batch if they haven't updated it yet
  if (batch && currentProfile && !currentProfile.batch_updated && batch !== currentProfile.batch) {
    const cleanBatch = batch.trim()
    if (!/^\d{4}-\d{4}$/.test(cleanBatch)) {
      return { error: 'Batch must be in YYYY-YYYY format (e.g. 2026-2030).' }
    }
    updates.batch = cleanBatch
    updates.batch_updated = true
  }

  // Only update college if they haven't updated it yet
  if (college && currentProfile && !currentProfile.college_updated && college !== currentProfile.college) {
    updates.college = college
    updates.college_updated = true
  }

  // Only update domain if they haven't updated it yet
  if (domain && currentProfile && !currentProfile.domain_updated && domain !== currentProfile.domain) {
    updates.domain = domain.trim()
    updates.domain_updated = true
  }

  const { data, error } = await (supabase.from('profiles') as any)
    .update(updates)
    .eq('id', user.id)
    .select()
    .single()

  if (error) {
    // Check for unique constraint violation (Postgres error code 23505)
    if (error.code === '23505' && error.message.includes('profiles_username_key')) {
      return { error: 'This username is already taken. Please choose another one.' }
    }
    return { error: error.message }
  }

  // `updated_at` changes on every save and would drown the real diff
  const { updated_at, ...changedFields } = updates

  logActivity({
    userId: user.id,
    action: 'profile.update',
    entityType: 'profile',
    entityId: user.id,
    before: currentProfile as any,
    after: changedFields,
    description: 'Updated profile settings',
  })

  return { data }
}

/**
 * Mobile number is set at signup and was read-only on the profile form. This is
 * the self-serve change. Format and uniqueness mirror the signup checks in
 * portal.ts so a number edited here still satisfies what registration enforces.
 */
export async function updatePhone(phone: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const next = (phone || '').trim()
  if (!/^\d{10}$/.test(next)) {
    return { error: 'Enter a valid 10-digit mobile number.' }
  }

  const { data: current } = await supabase
    .from('profiles').select('phone').eq('id', user.id).single()

  if ((current as any)?.phone === next) return { error: 'That is already your mobile number.' }

  // profiles.phone has no unique constraint, so the collision check is here -
  // same as signup does.
  const { data: taken } = await supabase
    .from('profiles').select('id').eq('phone', next).neq('id', user.id).maybeSingle()
  if (taken) return { error: 'This mobile number is already registered with another account.' }

  const { error } = await (supabase.from('profiles') as any)
    .update({ phone: next, updated_at: new Date().toISOString() })
    .eq('id', user.id)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'profile.phone_change',
    entityType: 'profile',
    entityId: user.id,
    before: { phone: (current as any)?.phone ?? null },
    after: { phone: next },
    description: 'Changed mobile number',
  })

  return { success: true, phone: next }
}

export async function uploadAvatar(formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const file = formData.get('avatar') as File
  if (!file) return { error: 'No file provided' }

  // Get current profile to find old file ID for cleanup
  const { data: currentProfile } = await supabase
    .from('profiles')
    .select('avatar_file_id')
    .eq('id', user.id)
    .single()

  const { uploadToImageKit } = await import('./imagekit-actions')
  const result = await uploadToImageKit(file, 'profiles', `${user.id}-avatar`)

  if (result.error) {
    console.error('Avatar upload error:', result.error)
    return { error: result.error }
  }

  const { error: updateError } = await (supabase.from('profiles') as any)
    .update({
      avatar_url: result.data!.url,
      avatar_file_id: result.data!.fileId,
    })
    .eq('id', user.id)

  if (updateError) return { error: updateError.message }

  // Clean up old avatar from ImageKit (fire-and-forget)
  if (currentProfile?.avatar_file_id) {
    const { deleteImageKitFile } = await import('./imagekit-actions')
    deleteImageKitFile(currentProfile.avatar_file_id).catch(console.error)
  }

  logActivity({
    userId: user.id,
    action: 'profile.avatar_change',
    entityType: 'profile',
    entityId: user.id,
    metadata: { fileName: file.name, size: file.size },
    before: { avatar_file_id: currentProfile?.avatar_file_id ?? null },
    after: { avatar_file_id: result.data!.fileId },
    description: 'Changed profile photo',
  })

  return { url: result.data!.url }
}

export async function fetchProfile(roll_no: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('roll_no', roll_no)
    .single()

  if (error) return { error: error.message }

  // Only log viewing someone else's profile — self-views are noise
  const viewer = await getSessionUser()
  if (viewer && (data as any)?.id !== viewer.id) {
    logView({
      userId: viewer.id,
      action: 'profile.view',
      entityId: (data as any)?.id,
      metadata: { roll_no, viewedName: (data as any)?.full_name ?? null },
      description: `Viewed ${(data as any)?.full_name || roll_no}'s profile`,
    })
  }

  return { profile: data }
}

export async function fetchUserBadges(userId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('user_badges')
    .select('*, badges(*)')
    .eq('user_id', userId)

  if (error) return { error: error.message, badges: [] }
  return { badges: data || [] }
}

export async function fetchUserStats(userId: string) {
  const supabase = await createClient()

  const [posts, clubs, events] = await Promise.all([
    supabase.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', userId),
    supabase.from('club_members').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('event_registrations').select('id', { count: 'exact', head: true }).eq('user_id', userId),
  ])

  return {
    postsCount: posts.count || 0,
    clubsCount: clubs.count || 0,
    eventsCount: events.count || 0,
  }
}

/**
 * A user's private activity log — XP, Campus Coin and event-registration
 * history.
 *
 * Owner-only. RLS already restricts `xp_transactions` and `coin_transactions`
 * to the caller's own rows, but `event_registrations` is readable by anyone
 * (`FOR SELECT USING (true)`, needed for attendee lists), so without this check
 * passing someone else's id would return their event history. Hiding the tab in
 * the UI is not sufficient — a server action is a callable endpoint.
 */
export async function fetchUserActivity(userId: string) {
  const supabase = await createClient()

  const user = await getSessionUser()
  if (!user || user.id !== userId) return { activities: [] }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
  const userIsStaff = isStaff(profile?.role)

  const [xpTx, coinTx, eventRegs] = await Promise.all([
    userIsStaff
      ? Promise.resolve({ data: [] })
      : supabase
          .from('xp_transactions')
          .select('id, amount, reason, source_type, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(20),
    supabase
      .from('coin_transactions')
      .select('id, amount, reason, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
    supabase
      .from('event_registrations')
      .select('created_at, events(id, title, start_date, location)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  const activities: any[] = []

  if (!userIsStaff && xpTx.data) {
    xpTx.data.forEach((tx: any) => {
      activities.push({
        id: tx.id,
        type: 'xp',
        amount: tx.amount,
        title: tx.reason,
        sourceType: tx.source_type,
        date: tx.created_at,
      })
    })
  }

  if (coinTx.data) {
    coinTx.data.forEach((tx: any) => {
      activities.push({
        id: tx.id,
        type: 'cc',
        amount: tx.amount,
        title: tx.reason,
        date: tx.created_at,
      })
    })
  }

  if (eventRegs.data) {
    eventRegs.data.forEach((reg: any) => {
      if (reg.events) {
        const event = Array.isArray(reg.events) ? reg.events[0] : reg.events
        if (event) {
          activities.push({
            id: event.id + '-reg',
            type: 'event',
            title: `Registered for event: ${event.title}`,
            eventTitle: event.title,
            eventId: event.id,
            startDate: event.start_date,
            location: event.location,
            date: reg.created_at,
          })
        }
      }
    })
  }

  activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  return { activities: activities.slice(0, 30) }
}
