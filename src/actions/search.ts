'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { sanitizeFilterValue } from '@/lib/sanitize'
import { isAdmin } from '@/lib/roles'
import { logActivity, logView } from './activity-logs'

export async function globalSearch(query: string) {
  const supabase = await createClient()
  const q = sanitizeFilterValue(query)

  // Search posts
  const { data: posts } = await supabase
    .from('posts')
    .select('*, profiles!posts_author_id_fkey(*), clubs(*)')
    .ilike('content', `%${q}%`)
    .order('created_at', { ascending: false })
    .limit(5)

  // Search users (excluding admin and superadmin profiles)
  const { data: users } = await supabase
    .from('profiles')
    .select('*')
    .eq('email_confirmed', true)
    .or(`full_name.ilike.%${q}%,roll_no.ilike.%${q}%,username.ilike.%${q}%`)
    .limit(20)

  const nonAdminUsers = (users || []).filter((u: any) => !isAdmin(u.role)).slice(0, 5)

  // Search clubs
  const { data: clubs } = await supabase
    .from('clubs')
    .select('*')
    .ilike('name', `%${q}%`)
    .limit(5)

  const user = await getSessionUser()
  if (user) {
    logView({
      userId: user.id,
      action: 'search.query',
      metadata: {
        query,
        resultCounts: {
          posts: posts?.length ?? 0,
          users: nonAdminUsers.length,
          clubs: clubs?.length ?? 0,
        },
      },
      description: `Searched for "${query}"`,
    })
  }

  return {
    posts: posts || [],
    users: nonAdminUsers,
    clubs: clubs || []
  }
}

export async function getTrendingHashtags() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('hashtags')
    .select('*')
    .order('post_count', { ascending: false })
    .limit(10)

  if (error) return { hashtags: [] }
  return { hashtags: data }
}

export async function toggleSavePost(postId: string, currentSaved: boolean) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  if (currentSaved) {
    const { error } = await supabase.from('saved_posts').delete().eq('post_id', postId).eq('user_id', user.id)
    if (error) return { error: error.message }
  } else {
    const { error } = await supabase.from('saved_posts').insert({ post_id: postId, user_id: user.id } as any)
    if (error) return { error: error.message }
  }

  logActivity({
    userId: user.id,
    action: currentSaved ? 'post.unsave' : 'post.save',
    entityType: 'post',
    entityId: postId,
    description: currentSaved ? 'Unsaved a post' : 'Saved a post',
  })

  revalidatePath('/feed')
  return { success: true }
}

export async function extractAndSaveHashtags(postId: string, content: string) {
  const supabase = await createClient()
  
  // Extract hashtags
  const hashtags = content.match(/#[a-z0-9_]+/gi)
  if (!hashtags) return

  for (const ht of hashtags) {
    const name = ht.substring(1).toLowerCase()
    
    // Upsert hashtag
    const { data: existing } = await supabase.from('hashtags').select('id, post_count').eq('name', name).single()
    let hashtagId = ''
    
    if (existing) {
      await (supabase.from('hashtags') as any).update({ post_count: (existing.post_count || 0) + 1 }).eq('id', existing.id)
      hashtagId = existing.id
    } else {
      const { data: newHt } = await (supabase.from('hashtags') as any).insert({ name }).select().single()
      if (newHt) hashtagId = newHt.id
    }

    // Link to post
    if (hashtagId) {
      await (supabase.from('post_hashtags') as any).insert({ post_id: postId, hashtag_id: hashtagId })
    }
  }
}

export async function searchUsersForMentions(query: string) {
  const supabase = await createClient()
  
  let queryBuilder = supabase
    .from('profiles')
    .select('id, full_name, username, avatar_url, roll_no, role')
    .eq('email_confirmed', true)
    .limit(20)

  if (query.trim()) {
    const q = sanitizeFilterValue(query)
    queryBuilder = queryBuilder.or(`full_name.ilike.%${q}%,username.ilike.%${q}%`)
  }

  const { data: users, error } = await queryBuilder

  if (error) return { error: error.message, users: [] }
  const nonAdminUsers = (users || []).filter((u: any) => !isAdmin(u.role)).slice(0, 8)
  return { users: nonAdminUsers }
}
