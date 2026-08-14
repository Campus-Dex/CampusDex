'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { uploadToImageKit } from './imagekit-actions'
import { logActivity } from './activity-logs'

export async function fetchClubsForCommunityCreation() {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) return { clubs: [] }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile) return { clubs: [] }

    let query = supabase.from('clubs').select('id, name, logo_url, description')

    if (profile.role !== 'admin' && profile.role !== 'superadmin') {
      query = query.eq('leader_id', user.id)
    }

    const { data: clubs, error } = await query
    if (error) throw error

    return { clubs: clubs || [] }
  } catch (error) {
    console.error('Error fetching clubs for community creation:', error)
    return { clubs: [] }
  }
}

export async function createCommunity(formData: FormData) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) {
      return { error: 'Not authenticated' }
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || profile.role === 'student') {
      return { error: 'Only admins, faculty, or club leaders can create communities' }
    }

    const name = formData.get('name') as string
    const description = formData.get('description') as string
    const isPrivate = formData.get('is_private') === 'true'
    const clubId = formData.get('club_id') as string | null
    const avatarFile = formData.get('avatar') as File | null

    if (!name) {
      return { error: 'Community name is required' }
    }

    let avatar_url = null

    // 1. Upload custom avatar if provided
    if (avatarFile && avatarFile.size > 0) {
      const uploadRes = await uploadToImageKit(avatarFile, 'communities', `avatar-${Date.now()}`)
      if (uploadRes.error) {
        return { error: `Avatar upload failed: ${uploadRes.error}` }
      }
      avatar_url = uploadRes.data?.url || null
    }

    // 2. Fetch club details if linked to retrieve avatar, type, and ID
    let communityType = 'custom'
    let linkedEntityId = null

    if (clubId && clubId !== 'none') {
      const { data: club } = await supabase
        .from('clubs')
        .select('logo_url')
        .eq('id', clubId)
        .single()
      
      communityType = 'club'
      linkedEntityId = clubId
      
      // Fallback to club avatar if no custom avatar was uploaded
      if (!avatar_url && club?.logo_url) {
        avatar_url = club.logo_url
      }
    }

    const { data, error } = await supabase
      .from('communities')
      .insert({
        name,
        description,
        is_private: isPrivate,
        owner_id: user.id,
        avatar_url,
        community_type: communityType,
        linked_entity_id: linkedEntityId
      })
      .select()
      .single()

    if (error) throw error

    logActivity({
      userId: user.id,
      action: 'community.create',
      entityType: 'community',
      entityId: (data as any)?.id,
      metadata: { name, description, isPrivate, communityType, linkedEntityId },
      description: `Created community "${name}"`,
    })

    revalidatePath('/communities')
    return { success: true, community: data }
  } catch (error: any) {
    console.error('Error creating community:', error)
    return { error: error.message || 'Failed to create community' }
  }
}

export async function joinCommunity(communityId: string) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) {
      return { error: 'Not authenticated' }
    }

    const { error } = await supabase
      .from('community_members')
      .insert({
        community_id: communityId,
        user_id: user.id,
        role: 'member'
      })

    if (error) throw error

    logActivity({
      userId: user.id,
      action: 'community.join',
      entityType: 'community',
      entityId: communityId,
      description: 'Joined a community',
    })

    revalidatePath(`/communities/${communityId}`)
    return { success: true }
  } catch (error: any) {
    console.error('Error joining community:', error)
    return { error: error.message || 'Failed to join community' }
  }
}

export async function fetchUserCommunities() {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) {
      return { error: 'Not authenticated' }
    }

    const { data, error } = await supabase
      .from('community_members')
      .select(`
        community_id,
        role,
        communities (
          id,
          name,
          avatar_url,
          description
        )
      `)
      .eq('user_id', user.id)

    if (error) throw error

    return { success: true, communities: data.map(d => ({ ...d.communities, role: d.role })) }
  } catch (error: any) {
    console.error('Error fetching communities:', error)
    return { error: error.message || 'Failed to fetch communities' }
  }
}

export async function fetchCommunityChannels(communityId: string) {
  try {
    const supabase = await createClient()
    
    const { data, error } = await supabase
      .from('community_channels')
      .select('*')
      .eq('community_id', communityId)
      .order('position', { ascending: true })

    if (error) throw error

    return { success: true, channels: data }
  } catch (error: any) {
    console.error('Error fetching channels:', error)
    return { error: error.message || 'Failed to fetch channels' }
  }
}

export async function createChannel(communityId: string, name: string, type: 'text' | 'announcement' = 'text') {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) {
      return { error: 'Not authenticated' }
    }

    // Role check happens via RLS

    const { data, error } = await supabase
      .from('community_channels')
      .insert({
        community_id: communityId,
        name: name.toLowerCase().replace(/\s+/g, '-'),
        channel_type: type
      })
      .select()
      .single()

    if (error) throw error

    logActivity({
      userId: user.id,
      action: 'community.channel_create',
      entityType: 'community',
      entityId: communityId,
      metadata: { channelId: (data as any)?.id, name, channelType: type },
      description: `Created #${name.toLowerCase().replace(/\s+/g, '-')} channel`,
    })

    revalidatePath(`/communities/${communityId}`)
    return { success: true, channel: data }
  } catch (error: any) {
    console.error('Error creating channel:', error)
    return { error: error.message || 'Failed to create channel' }
  }
}

export async function fetchChannelMessages(channelId: string, limit = 50) {
  try {
    const supabase = await createClient()
    
    const { data, error } = await supabase
      .from('community_messages')
      .select(`
        *,
        profiles:user_id (
          id,
          full_name,
          avatar_url,
          role
        )
      `)
      .eq('channel_id', channelId)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) throw error

    return { success: true, messages: data.reverse() } // Reverse to show oldest first at top
  } catch (error: any) {
    console.error('Error fetching messages:', error)
    return { error: error.message || 'Failed to fetch messages' }
  }
}

export async function sendMessage(channelId: string, content: string, attachments: string[] = []) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) {
      return { error: 'Not authenticated' }
    }

    if (!content.trim() && attachments.length === 0) {
      return { error: 'Message cannot be empty' }
    }

    const { data, error } = await supabase
      .from('community_messages')
      .insert({
        channel_id: channelId,
        user_id: user.id,
        content,
        attachments
      })
      .select()
      .single()

    if (error) throw error

    logActivity({
      userId: user.id,
      action: 'community.message',
      entityType: 'community',
      entityId: channelId,
      metadata: {
        messageId: (data as any)?.id,
        content,
        attachmentCount: attachments.length,
      },
      description: 'Sent a community message',
    })

    return { success: true, message: data }
  } catch (error: any) {
    console.error('Error sending message:', error)
    return { error: error.message || 'Failed to send message' }
  }
}

export async function fetchCommunityMembers(communityId: string) {
  try {
    const supabase = await createClient()
    
    const { data, error } = await supabase
      .from('community_members')
      .select(`
        role,
        joined_at,
        profiles:user_id (
          id,
          full_name,
          avatar_url,
          role
        )
      `)
      .eq('community_id', communityId)

    if (error) throw error

    return { success: true, members: data }
  } catch (error: any) {
    console.error('Error fetching members:', error)
    return { error: error.message || 'Failed to fetch members' }
  }
}

export async function updateCommunity(communityId: string, formData: FormData) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) {
      return { error: 'Not authenticated' }
    }

    const name = formData.get('name') as string
    const description = formData.get('description') as string
    const isPrivate = formData.get('is_private') === 'true'

    if (!name) {
      return { error: 'Community name is required' }
    }

    const { data: before } = await supabase
      .from('communities')
      .select('name, description, is_private')
      .eq('id', communityId)
      .maybeSingle()

    const { error } = await supabase
      .from('communities')
      .update({
        name,
        description,
        is_private: isPrivate,
      })
      .eq('id', communityId)

    if (error) throw error

    logActivity({
      userId: user.id,
      action: 'community.update',
      entityType: 'community',
      entityId: communityId,
      before: before as any,
      after: { name, description, is_private: isPrivate },
      description: `Updated community "${name}"`,
    })

    revalidatePath(`/communities/${communityId}`)
    return { success: true }
  } catch (error: any) {
    console.error('Error updating community:', error)
    return { error: error.message || 'Failed to update community' }
  }
}

export async function deleteCommunity(communityId: string) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    if (!user) {
      return { error: 'Not authenticated' }
    }

    const { data: community } = await supabase
      .from('communities')
      .select('name, community_type')
      .eq('id', communityId)
      .maybeSingle()

    const { error } = await supabase
      .from('communities')
      .delete()
      .eq('id', communityId)

    if (error) throw error

    logActivity({
      userId: user.id,
      action: 'community.delete',
      entityType: 'community',
      entityId: communityId,
      metadata: {
        name: (community as any)?.name ?? null,
        communityType: (community as any)?.community_type ?? null,
      },
      description: `Deleted community "${(community as any)?.name || 'unknown'}"`,
    })

    revalidatePath('/communities')
    return { success: true }
  } catch (error: any) {
    console.error('Error deleting community:', error)
    return { error: error.message || 'Failed to delete community' }
  }
}

export async function ensureClubCommunitiesExist() {
  try {
    const supabase = await createClient()

    // 1. Fetch all clubs
    const { data: clubs } = await supabase
      .from('clubs')
      .select('id, name, description, logo_url, leader_id')

    if (!clubs || clubs.length === 0) return

    // 2. Fetch existing club communities
    const { data: existingCommunities } = await supabase
      .from('communities')
      .select('linked_entity_id')
      .eq('community_type', 'club')

    const existingClubIds = new Set(existingCommunities?.map(c => c.linked_entity_id).filter(Boolean) || [])

    // 3. Find clubs missing a community
    const missingClubs = clubs.filter(club => !existingClubIds.has(club.id))
    if (missingClubs.length === 0) return

    for (const club of missingClubs) {
      let owner_id = club.leader_id
      if (!owner_id) {
        const { data: firstAdmin } = await supabase.from('profiles').select('id').eq('role', 'admin').limit(1).maybeSingle()
        owner_id = firstAdmin?.id
      }

      const { data: newComm } = await supabase
        .from('communities')
        .insert({
          name: club.name,
          description: club.description || `Official community for ${club.name}`,
          owner_id: owner_id,
          is_private: false,
          community_type: 'club',
          linked_entity_id: club.id,
          avatar_url: club.logo_url
        } as any)
        .select('id')
        .single()

      if (newComm) {
        await supabase.from('community_channels').insert([
          { community_id: newComm.id, name: 'announcements', description: 'Club announcements', position: 0, channel_type: 'announcement' },
          { community_id: newComm.id, name: 'general', description: 'General discussion', position: 1, channel_type: 'text' },
          { community_id: newComm.id, name: 'projects', description: 'Club projects', position: 2, channel_type: 'text' },
          { community_id: newComm.id, name: 'events', description: 'Club events', position: 3, channel_type: 'text' }
        ] as any)

        if (owner_id) {
          await supabase.from('community_members').insert({
            community_id: newComm.id,
            user_id: owner_id,
            role: 'owner'
          } as any)
        }
      }
    }
  } catch (err) {
    console.error('Error ensuring club communities exist:', err)
  }
}
