'use server'

import { createClient } from '@/lib/supabase/server'
// Aliased: several functions here use a local `const isAdmin = await verifyAdmin()`.
import { isAdmin as isAdminRole, isSuperAdmin, canManageAdmins } from '@/lib/roles'
import { sanitizeFilterValue } from '@/lib/sanitize'
import { logActivity } from './activity-logs'

async function verifyAdmin() {
  const supabase = await createClient() as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  return isAdminRole(profile?.role)
}

// Returns the caller's actual role (needed to distinguish admin vs superadmin)
async function getCallerRole(): Promise<string | null> {
  const supabase = await createClient() as any
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  return profile?.role || null
}

export async function getDashboardStats() {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) throw new Error('Unauthorized')

  const supabase = await createClient() as any

  const [users, clubs, events, posts] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('clubs').select('id', { count: 'exact', head: true }),
    supabase.from('events').select('id', { count: 'exact', head: true }),
    supabase.from('posts').select('id', { count: 'exact', head: true }),
  ])

  return {
    totalUsers: users.count || 0,
    totalClubs: clubs.count || 0,
    totalEvents: events.count || 0,
    totalPosts: posts.count || 0,
  }
}

export async function fetchAllUsers(search?: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized', users: [] }

  const supabase = await createClient() as any

  let query = supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50)

  if (search) {
    const s = sanitizeFilterValue(search)
    query = query.or(`full_name.ilike.%${s}%,roll_no.ilike.%${s}%,department.ilike.%${s}%`)
  }

  const { data, error } = await query
  if (error) return { error: error.message, users: [] }
  
  // Hide superadmin users from the user list completely
  const filteredUsers = (data || []).filter((u: any) => !isSuperAdmin(u.role))
  
  return { users: filteredUsers }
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

  const updates: any = { role }
  if (role === 'admin' || role === 'superadmin' || role === 'faculty') {
    updates.roll_no = null
  }

  const { error } = await (supabase.from('profiles') as any)
    .update(updates)
    .eq('id', userId)

  if (error) return { error: error.message }

  const { data: { user: adminUser } } = await supabase.auth.getUser()
  if (adminUser) {
    logActivity({
      userId: adminUser.id,
      action: 'admin.role_change',
      entityType: 'profile',
      entityId: userId,
      metadata: { newRole: role },
      description: `Changed user role to ${role}`,
    })
  }
  return { success: true }
}

export async function toggleUserVerified(userId: string, isVerified: boolean, verificationType?: string) {
  const isAdmin = await verifyAdmin()
  if (!isAdmin) return { error: 'Unauthorized' }

  const supabase = await createClient() as any
  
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
      metadata: { isVerified, verificationType },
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
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Unauthorized' }

  const { data: caller } = await supabase.from('profiles').select('role, college').eq('id', user.id).single()
  // Admins and superadmins only.
  if (!isAdminRole(caller?.role)) {
    return { error: 'Unauthorized' }
  }

  const [{ data: profiles }, { data: batches }] = await Promise.all([
    supabase.from('profiles').select('role, department, year, batch_id, batch'),
    supabase.from('student_batches').select('id, name'),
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
      institution: caller?.college || 'Your Campus',
      totalUsers,
      totalStudents,
      totalFaculty,
      byDepartment: toArr(byDept),
      byYear: toArr(byYear).sort((a, b) => a.label.localeCompare(b.label)),
      byBatch: toArr(byBatch),
    },
  }
}
