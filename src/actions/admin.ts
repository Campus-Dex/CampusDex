'use server'

import { createClient } from '@/lib/supabase/server'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { validatePasswordSecurity } from '@/lib/password-validator'
// Aliased: several functions here use a local `const isAdmin = await verifyAdmin()`.
import { isAdmin as isAdminRole, isSuperAdmin, canManageAdmins } from '@/lib/roles'
import { sanitizeFilterValue } from '@/lib/sanitize'
import { logActivity } from './activity-logs'

async function verifyAdmin() {
  const user = await getSessionUser()
  if (!user) return false
  const role = await getSessionRole()
  return isAdminRole(role)
}

// Returns the caller's actual role (needed to distinguish admin vs superadmin)
async function getCallerRole(): Promise<string | null> {
  const user = await getSessionUser()
  if (!user) return null
  return getSessionRole()
}

export async function getDashboardStats() {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) throw new Error('Unauthorized')

  const supabase = await createClient() as any

  const [users, clubs, events, posts, active] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('clubs').select('id', { count: 'exact', head: true }),
    supabase.from('events').select('id', { count: 'exact', head: true }),
    supabase.from('posts').select('id', { count: 'exact', head: true }),
    // count(distinct user_id) is not expressible in PostgREST — see
    // migrations/174_active_user_counts.sql
    supabase.rpc('active_user_counts'),
  ])

  const activeCounts = active.data?.[0]

  return {
    totalUsers: users.count || 0,
    totalClubs: clubs.count || 0,
    totalEvents: events.count || 0,
    totalPosts: posts.count || 0,
    activeDay: activeCounts?.day || 0,
    activeWeek: activeCounts?.week || 0,
    activeMonth: activeCounts?.month || 0,
  }
}

/**
 * Distinct active users per month (IST) for the Overview chart, from the
 * platform's launch month (June 2026) through the current month —
 * migrations/200_monthly_active_users.sql
 */
export async function getMonthlyActiveUsers(): Promise<{ month: string; users: number }[]> {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return []

  const [y, m] = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-').map(Number)
  const months = (y - 2026) * 12 + (m - 6) + 1

  const supabase = await createClient() as any
  const { data } = await supabase.rpc('monthly_active_users', { months })
  return data || []
}

/** One row per user active in the window, newest activity first. */
export async function fetchActiveUsers(days = 7) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized', users: [] }

  const supabase = await createClient() as any
  const { data, error } = await supabase.rpc('active_users_detail', { days })

  if (error) return { error: error.message, users: [] }
  return { users: data || [] }
}

const USERS_PER_PAGE = 50

/** Role filter groups for the admin user list. 'admins' spans both admin tiers. */
const USER_ROLE_FILTERS: Record<string, string[]> = {
  students: ['student', 'user'],
  faculty: ['faculty'],
  club_leaders: ['club_leader'],
  admins: ['admin', 'superadmin', 'super_admin'],
  librarians: ['librarian'],
}

export async function fetchAllUsers(search?: string, page = 1, roleFilter?: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized', users: [], total: 0 }

  const supabase = await createClient() as any

  const from = (Math.max(1, page) - 1) * USERS_PER_PAGE
  const to = from + USERS_PER_PAGE - 1

  let query = supabase
    .from('profiles')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to)

  // Filtering server-side, not on the fetched page: the list is paginated, so a
  // client-side filter would only ever search the 50 rows already on screen.
  // Accounts that never confirmed their email are hidden everywhere else in the
  // app; this list is the only place they surface, and only when asked for.
  if (roleFilter === 'unverified') {
    query = query.eq('email_confirmed', false)
  } else {
    query = query.eq('email_confirmed', true)
    const roles = roleFilter ? USER_ROLE_FILTERS[roleFilter] : undefined
    if (roles) query = query.in('role', roles)
  }

  if (search) {
    const s = sanitizeFilterValue(search)
    query = query.or(`full_name.ilike.%${s}%,roll_no.ilike.%${s}%,username.ilike.%${s}%,department.ilike.%${s}%,email.ilike.%${s}%`)
  }

  const { data, error, count } = await query
  if (error) return { error: error.message, users: [], total: 0 }

  return { users: data || [], total: count || 0 }
}

export async function updateUserRole(userId: string, role: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const supabase = await createClient() as any
  const callerRole = await getCallerRole()
  
  // Fetch target user's current role
  const { data: targetProfile } = await supabase.from('profiles').select('role').eq('id', userId).single()
  
  // Superadmin users cannot be modified by anyone (including other admins).
  if (isSuperAdmin(targetProfile?.role)) {
    return { error: 'Cannot modify a Super Admin account' }
  }

  // Managing admins (promoting to/from admin, or granting superadmin) is
  // restricted to superadmins.
  const touchesAdminTier = isAdminRole(role) || isAdminRole(targetProfile?.role)
  if (touchesAdminTier && !canManageAdmins(callerRole)) {
    return { error: 'Only a Super Admin can promote or demote administrators' }
  }

  // profiles.role and the primary membership move together or not at all. Two
  // statements from here could half-fail and leave the legacy column and the
  // scoped model disagreeing, which is the drift this replaces.
  const { error } = await supabase.rpc('set_primary_role', {
    p_user_id: userId,
    p_legacy_role: role,
  })
  if (error) return { error: error.message }

  // Staff accounts carry no roll number. Kept separate from the role write on
  // purpose: it is a profile detail, not part of the authorization change.
  if (role === 'admin' || role === 'superadmin' || role === 'faculty' || role === 'librarian') {
    await (supabase.from('profiles') as any).update({ roll_no: null }).eq('id', userId)
  }

  const { data: { user: adminUser } } = await supabase.auth.getUser()
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'admin.role_change',
      entityType: 'profile',
      entityId: userId,
      metadata: { targetUserId: userId },
      before: { role: targetProfile?.role ?? null },
      after: { role },
      description: `Changed user role from ${targetProfile?.role ?? 'unknown'} to ${role}`,
    })
  }
  return { success: true }
}

export async function toggleUserVerified(userId: string, isVerified: boolean, verificationType?: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const supabase = await createClient() as any

  const { data: targetProfile } = await supabase
    .from('profiles')
    .select('is_verified, verification_type')
    .eq('id', userId)
    .single()

  const updateData: any = { is_verified: isVerified }
  if (isVerified && verificationType) {
    updateData.verification_type = verificationType
  } else if (!isVerified) {
    updateData.verification_type = null
  }

  const { error } = await (supabase.from('profiles') as any)
    .update(updateData)
    .eq('id', userId)

  if (error) return { error: error.message }

  const { data: { user: adminUser } } = await supabase.auth.getUser()
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: isVerified ? 'admin.verify' : 'admin.unverify',
      entityType: 'profile',
      entityId: userId,
      metadata: { targetUserId: userId },
      before: {
        is_verified: targetProfile?.is_verified ?? null,
        verification_type: targetProfile?.verification_type ?? null,
      },
      after: { is_verified: isVerified, verification_type: updateData.verification_type ?? null },
      description: isVerified ? `Verified user (${verificationType || 'student'})` : 'Unverified user',
    })
  }
  return { success: true }
}

export async function assignClubLeader(userId: string, clubId: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const supabase = await createClient() as any

  // Verify the target user is not already an admin
  const { data: targetProfile } = await supabase.from('profiles').select('role').eq('id', userId).single()
  if (isAdminRole(targetProfile?.role)) {
    return { error: 'Admins cannot be assigned as club leaders' }
  }

  // Find the current club to see who the old leader is
  const { data: currentClub } = await supabase.from('clubs').select('leader_id').eq('id', clubId).single()
  const oldLeaderId = currentClub?.leader_id

  // 1. Update user role to club_leader
  const { error: roleError } = await (supabase.from('profiles') as any)
    .update({ role: 'club_leader' })
    .eq('id', userId)
  if (roleError) return { error: roleError.message }

  // 2. Update club leader_id
  const { error: clubError } = await (supabase.from('clubs') as any)
    .update({ leader_id: userId })
    .eq('id', clubId)
  if (clubError) return { error: clubError.message }

  // Demote ALL other users who currently have the 'leader' role in this club
  await (supabase.from('club_members') as any)
    .update({ role: 'member' })
    .eq('club_id', clubId)
    .eq('role', 'leader')
    .neq('user_id', userId)

  // 3. Upsert new user into club_members as leader
  const { data: existingMember } = await supabase
    .from('club_members')
    .select('id')
    .eq('club_id', clubId)
    .eq('user_id', userId)
    .single()

  if (existingMember) {
    await (supabase.from('club_members') as any)
      .update({ role: 'leader' })
      .eq('id', existingMember.id)
  } else {
    await supabase
      .from('club_members')
      .insert({ club_id: clubId, user_id: userId, role: 'leader' } as any)
  }

  const { data: { user: adminUser } } = await supabase.auth.getUser()
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'admin.club_leader_assign',
      entityType: 'club',
      entityId: clubId,
      metadata: { targetUserId: userId, previousLeaderId: oldLeaderId ?? null },
      before: { leader_id: oldLeaderId ?? null, role: targetProfile?.role ?? null },
      after: { leader_id: userId, role: 'club_leader' },
      description: 'Assigned a new club leader',
    })
  }

  return { success: true }
}

export async function deleteClubAdmin(clubId: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const supabase = await createClient() as any
  const { data: { user: adminUser } } = await supabase.auth.getUser()
  const { error } = await supabase.from('clubs').delete().eq('id', clubId)
  if (error) return { error: error.message }
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'club.delete',
      entityType: 'club',
      entityId: clubId,
      description: 'Admin deleted a club',
    })
  }
  return { success: true }
}

export async function updateClubNameAdmin(clubId: string, newName: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const trimmedName = newName.trim()
  if (!trimmedName) {
    return { error: 'Club name cannot be empty' }
  }

  const supabase = await createClient() as any
  const { data: { user: adminUser } } = await supabase.auth.getUser()

  const { data: club } = await supabase.from('clubs').select('name').eq('id', clubId).single()

  const { error } = await supabase.from('clubs').update({ name: trimmedName }).eq('id', clubId)
  if (error) return { error: error.message }

  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'club.update_name',
      entityType: 'club',
      entityId: clubId,
      metadata: { previousName: club?.name, newName: trimmedName },
      before: { name: club?.name },
      after: { name: trimmedName },
      description: `Admin updated club name from "${club?.name || ''}" to "${trimmedName}"`,
    })
  }
  return { success: true }
}

export async function deleteEventAdmin(eventId: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const supabase = await createClient() as any
  const { data: { user: adminUser } } = await supabase.auth.getUser()
  const { error } = await supabase.from('events').delete().eq('id', eventId)
  if (error) return { error: error.message }
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'event.delete',
      entityType: 'event',
      entityId: eventId,
      description: 'Admin deleted an event',
    })
  }
  return { success: true }
}

export async function updateUserDesignation(userId: string, designation: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const supabase = await createClient() as any
  const { error } = await supabase
    .from('profiles')
    .update({ designation })
    .eq('id', userId)

  if (error) return { error: error.message }
  const { data: { user: adminUser } } = await supabase.auth.getUser()
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'admin.designation',
      entityType: 'profile',
      entityId: userId,
      metadata: { designation },
      description: `Updated faculty designation to ${designation}`,
    })
  }
  return { success: true }
}

/**
 * Tick / untick a faculty grant. RLS on `events` / `event_banners` reads the
 * same columns, so unticking revokes the ability, not just the button.
 */
export async function updateFacultyGrant(
  userId: string,
  grant: 'can_create_events' | 'can_create_banners',
  enabled: boolean
) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }
  if (grant !== 'can_create_events' && grant !== 'can_create_banners') {
    return { error: 'Unknown grant' }
  }

  const supabase = await createClient() as any

  const { data: target } = await supabase.from('profiles').select('role').eq('id', userId).single()
  if (target?.role !== 'faculty') {
    return { error: 'Grants apply to faculty accounts only' }
  }

  const { error } = await supabase.from('profiles').update({ [grant]: enabled }).eq('id', userId)
  if (error) return { error: error.message }

  const adminUser = await getSessionUser()
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: enabled ? 'admin.grant' : 'admin.revoke',
      entityType: 'profile',
      entityId: userId,
      metadata: { grant, enabled },
      description: `${enabled ? 'Granted' : 'Revoked'} ${grant === 'can_create_events' ? 'event' : 'banner'} creation`,
    })
  }

  return { success: true }
}

export async function adminChangeUserEmail(userId: string, newEmail: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const email = (newEmail || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'Please enter a valid email address.' }
  }

  // Rewriting an email with no confirmation needs the admin API (service role).
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on the server, so emails cannot be changed here.' }
  }

  const supabase = await createClient() as any

  const { data: targetProfile } = await supabase
    .from('profiles').select('email, role').eq('id', userId).single()

  if (isSuperAdmin(targetProfile?.role)) {
    return { error: 'Cannot modify a Super Admin account' }
  }

  if (targetProfile?.email?.toLowerCase() === email) {
    return { error: 'That is already this user\'s email address.' }
  }

  const { data: taken } = await supabase
    .from('profiles').select('id').ilike('email', email).maybeSingle()
  if (taken) return { error: 'This email is already registered with another account.' }

  const service = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  // email_confirm marks the new address as already verified, so no confirmation
  // link is sent and the user can sign in with it immediately.
  const { error } = await service.auth.admin.updateUserById(userId, {
    email,
    email_confirm: true,
  })

  if (error) {
    if (/already been registered|already registered|already exists/i.test(error.message)) {
      return { error: 'This email is already registered.' }
    }
    return { error: error.message }
  }

  // The signup trigger only fills profiles.email on INSERT, so the profile row
  // has to be updated separately or every email lookup keeps hitting the old one.
  const { error: profileError } = await service
    .from('profiles')
    .update({ email })
    .eq('id', userId)

  if (profileError) return { error: `Auth email changed, but the profile row failed to update: ${profileError.message}` }

  const caller = await getSessionUser()
  if (caller) {
    logActivity({
      userId: caller.id,
      action: 'admin.email_change',
      entityType: 'profile',
      entityId: userId,
      metadata: { targetUserId: userId },
      before: { email: targetProfile?.email ?? null },
      after: { email },
      description: `Changed user email from ${targetProfile?.email ?? 'unknown'} to ${email} (no verification)`,
    })
  }

  return { success: true, email }
}

/**
 * Sets a user's password directly and hands the admin the new credentials.
 *
 * The self-serve reset emails a link, which dead-ends for anyone who opens it
 * in a different browser than the one that requested it (the PKCE verifier
 * cookie is not there). This is the manual way back in for those users.
 */
/**
 * Roll number and batch lock themselves the moment a student saves them once
 * (roll_no_updated / batch_updated in updateProfile), which makes a typo
 * permanent for that account. This is the admin override for those two fields;
 * it deliberately ignores the lock flags rather than clearing them, so an admin
 * correction does not hand the student a fresh self-serve edit.
 */
export async function adminUpdateStudentDetails(
  userId: string,
  updates: { roll_no?: string; batch?: string }
) {
  const isAdminCaller = await verifyAdmin()
  if (!isAdminCaller) return { error: 'Unauthorized' }

  const supabase = await createClient() as any

  const { data: target } = await supabase
    .from('profiles').select('roll_no, batch, role').eq('id', userId).single()

  if (!target) return { error: 'User not found' }
  if (isSuperAdmin(target.role)) return { error: 'Cannot modify a Super Admin account' }

  const patch: any = {}

  if (updates.roll_no !== undefined) {
    const rollNo = updates.roll_no.trim()
    if (!rollNo) return { error: 'Roll number cannot be empty.' }
    if (rollNo !== target.roll_no) patch.roll_no = rollNo
  }

  if (updates.batch !== undefined) {
    const batch = updates.batch.trim()
    if (!batch) return { error: 'Batch cannot be empty.' }
    if (batch !== target.batch) patch.batch = batch
  }

  if (Object.keys(patch).length === 0) return { error: 'Nothing to change.' }

  const { error } = await (supabase.from('profiles') as any)
    .update(patch)
    .eq('id', userId)

  if (error) {
    // profiles.roll_no carries a UNIQUE constraint (profiles_roll_no_key).
    if (error.code === '23505') {
      return { error: `Roll number "${patch.roll_no}" already belongs to another student.` }
    }
    return { error: error.message }
  }

  const { data: { user: adminUser } } = await supabase.auth.getUser()
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'admin.student_details_change',
      entityType: 'profile',
      entityId: userId,
      metadata: { targetUserId: userId, fields: Object.keys(patch) },
      before: { roll_no: target.roll_no ?? null, batch: target.batch ?? null },
      after: patch,
      description: `Changed ${Object.keys(patch).join(' and ')} for a student`,
    })
  }

  return { success: true, ...patch }
}

export async function adminResetUserPassword(userId: string, newPassword: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const passwordError = validatePasswordSecurity(newPassword)
  if (passwordError) return { error: passwordError }

  // Writing a password without the user's current one needs the admin API.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on the server, so passwords cannot be reset here.' }
  }

  const supabase = await createClient() as any

  const { data: targetProfile } = await supabase
    .from('profiles').select('email, role').eq('id', userId).single()

  if (!targetProfile) return { error: 'That user no longer exists.' }
  if (isSuperAdmin(targetProfile.role)) {
    return { error: 'Cannot modify a Super Admin account' }
  }

  const service = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  const { error } = await service.auth.admin.updateUserById(userId, {
    password: newPassword,
    // An unconfirmed account is locked out even with the right password, and
    // these resets exist precisely because the email never reached them.
    email_confirm: true,
  })

  if (error) return { error: error.message }

  const caller = await getSessionUser()
  if (caller) {
    logActivity({
      userId: caller.id,
      action: 'admin.password_reset',
      entityType: 'profile',
      entityId: userId,
      metadata: { targetUserId: userId, targetEmail: targetProfile.email },
      description: `Reset the password for ${targetProfile.email ?? 'unknown'}`,
    })
  }

  return { success: true, email: targetProfile.email as string | null }
}

export interface Breakdown { label: string; count: number }
export interface InstitutionAnalytics {
  institution: string
  totalUsers: number
  totalStudents: number
  totalFaculty: number
  byDepartment: Breakdown[]
  byYear: Breakdown[]
  byBatch: Breakdown[]
}

/**
 * Institution overview for the admin: how the campus's users break down by
 * department and by year / batch. Computed from the legacy `profiles` graph
 * (department, year, batch_id) which is where this data actually lives.
 */
export async function getInstitutionAnalytics(): Promise<{ data?: InstitutionAnalytics; error?: string }> {
  const supabase = await createClient() as any
  const user = await getSessionUser()
  if (!user) return { error: 'Unauthorized' }

  const { data: caller } = await supabase.from('profiles').select('role, college').eq('id', user.id).single()
  // Admins and superadmins only.
  if (!isAdminRole(caller?.role)) {
    return { error: 'Unauthorized' }
  }

  const [{ data: profiles }, { data: batches }, { data: tenant }] = await Promise.all([
    supabase.from('profiles').select('role, department, year, batch_id, batch'),
    supabase.from('student_batches').select('id, name'),
    // The college the admin is working for lives in the tenant graph, not on the legacy profile.
    supabase.schema('app').from('users').select('organization:organizations(name)').eq('id', user.id).maybeSingle(),
  ])

  const batchName = new Map<string, string>((batches || []).map((b: any) => [b.id, b.name]))

  const byDept: Record<string, number> = {}
  const byYear: Record<string, number> = {}
  const byBatch: Record<string, number> = {}
  let totalUsers = 0, totalStudents = 0, totalFaculty = 0

  for (const p of (profiles || []) as any[]) {
    totalUsers++
    const isStudent = !isAdminRole(p.role) && p.role !== 'faculty'
    if (p.role === 'faculty') totalFaculty++
    else if (isStudent) totalStudents++

    if (isStudent) {
      const dept = p.department || 'Unassigned'
      byDept[dept] = (byDept[dept] || 0) + 1
      const yr = p.year ? `Year ${p.year}` : 'Unassigned'
      byYear[yr] = (byYear[yr] || 0) + 1
      const batch = p.batch || (p.batch_id ? (batchName.get(p.batch_id) || 'Unknown batch') : 'No batch')
      byBatch[batch] = (byBatch[batch] || 0) + 1
    }
  }

  const toArr = (o: Record<string, number>): Breakdown[] =>
    Object.entries(o).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)

  return {
    data: {
      institution: tenant?.organization?.name || caller?.college || 'Your Campus',
      totalUsers,
      totalStudents,
      totalFaculty,
      byDepartment: toArr(byDept),
      byYear: toArr(byYear).sort((a, b) => a.label.localeCompare(b.label)),
      byBatch: toArr(byBatch),
    },
  }
}

/**
 * Creates a fully-active account without sending any email.
 *
 * The self-serve portal signup requires an emailed OTP, which is capped by the
 * transactional-email quota. This is the manual escape hatch for when that quota
 * is exhausted or a student simply cannot receive mail: an admin sets the
 * password directly and hands over the credentials.
 *
 * Deliberately limited to student/faculty. Granting admin stays in
 * `updateUserRole`, which is superadmin-gated.
 */
export async function adminCreateUser(formData: FormData) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const email = String(formData.get('email') || '').trim().toLowerCase()
  const password = String(formData.get('password') || '')
  const fullName = String(formData.get('fullName') || '').trim()
  const username = String(formData.get('username') || '').trim().toLowerCase()
  const mobileNumber = String(formData.get('mobileNumber') || '').trim()
  const department = String(formData.get('department') || '').trim()
  const role = String(formData.get('role') || 'student') === 'faculty' ? 'faculty' : 'student'

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Please enter a valid email address.' }
  if (!fullName) return { error: 'Please enter the full name.' }
  if (!username) return { error: 'Please enter a username.' }
  if (!/^[a-z0-9_.]+$/.test(username)) {
    return { error: 'Username can only contain lowercase letters, numbers, underscores, and periods.' }
  }
  const passwordError = validatePasswordSecurity(password)
  if (passwordError) return { error: passwordError }
  if (mobileNumber && !/^\d{10}$/.test(mobileNumber)) {
    return { error: 'Mobile number must be exactly 10 digits.' }
  }

  // Creating a confirmed user requires the admin API, which only the service role can call.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on the server, so accounts cannot be created here.' }
  }

  const supabase = await createClient() as any
  const { data: takenUsername } = await supabase
    .from('profiles').select('id').eq('username', username).maybeSingle()
  if (takenUsername) return { error: 'This username is already taken. Please choose another one.' }

  const service = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    // Skips the verification email entirely — the whole point of this screen.
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      username,
      role,
      mobile_number: mobileNumber || undefined,
      department: department || undefined,
    },
  })

  if (error) {
    if (/already been registered|already registered|already exists/i.test(error.message)) {
      return { error: 'This email is already registered.' }
    }
    return { error: error.message }
  }

  const caller = await getSessionUser()
  if (caller && data.user) {
    logActivity({
      userId: caller.id,
      action: 'admin.user_create',
      entityType: 'profile',
      entityId: data.user.id,
      metadata: { email, role },
      description: `Manually created ${role} account for ${email}`,
    })
  }

  return { success: true, email }
}

/**
 * Permanently deletes a user's account. `profiles` cascades off `auth.users`,
 * so removing the auth user takes the whole graph with it.
 *
 * Guards, in order: only admins; never a superadmin; never yourself; and only
 * a superadmin may delete another administrator.
 */
export async function adminDeleteUser(userId: string) {
  const callerRole = await getCallerRole()
  if (!isAdminRole(callerRole)) return { error: 'Unauthorized' }

  const caller = await getSessionUser()
  if (!caller) return { error: 'Unauthorized' }
  if (caller.id === userId) return { error: 'You cannot delete your own account here.' }

  // Deleting an auth user requires the admin API.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on the server, so accounts cannot be deleted here.' }
  }

  const supabase = await createClient() as any
  const { data: target } = await supabase
    .from('profiles').select('email, full_name, role').eq('id', userId).single()

  if (!target) return { error: 'That user no longer exists.' }
  if (isSuperAdmin(target.role)) return { error: 'Cannot delete a Super Admin account' }
  if (isAdminRole(target.role) && !canManageAdmins(callerRole)) {
    return { error: 'Only a Super Admin can delete an administrator account' }
  }

  const service = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  const { error } = await service.auth.admin.deleteUser(userId)
  if (error) return { error: error.message }

  logActivity({
    userId: caller.id,
    action: 'admin.user_delete',
    entityType: 'profile',
    entityId: userId,
    metadata: { targetUserId: userId, email: target.email, role: target.role },
    before: { email: target.email, full_name: target.full_name, role: target.role },
    description: `Permanently deleted the account for ${target.email ?? target.full_name ?? userId}`,
  })

  return { success: true }
}

// ---------------------------------------------------------------------------
// Scoped roles (public.memberships)
// ---------------------------------------------------------------------------

/**
 * The scoped-role tables — org_units, app_roles, memberships — arrived in
 * migrations 195/196 and are not in the generated Database types yet.
 *
 * One cast, explained once, instead of the same `as any` repeated in five
 * functions. Regenerate the Supabase types once 196 is applied and this whole
 * helper goes away.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RbacDb = any
const rbacClient = async (): Promise<RbacDb> => createClient()

/**
 * The org unit tree, flattened for a picker.
 *
 * `depth` lets the UI indent without walking parents itself. The tree is tiny
 * (an institution, its departments, their sections), so one read beats any
 * cleverness.
 */
export async function fetchOrgUnits() {
  if (!(await verifyAdmin())) return { error: 'Unauthorized', units: [] }

  const supabase = await rbacClient()
  const { data, error } = await supabase
    .from('org_units')
    .select('id, parent_id, kind, name')
    .eq('is_active', true)
    .order('kind')
    .order('name')
  if (error) return { error: error.message, units: [] }

  const rows = (data || []) as { id: string; parent_id: string | null; kind: string; name: string }[]
  const parentOf = new Map(rows.map(r => [r.id, r.parent_id]))
  const depthOf = (id: string) => {
    let d = 0
    const seen = new Set<string>()
    let cur = parentOf.get(id) ?? null
    while (cur && !seen.has(cur)) { seen.add(cur); d++; cur = parentOf.get(cur) ?? null }
    return d
  }
  return { units: rows.map(r => ({ ...r, depth: depthOf(r.id) })) }
}

/** Every persona that can be granted, straight from the catalog table. */
export async function fetchGrantableRoles() {
  if (!(await verifyAdmin())) return { error: 'Unauthorized', roles: [] }

  const supabase = await rbacClient()
  const { data, error } = await supabase
    .from('app_roles')
    .select('role, label, description')
    .eq('is_active', true)
    .order('label')
  if (error) return { error: error.message, roles: [] }
  return { roles: (data || []) as { role: string; label: string; description: string | null }[] }
}

/** A user's scoped grants, with the unit each one reaches. */
export async function fetchUserMemberships(userId: string) {
  if (!(await verifyAdmin())) return { error: 'Unauthorized', memberships: [] }

  const supabase = await rbacClient()
  const { data, error } = await supabase
    .from('memberships')
    .select('id, role, org_unit_id, is_primary, granted_at, revoked_at, revoke_reason, org_units(name), app_roles(label)')
    .eq('user_id', userId)
    .order('revoked_at', { ascending: true, nullsFirst: true })
    .order('is_primary', { ascending: false })
    .order('granted_at')
  if (error) return { error: error.message, memberships: [] }

  type Row = {
    id: string
    role: string
    is_primary: boolean
    revoked_at: string | null
    revoke_reason: string | null
    org_units: { name: string } | null
    app_roles: { label: string } | null
  }

  // Retired grants come back too. They are history, not clutter: "was HOD of
  // DCS until March" is the question soft revoke exists to be able to answer.
  return {
    memberships: ((data || []) as Row[]).map(m => ({
      id: m.id,
      role: m.role,
      label: m.app_roles?.label ?? m.role,
      orgUnitName: m.org_units?.name ?? null,
      isPrimary: Boolean(m.is_primary),
      revokedAt: m.revoked_at,
      revokeReason: m.revoke_reason,
    })),
  }
}

/**
 * Grant a persona, optionally scoped to an org unit.
 *
 * This call IS the model's point: "HOD of Computer Science" is a row, not a new
 * role string and not a deploy. A null unit means institution-wide.
 */
export async function grantMembership(userId: string, role: string, orgUnitId: string | null) {
  if (!(await verifyAdmin())) return { error: 'Unauthorized' }
  if (!role?.trim()) return { error: 'Pick a role to grant.' }

  // Only a superadmin hands out platform or institution authority. Same rule
  // updateUserRole enforces, applied here so the scoped path cannot be used to
  // walk around it.
  if ((role === 'super_admin' || role === 'institution_admin')
      && !canManageAdmins(await getCallerRole())) {
    return { error: 'Only a Super Admin can grant administrator roles' }
  }

  const supabase = await rbacClient()
  const caller = await getSessionUser()

  const { error } = await supabase.from('memberships').insert({
    user_id: userId,
    role,
    org_unit_id: orgUnitId,
    granted_by: caller?.id ?? null,
    is_primary: false,
  })
  // The unique index firing means "already granted at this scope", which is a
  // sentence, not a stack trace.
  if (error) {
    return { error: error.code === '23505' ? 'They already hold that role here.' : error.message }
  }

  if (caller) {
    logActivity({
      userId: caller.id,
      action: 'admin.membership_grant',
      entityType: 'profile',
      entityId: userId,
      after: { role, org_unit_id: orgUnitId },
      description: `Granted ${role}${orgUnitId ? ' (scoped)' : ' (institution-wide)'}`,
    })
  }
  return { success: true }
}

/**
 * Revoke a scoped grant.
 *
 * Refuses the primary membership: that row mirrors profiles.role, so deleting
 * it here would recreate exactly the drift set_primary_role() exists to stop.
 * The role dropdown is the way to change that one.
 */
export async function revokeMembership(membershipId: string, reason?: string) {
  if (!(await verifyAdmin())) return { error: 'Unauthorized' }

  const supabase = await rbacClient()
  const { data: row } = await supabase
    .from('memberships')
    .select('id, user_id, role, org_unit_id, is_primary, revoked_at')
    .eq('id', membershipId)
    .maybeSingle()
  if (!row) return { error: 'That grant no longer exists.' }
  if (row.revoked_at) return { error: 'That role has already been ended.' }
  if (row.is_primary) {
    return { error: 'That is their main role — change it with the role dropdown instead.' }
  }
  if ((row.role === 'super_admin' || row.role === 'institution_admin')
      && !canManageAdmins(await getCallerRole())) {
    return { error: 'Only a Super Admin can revoke administrator roles' }
  }

  // Retired, not deleted. Access stops now; the fact that they held the role
  // survives, which is the whole point — a departed faculty member's history
  // has to stay readable. The partial unique indexes only cover live rows, so
  // the same role can be granted again later.
  const caller0 = await getSessionUser()
  const { error } = await supabase
    .from('memberships')
    .update({
      revoked_at: new Date().toISOString(),
      revoked_by: caller0?.id ?? null,
      revoke_reason: reason?.trim() || null,
    })
    .eq('id', membershipId)
  if (error) return { error: error.message }

  const caller = await getSessionUser()
  if (caller) {
    logActivity({
      userId: caller.id,
      action: 'admin.membership_revoke',
      entityType: 'profile',
      entityId: row.user_id as string,
      before: { role: row.role, org_unit_id: row.org_unit_id },
      after: { revoked: true, reason: reason?.trim() || null },
      description: `Ended ${row.role}${reason?.trim() ? `: ${reason.trim()}` : ''}`,
    })
  }
  return { success: true }
}
