'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionProfile } from '@/lib/auth'
import { isAdmin } from '@/lib/roles'
import { XP_REWARDS } from '@/lib/constants'
import { awardXP, awardCC } from './gamification'
import { logActivity, logView } from './activity-logs'

export async function fetchClubs(search?: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  let query = supabase
    .from('clubs')
    .select('*, profiles!clubs_leader_id_fkey(*)')
    .order('display_order', { ascending: true, nullsFirst: false })
    .order('member_count', { ascending: false })

  if (search) {
    query = query.ilike('name', `%${search}%`)
  }

  let { data, error } = await query

  // Fallback if display_order column does not exist in DB schema yet
  if (error) {
    let fallbackQuery = supabase
      .from('clubs')
      .select('*, profiles!clubs_leader_id_fkey(*)')
      .order('member_count', { ascending: false })

    if (search) {
      fallbackQuery = fallbackQuery.ilike('name', `%${search}%`)
    }

    const fallbackRes = await fallbackQuery
    data = fallbackRes.data
  }

  // Sort by display_order if present (> 0)
  if (data && data.length > 0) {
    data.sort((a: any, b: any) => {
      const orderA = (a.display_order && a.display_order > 0) ? a.display_order : 999999
      const orderB = (b.display_order && b.display_order > 0) ? b.display_order : 999999
      if (orderA !== orderB) return orderA - orderB
      return (b.member_count || 0) - (a.member_count || 0)
    })
  }

  let joinedClubIds: string[] = []
  if (user) {
    const { data: memberships } = await supabase
      .from('club_members')
      .select('club_id')
      .eq('user_id', user.id)
    if (memberships) {
      joinedClubIds = memberships.map(m => m.club_id)
    }
  }

  return { clubs: data || [], joinedClubIds }
}

export async function fetchClub(clubId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: club, error } = await supabase
    .from('clubs')
    .select('*, profiles!clubs_leader_id_fkey(*)')
    .eq('id', clubId)
    .single()

  if (error) return { error: error.message }

  if (user) {
    logView({
      userId: user.id,
      action: 'club.view',
      entityId: clubId,
      metadata: { name: (club as any)?.name ?? null },
      description: `Viewed club "${(club as any)?.name || clubId}"`,
    })
  }

  // Check membership
  let isMember = false
  let userClubRole: string | null = null
  if (user) {
    const { data: membership } = await supabase
      .from('club_members')
      .select('id, role')
      .eq('club_id', clubId)
      .eq('user_id', user.id)
      .single()
    isMember = !!membership
    userClubRole = membership?.role || null
  }

  // Fetch members
  const { data: members } = await supabase
    .from('club_members')
    .select('*, profiles(*)')
    .eq('club_id', clubId)
    .order('joined_at', { ascending: true })
    .limit(20)

  // Fetch club events
  const { data: events } = await supabase
    .from('events')
    .select('*')
    .eq('club_id', clubId)
    .order('start_date', { ascending: false })
    .limit(5)

  // Check application status
  let applicationStatus = null
  if (user && !isMember) {
    const { data: app } = await supabase
      .from('club_applications')
      .select('status')
      .eq('club_id', clubId)
      .eq('user_id', user.id)
      .single()
    if (app) applicationStatus = app.status
  }

  // Fetch open positions
  const { data: positions } = await supabase
    .from('club_positions')
    .select('*')
    .eq('club_id', clubId)
    .eq('is_open', true)

  // Fetch announcements
  const { data: announcements } = await supabase
    .from('club_announcements')
    .select('*, profiles(*), clubs(name, logo_url)')
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
    .limit(10)

  // Fetch faculty coordinator if present
  let facultyCoordinator = null
  if (club?.faculty_coordinator_id) {
    const { data: fc } = await supabase.from('profiles').select('*').eq('id', club.faculty_coordinator_id).single()
    if (fc) facultyCoordinator = fc
  }

  return { 
    club, 
    isMember, 
    applicationStatus, 
    members: members || [], 
    events: events || [], 
    positions: positions || [],
    announcements: announcements || [],
    userId: user?.id,
    facultyCoordinator,
    userClubRole
  }
}

export async function joinClub(clubId: string) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()
    if (!user) return { error: 'Not authenticated' }

    const { error } = await supabase
      .from('club_members')
      .insert({ club_id: clubId, user_id: user.id } as any)

    if (error) {
      if (error.code === '23505') return { error: 'Already a member' }
      return { error: error.message }
    }

    // Award XP
    const { error: xpError } = await supabase.rpc('increment_xp', {
      target_user_id: user.id,
      xp_amount: XP_REWARDS.JOIN_CLUB,
      xp_reason: 'Joined a club',
      xp_source_type: 'club',
      xp_source_id: clubId,
    } as any)
    if (xpError) {
      console.error('joinClub XP RPC Error:', xpError)
    }

    logActivity({
      userId: user.id,
      action: 'club.join',
      entityType: 'club',
      entityId: clubId,
      description: 'Joined a club',
    })

    return { success: true }
  } catch (err: any) {
    console.error('Error in joinClub server action:', err)
    return { error: err.message || 'An unexpected error occurred' }
  }
}

export async function leaveClub(clubId: string) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()
    if (!user) return { error: 'Not authenticated' }

    const { error } = await supabase
      .from('club_members')
      .delete()
      .eq('club_id', clubId)
      .eq('user_id', user.id)

    if (error) return { error: error.message }

    logActivity({
      userId: user.id,
      action: 'club.leave',
      entityType: 'club',
      entityId: clubId,
      description: 'Left a club',
    })

    return { success: true }
  } catch (err: any) {
    console.error('Error in leaveClub server action:', err)
    return { error: err.message || 'An unexpected error occurred' }
  }
}

export async function createClub(formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return { error: 'Only admins can create clubs' }

  const name = formData.get('name') as string
  const description = formData.get('description') as string
  const category = formData.get('category') as string
  const type = (formData.get('type') as string) || (category === 'Cell' ? 'cell' : 'club')
  const leader_id = formData.get('leader_id') as string || null
  const faculty_coordinator_id = formData.get('faculty_coordinator_id') as string || null

  const insertPayload: any = { 
    name, 
    description, 
    category: type === 'cell' ? 'Cell' : category, 
    type, 
    leader_id, 
    faculty_coordinator_id 
  }

  let res = await supabase.from('clubs').insert(insertPayload).select().single()

  if (res.error && (res.error.message.includes('type') || res.error.message.includes('schema cache') || res.error.message.includes('column'))) {
    delete insertPayload.type
    res = await supabase.from('clubs').insert(insertPayload).select().single()
  }

  if (res.error) return { error: res.error.message }
  const data = res.data

  logActivity({
    userId: user.id,
    action: 'club.create',
    entityType: 'club',
    entityId: data.id,
    metadata: { name, category },
    description: `Created new club "${name}"`,
  })

  // If a leader was assigned, add them to club_members and update their role
  if (leader_id) {
    // 1. Update user role to club_leader and auto-verify as organization (purple badge)
    await supabase.from('profiles').update({ 
      role: 'club_leader',
      is_verified: true,
      verification_type: 'organization'
    } as any).eq('id', leader_id)

    // 2. Insert into club_members
    await supabase.from('club_members').insert({
      club_id: data.id,
      user_id: leader_id,
      role: 'leader'
    } as any)
  }

  return { data }
}

export async function updateClubBranding(clubId: string, formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Check if admin, leader, or exec (president / vice_president / head / head_coordinator)
  const [profileRes, clubRes, callerMemberRes] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase.from('clubs').select('leader_id').eq('id', clubId).single(),
    supabase.from('club_members').select('role').eq('club_id', clubId).eq('user_id', user.id).maybeSingle()
  ])
  
  const isLeader = clubRes.data?.leader_id === user.id
  const isSystemAdmin = isAdmin(profileRes.data?.role)
  const isExec = callerMemberRes.data?.role && ['president', 'vice_president', 'head', 'head_coordinator'].includes(callerMemberRes.data.role)

  if (!isSystemAdmin && !isLeader && !isExec) {
    return { error: 'Unauthorized to update club branding' }
  }

  const avatar = formData.get('avatar') as File | null
  const banner = formData.get('banner') as File | null
  const description = formData.get('description') as string | null
  const tagline = formData.get('tagline') as string | null

  let logo_url = undefined
  let banner_url = undefined
  let logo_file_id = undefined
  let banner_file_id = undefined

  const { uploadToImageKit } = await import('./imagekit-actions')

  if (avatar && avatar.size > 0) {
    const uploadResult = await uploadToImageKit(avatar, 'clubs', `${clubId}-avatar`)
    if (uploadResult.data) {
      logo_url = uploadResult.data.url
      logo_file_id = uploadResult.data.fileId
    }
  }

  if (banner && banner.size > 0) {
    const uploadResult = await uploadToImageKit(banner, 'clubs', `${clubId}-banner`)
    if (uploadResult.data) {
      banner_url = uploadResult.data.url
      banner_file_id = uploadResult.data.fileId
    }
  }

  const userIsAdmin = isAdmin(profileRes.data?.role)
  const faculty_coordinator_id = formData.get('faculty_coordinator_id') as string | null

  const updates: any = {}
  if (logo_url) { updates.logo_url = logo_url; updates.logo_file_id = logo_file_id }
  if (banner_url) { updates.banner_url = banner_url; updates.banner_file_id = banner_file_id }
  if (description !== null) { updates.description = description }
  if (tagline !== null) { updates.tagline = tagline }
  if (faculty_coordinator_id !== null && userIsAdmin) { updates.faculty_coordinator_id = faculty_coordinator_id || null }

  if (Object.keys(updates).length > 0) {
    const { data: before } = await supabase.from('clubs').select('*').eq('id', clubId).single()

    const { error } = await supabase.from('clubs').update(updates).eq('id', clubId)
    if (error) return { error: error.message }

    logActivity({
      userId: user.id,
      action: 'club.update',
      entityType: 'club',
      entityId: clubId,
      before: before as any,
      after: updates,
      description: `Updated club branding (${Object.keys(updates).join(', ')})`,
    })
  }

  return { success: true }
}

export async function applyToClub(clubId: string, message: string, positionId?: string) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()
    if (!user) return { error: 'Not authenticated' }

    const { error } = await (supabase.from('club_applications') as any).upsert({
      club_id: clubId,
      user_id: user.id,
      message,
      status: 'pending',
      position_id: positionId || null
    }, { onConflict: 'club_id,user_id' })

    if (error) {
      if (error.code === '23505') return { error: 'You have already applied.' }
      return { error: error.message }
    }

    // Notify leader
    const { data: club } = await supabase.from('clubs').select('leader_id, name').eq('id', clubId).single()
    if (club && club.leader_id) {
      const { error: rpcError } = await supabase.rpc('create_notification', {
        p_user_id: club.leader_id,
        p_type: 'club_application',
        p_title: 'New Club Application',
        p_message: `Someone applied to join ${club.name}.`,
        p_link: `/clubs/${clubId}`
      })
      if (rpcError) {
        console.error('applyToClub notification RPC Error:', rpcError)
      }
    }

    logActivity({
      userId: user.id,
      action: 'club.apply',
      entityType: 'club',
      entityId: clubId,
      metadata: { message, positionId: positionId || null, clubName: club?.name ?? null },
      description: `Applied to join "${club?.name || 'a club'}"`,
    })

    return { success: true }
  } catch (err: any) {
    console.error('Error in applyToClub server action:', err)
    return { error: err.message || 'An unexpected error occurred' }
  }
}

export async function fetchClubApplications(clubId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('club_applications')
    .select('*, profiles(*)')
    .eq('club_id', clubId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })

  if (error) return { error: error.message, applications: [] }
  return { applications: data || [] }
}

export async function processApplication(applicationId: string, status: 'approved' | 'rejected') {
  const supabase = await createClient()
  
  const { data: app, error: updateErr } = await (supabase.from('club_applications') as any)
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', applicationId)
    .select()
    .maybeSingle()

  if (updateErr) return { error: updateErr.message }
  // RLS filters the update to 0 rows rather than erroring when the caller cannot
  // manage this club — without this the UI showed a raw PostgREST coercion error.
  if (!app) return { error: 'You do not have permission to process this application, or it no longer exists.' }

  const { data: club } = await supabase.from('clubs').select('name').eq('id', app.club_id).single()

  if (status === 'approved') {
    // Add to members
    const { error: memberErr } = await (supabase.from('club_members') as any).insert({
      club_id: app.club_id,
      user_id: app.user_id,
      role: 'member'
    })
    if (memberErr) return { error: memberErr.message }

    // Award Gamification Points
    await awardXP(app.user_id, 20, 'Joined a Club', 'club', app.club_id)
    await awardCC(app.user_id, 20, 'Joined a Club')
    
    // Notify user
    await supabase.rpc('create_notification', {
      p_user_id: app.user_id,
      p_type: 'announcement',
      p_title: 'Application Approved! 🎉',
      p_message: `You are now a member of ${club?.name}.`,
      p_link: `/clubs/${app.club_id}`
    })
  } else {
    // Notify user
    await supabase.rpc('create_notification', {
      p_user_id: app.user_id,
      p_type: 'announcement',
      p_title: 'Application Status Update',
      p_message: `Your application to ${club?.name} was not approved at this time.`,
      p_link: `/clubs/${app.club_id}`
    })
  }

  const { data: { user: reviewerUser } } = await supabase.auth.getUser()
  if (reviewerUser) {
    logActivity({
      userId: reviewerUser.id,
      action: status === 'approved' ? 'club.approve' : 'club.reject',
      entityType: 'club',
      entityId: app.club_id,
      metadata: { targetUserId: app.user_id, status },
      description: `${status === 'approved' ? 'Approved' : 'Rejected'} club membership application for ${club?.name || 'club'}`,
    })
  }

  return { success: true }
}

// --- Phase 10: Club Feed & Announcements ---
export async function fetchClubEvents(clubId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('events')
    .select('*, profiles!events_organizer_id_fkey(*), clubs(*)')
    .eq('club_id', clubId)
    .order('start_date', { ascending: false })
  
  if (error) return { error: error.message, events: [] }
  return { events: data || [] }
}

export async function fetchClubAnnouncements(clubId: string) {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('club_announcements')
    .select('*, profiles(*), clubs(name, logo_url)')
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
  
  if (error) return { error: error.message, announcements: [] }
  return { announcements: data || [] }
}

export async function postClubAnnouncement(formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const clubId = formData.get('clubId') as string
  const title = formData.get('title') as string
  const content = formData.get('content') as string
  const visibility = formData.get('visibility') as string || 'club'
  const file = formData.get('attachment') as File | null

  let attachment_url = null
  let attachment_type = null
  let attachment_file_id = null

  if (file && file.size > 0) {
    const { uploadToImageKit } = await import('./imagekit-actions')
    const uploadResult = await uploadToImageKit(file, 'clubs')

    if (uploadResult.error) return { error: uploadResult.error }
    
    attachment_url = uploadResult.data!.url
    attachment_file_id = uploadResult.data!.fileId
    attachment_type = file.type.startsWith('image/') ? 'image' : 'pdf'
  }

  const { error } = await (supabase as any).from('club_announcements').insert({
    club_id: clubId,
    author_id: user.id,
    title,
    content,
    attachment_url,
    attachment_type,
    attachment_file_id
  })

  // Mirror to posts table if visibility is 'both'
  if (visibility === 'both') {
    let media_urls = attachment_url ? [attachment_url] : []
    
    // Fetch club name for better context in global feed
    const { data: club } = await supabase.from('clubs').select('name').eq('id', clubId).single()
    const clubName = club?.name || 'Club'
    
    let postContent = `📢 Announcement from ${clubName}\n\n[ ${title} ]\n\n${content}`
    
    await (supabase as any).from('posts').insert({
      author_id: user.id,
      club_id: clubId,
      content: postContent,
      category: 'announcements',
      media_urls
    })
  }

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'club.announce',
    entityType: 'club',
    entityId: clubId,
    metadata: {
      title,
      content,
      visibility,
      hasAttachment: Boolean(attachment_url),
      attachmentType: attachment_type,
    },
    description: `Posted a club announcement: "${title}"`,
  })

  return { success: true }
}

export async function deleteClubAnnouncement(announcementId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: announcement } = await (supabase as any)
    .from('club_announcements')
    .select('attachment_url, attachment_file_id, club_id, title, content')
    .eq('id', announcementId)
    .single()

  // Clean up attachment from ImageKit if file ID exists
  if (announcement?.attachment_file_id) {
    const { deleteImageKitFile } = await import('./imagekit-actions')
    deleteImageKitFile(announcement.attachment_file_id).catch(console.error)
  }

  const { error } = await (supabase as any)
    .from('club_announcements')
    .delete()
    .eq('id', announcementId)

  // Delete mirrored post
  if (announcement) {
    const postContent = `**${announcement.title}**\n\n${announcement.content}`
    await (supabase as any).from('posts').delete().eq('club_id', announcement.club_id).eq('content', postContent)
  }

  if (error) return { error: error.message }

  if (user) {
    logActivity({
      userId: user.id,
      action: 'club.announce_delete',
      entityType: 'club',
      entityId: announcement?.club_id ?? undefined,
      metadata: {
        announcementId,
        title: announcement?.title ?? null,
        content: announcement?.content ?? null,
      },
      description: `Deleted club announcement "${announcement?.title || 'untitled'}"`,
    })
  }

  return { success: true }
}

// --- Phase 10: Club Positions ---
export async function fetchClubPositions(clubId: string) {
  const supabase = await createClient()
  const { data, error } = await (supabase as any)
    .from('club_positions')
    .select('*')
    .eq('club_id', clubId)
    .eq('is_open', true)
    .order('created_at', { ascending: false })
  
  if (error) return { error: error.message, positions: [] }
  return { positions: data || [] }
}

export async function createClubPosition(clubId: string, title: string, description: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  const { error } = await (supabase as any).from('club_positions').insert({
    club_id: clubId,
    title,
    description,
    is_open: true
  })

  if (error) return { error: error.message }

  if (user) {
    logActivity({
      userId: user.id,
      action: 'club.position_create',
      entityType: 'club',
      entityId: clubId,
      metadata: { title, description },
      description: `Created club position "${title}"`,
    })
  }

  return { success: true }
}

export async function deleteClubPosition(positionId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: position } = await (supabase as any)
    .from('club_positions')
    .select('club_id, title')
    .eq('id', positionId)
    .maybeSingle()

  const { error } = await (supabase as any).from('club_positions').delete().eq('id', positionId)
  if (error) return { error: error.message }

  if (user) {
    logActivity({
      userId: user.id,
      action: 'club.position_delete',
      entityType: 'club',
      entityId: position?.club_id ?? undefined,
      metadata: { positionId, title: position?.title ?? null },
      description: `Deleted club position "${position?.title || 'untitled'}"`,
    })
  }

  return { success: true }
}

// --- Phase 10: Role Management ---
export async function promoteClubMember(clubId: string, targetUserId: string, newRole: string) {
  const supabase = await createClient()
  const callerProfile = await getSessionProfile()
  if (!callerProfile) return { error: 'Not authenticated' }

  const callerIsAdmin = isAdmin(callerProfile.role)

  // Fetch club info, target member info, and caller member info
  const [{ data: club }, { data: targetMember }, { data: callerMember }] = await Promise.all([
    supabase.from('clubs').select('name, leader_id, type, category').eq('id', clubId).single(),
    supabase.from('club_members').select('role, profiles(role)').eq('club_id', clubId).eq('user_id', targetUserId).single(),
    supabase.from('club_members').select('role').eq('club_id', clubId).eq('user_id', callerProfile.id).maybeSingle()
  ])

  const isCell = (club as any)?.type === 'cell' || club?.category?.toLowerCase() === 'cell' || club?.name?.toLowerCase().includes('cell')

  // Head Coordinator role is only permitted for cells
  if (newRole === 'head_coordinator' && !isCell) {
    return { error: 'The Head Coordinator role is only available for cells.' }
  }

  const isLeader = club?.leader_id === callerProfile.id
  const callerRole = callerMember?.role
  const canManage = callerIsAdmin || isLeader || (callerRole && ['president', 'vice_president', 'head', 'head_coordinator'].includes(callerRole))

  if (!canManage) {
    return { error: 'You do not have permission to manage member roles in this organization.' }
  }

  const targetProfileRole = (targetMember as any)?.profiles?.role
  const isTargetLeader = 
    club?.leader_id === targetUserId || 
    targetMember?.role === 'leader' || 
    targetProfileRole === 'club_leader'

  const isAssigningLeaderRole = newRole === 'leader'

  // Only system administrators can change or assign the Club Leader role
  if ((isTargetLeader || isAssigningLeaderRole) && !callerIsAdmin) {
    return { error: 'Only an administrator can change or assign the Club Leader role.' }
  }

  const { error } = await (supabase.from('club_members') as any)
    .update({ role: newRole })
    .eq('club_id', clubId)
    .eq('user_id', targetUserId)

  if (error) return { error: error.message }
  
  // Notify user
  await supabase.rpc('create_notification', {
    p_user_id: targetUserId,
    p_type: 'announcement',
    p_title: 'Role Promoted! 🏆',
    p_message: `You have been promoted to ${newRole.replace('_', ' ')} in ${club?.name}.`,
    p_link: `/clubs/${clubId}`
  })

  logActivity({
    userId: callerProfile.id,
    action: 'club.member_role_change',
    entityType: 'club',
    entityId: clubId,
    metadata: { targetUserId, clubName: club?.name ?? null },
    before: { role: targetMember?.role ?? null },
    after: { role: newRole },
    description: `Changed a club member's role to ${newRole}`,
  })

  return { success: true }
}

export async function removeClubMember(clubId: string, targetUserId: string) {
  const supabase = await createClient()
  const callerProfile = await getSessionProfile()
  if (!callerProfile) return { error: 'Not authenticated' }

  const callerIsAdmin = isAdmin(callerProfile.role)

  // Fetch club info, target member info, and caller member info
  const [{ data: club }, { data: targetMember }, { data: callerMember }] = await Promise.all([
    supabase.from('clubs').select('leader_id').eq('id', clubId).single(),
    supabase.from('club_members').select('role, profiles(role)').eq('club_id', clubId).eq('user_id', targetUserId).single(),
    supabase.from('club_members').select('role').eq('club_id', clubId).eq('user_id', callerProfile.id).maybeSingle()
  ])

  const isLeader = club?.leader_id === callerProfile.id
  const callerRole = callerMember?.role
  const canManage = callerIsAdmin || isLeader || (callerRole && ['president', 'vice_president', 'head', 'head_coordinator'].includes(callerRole))

  if (!canManage) {
    return { error: 'You do not have permission to remove members from this organization.' }
  }

  const targetProfileRole = (targetMember as any)?.profiles?.role
  const isTargetLeader = 
    club?.leader_id === targetUserId || 
    targetMember?.role === 'leader' || 
    targetProfileRole === 'club_leader'

  if (isTargetLeader && !callerIsAdmin) {
    return { error: 'Only an administrator can remove a Club Leader.' }
  }

  const { error } = await supabase
    .from('club_members')
    .delete()
    .eq('club_id', clubId)
    .eq('user_id', targetUserId)

  if (error) return { error: error.message }

  logActivity({
    userId: callerProfile.id,
    action: 'club.member_remove',
    entityType: 'club',
    entityId: clubId,
    metadata: { targetUserId, removedRole: targetMember?.role ?? null, wasLeader: isTargetLeader },
    description: 'Removed a member from a club',
  })

  return { success: true }
}

export async function fetchClubAnalytics(clubId: string) {
  const supabase = await createClient()
  
  const { data: club } = await supabase
    .from('clubs')
    .select('activity_score, engagement_score, growth_score, member_count')
    .eq('id', clubId)
    .single()

  const { data: members } = await supabase
    .from('club_members')
    .select('role')
    .eq('club_id', clubId)

  const { data: applications } = await supabase
    .from('club_applications')
    .select('status')
    .eq('club_id', clubId)

  const rolesCount = (members || []).reduce((acc: any, curr: any) => {
    acc[curr.role] = (acc[curr.role] || 0) + 1
    return acc
  }, {})

  const appStats = (applications || []).reduce((acc: any, curr: any) => {
    acc[curr.status] = (acc[curr.status] || 0) + 1
    acc.total = (acc.total || 0) + 1
    return acc
  }, { total: 0, pending: 0, approved: 0, rejected: 0, interviewing: 0 })

  return {
    analytics: {
      ...club,
      roles: rolesCount,
      applications: appStats
    }
  }
}

export async function updateClubsOrder(clubOrders: { id: string; display_order: number }[]) {
  const profile = await getSessionProfile()
  if (!profile || !isAdmin(profile.role)) {
    return { error: 'Only admins can reorder clubs' }
  }

  const supabase = await createClient()
  let firstError: string | null = null

  for (const item of clubOrders) {
    const { error } = await (supabase.from('clubs') as any)
      .update({ display_order: item.display_order })
      .eq('id', item.id)

    if (error && !firstError) {
      console.error('Error updating club position:', error.message)
      firstError = error.message
    }
  }

  if (firstError) {
    return { error: `Could not save positions to database: ${firstError}. Please run migration 151_add_club_display_order.sql on Supabase.` }
  }

  logActivity({
    userId: profile.id,
    action: 'club.reorder',
    entityType: 'club',
    metadata: { clubOrders },
    description: `Reordered ${clubOrders.length} clubs`,
  })

  return { success: true }
}
