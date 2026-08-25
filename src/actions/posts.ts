'use server'

import { after } from 'next/server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionProfile } from '@/lib/auth'
import { POSTS_PER_PAGE, XP_REWARDS } from '@/lib/constants'
import { canCreateContent } from '@/lib/roles'

import { extractAndSaveHashtags } from './search'
import { logActivity, logView } from './activity-logs'

export async function createPost(formData: FormData) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Check role using memoized session profile
  const profile = await getSessionProfile()
  if (!profile || !canCreateContent(profile.role)) {
    return { error: 'You do not have permission to post.' }
  }

  const content = formData.get('content') as string
  const category = (formData.get('category') as string) || 'general'
  const mediaUrlsStr = formData.get('mediaUrls') as string
  const media_urls = mediaUrlsStr ? JSON.parse(mediaUrlsStr) : []
  const pollOptionsStr = formData.get('pollOptions') as string
  const poll_options = pollOptionsStr ? JSON.parse(pollOptionsStr) : null

  const { data, error } = await (supabase.from('posts') as any)
    .insert({ author_id: user.id, content, category, media_urls, poll_options })
    .select('*, profiles(*)')
    .single()

  if (error) return { error: error.message }
  
  // Fire-and-forget: hashtags, XP, notifications run concurrently without blocking response
  const postTitle = `New Post by ${profile.full_name || 'Someone'}`
  const postPreview = content.length > 50 ? content.substring(0, 47) + '...' : content

  // after() keeps this alive past the response. On Cloudflare Workers a bare
  // floating promise is torn down when the response finishes, which is enough
  // time for the notification INSERT but not for signing + POSTing web pushes.
  after(() => Promise.all([
    extractAndSaveHashtags(data.id, content),
    supabase.rpc('increment_xp', {
      target_user_id: user.id,
      xp_amount: XP_REWARDS.CREATE_POST,
      xp_reason: 'Created a post',
      xp_source_type: 'post',
      xp_source_id: data!.id,
    } as any),
    supabase.rpc('broadcast_notification', {
      p_type: 'announcement',
      p_title: postTitle,
      p_message: postPreview,
      p_link: '/feed',
    }).then(({ error: notifError }) => {
      if (notifError) console.error('Failed to broadcast notifications:', notifError)
    }),
    import('./push').then(({ broadcastNativePushNotification }) =>
      broadcastNativePushNotification(postTitle, postPreview, '/feed')
    ),
    logActivity({
      userId: user.id,
      action: 'post.create',
      entityType: 'post',
      entityId: data.id,
      metadata: { category },
      description: `Created a new ${category} post`,
    }),
  ]).catch(console.error))

  return { data }
}

export async function fetchPosts(cursor?: string, category?: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  
  // Build posts query
  let query = supabase
    .from('posts')
    .select('*, profiles(id, full_name, username, avatar_url, is_verified, verification_type, roll_no), clubs(name, logo_url), poll_votes(id, user_id, option_index)')
    .order('created_at', { ascending: false })
    .limit(POSTS_PER_PAGE)

  if (category && category !== 'all') {
    query = query.eq('category', category)
  }

  if (cursor) {
    query = query.lt('created_at', cursor)
  }

  // Parallelize: fetch role and posts at the same time
  const [roleResult, postsResult] = await Promise.all([
    user
      ? supabase.from('profiles').select('role').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
    query,
  ])

  const userRole = (roleResult.data as any)?.role || 'user'
  const { data: posts, error } = postsResult

  if (error) return { error: error.message, posts: [] }

  // Highest-volume view in the app — fires on every feed load and every
  // infinite-scroll page. First thing to switch off via ACTIVITY_LOG_VIEWS.
  if (user) {
    logView({
      userId: user.id,
      action: 'feed.view',
      metadata: {
        category: category || 'all',
        page: cursor ? 'scroll' : 'initial',
        resultCount: (posts as any[] | null)?.length ?? 0,
      },
      description: cursor
        ? `Loaded more of the ${category || 'all'} feed`
        : `Opened the ${category || 'all'} feed`,
    })
  }

  // Parallelize: check likes and saves at the same time
  if (user && posts) {
    const postIds = (posts as any[]).map((p: any) => p.id)
    
    const [{ data: likes }, { data: saves }] = await Promise.all([
      supabase
        .from('post_likes')
        .select('post_id')
        .eq('user_id', user.id)
        .in('post_id', postIds),
      supabase
        .from('saved_posts')
        .select('post_id')
        .eq('user_id', user.id)
        .in('post_id', postIds),
    ])

    const likedPostIds = new Set((likes as any[] || []).map((l: any) => l.post_id))
    const savedPostIds = new Set((saves as any[] || []).map((s: any) => s.post_id))

    const postsWithStatus = (posts as any[]).map((p: any) => ({
      ...p,
      user_has_liked: likedPostIds.has(p.id),
      user_has_saved: savedPostIds.has(p.id)
    }))
    return { posts: postsWithStatus, userRole }
  }

  return { posts: posts || [], userRole }
}

export async function fetchUserPosts(userId: string) {
  try {
    const supabase = await createClient()
    const user = await getSessionUser()

    const { data: posts, error } = await supabase
      .from('posts')
      .select('*, profiles(id, full_name, username, avatar_url, is_verified, verification_type, roll_no), clubs(name, logo_url), poll_votes(id, user_id, option_index)')
      .eq('author_id', userId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('fetchUserPosts error:', error)
      return { error: error.message, posts: [] }
    }

    if (!posts || posts.length === 0) {
      return { posts: [] }
    }

    if (user) {
      const postIds = posts.map((p: any) => p.id)
      const [{ data: likes }, { data: saves }] = await Promise.all([
        supabase.from('post_likes').select('post_id').eq('user_id', user.id).in('post_id', postIds),
        supabase.from('saved_posts').select('post_id').eq('user_id', user.id).in('post_id', postIds),
      ])

      const likedPostIds = new Set((likes as any[] || []).map((l: any) => l.post_id))
      const savedPostIds = new Set((saves as any[] || []).map((s: any) => s.post_id))

      const postsWithStatus = posts.map((p: any) => ({
        ...p,
        user_has_liked: likedPostIds.has(p.id),
        user_has_saved: savedPostIds.has(p.id)
      }))
      return { posts: JSON.parse(JSON.stringify(postsWithStatus)) }
    }

    return { posts: JSON.parse(JSON.stringify(posts)) }
  } catch (err: any) {
    console.error('fetchUserPosts exception:', err)
    return { error: err?.message || 'Failed to fetch posts', posts: [] }
  }
}

export async function fetchPostById(id: string) {
  const supabase = await createClient()
  const user = await getSessionUser()

  const { data: post, error } = await supabase
    .from('posts')
    .select('*, profiles(id, full_name, username, avatar_url, is_verified, verification_type, roll_no), clubs(name, logo_url), poll_votes(id, user_id, option_index)')
    .eq('id', id)
    .single()

  if (error || !post) return { error: error?.message || 'Post not found', post: null }

  let user_has_liked = false
  let user_has_saved = false

  if (user) {
    // Parallelize: check like and save status at the same time
    const [{ data: like }, { data: saved }] = await Promise.all([
      supabase.from('post_likes').select('post_id').eq('user_id', user.id).eq('post_id', id).maybeSingle(),
      supabase.from('saved_posts').select('post_id').eq('user_id', user.id).eq('post_id', id).maybeSingle(),
    ])
    if (like) user_has_liked = true
    if (saved) user_has_saved = true

    logView({
      userId: user.id,
      action: 'post.view',
      entityId: id,
      metadata: { category: (post as any)?.category ?? null, authorId: (post as any)?.author_id ?? null },
      description: 'Viewed a post',
    })
  }

  return { post: { ...post, user_has_liked, user_has_saved } }
}

export async function likePost(postId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase
    .from('post_likes')
    .insert({ post_id: postId, user_id: user.id } as any)

  if (error) {
    if (error.code === '23505') {
      return { error: 'Already liked' }
    }
    return { error: error.message }
  }

  // Fire-and-forget: award XP to post author without blocking response
  Promise.resolve(
    supabase
      .from('posts')
      .select('author_id')
      .eq('id', postId)
      .single()
      .then(({ data: post }) => {
        if (post && (post as any).author_id !== user.id) {
          return Promise.resolve(
            supabase.rpc('increment_xp', {
              target_user_id: (post as any).author_id,
              xp_amount: XP_REWARDS.RECEIVE_LIKE,
              xp_reason: 'Received a like',
              xp_source_type: 'like',
              xp_source_id: postId,
            } as any)
          )
        }
      })
  ).catch(console.error)

  logActivity({
    userId: user.id,
    action: 'post.like',
    entityType: 'post',
    entityId: postId,
    description: 'Liked a post',
  })

  return { success: true }
}

export async function unlikePost(postId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { error } = await supabase
    .from('post_likes')
    .delete()
    .eq('post_id', postId)
    .eq('user_id', user.id)

  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'post.unlike',
    entityType: 'post',
    entityId: postId,
    description: 'Removed a like from a post',
  })

  return { success: true }
}

export async function addComment(postId: string, content: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  const { data, error } = await supabase
    .from('post_comments')
    .insert({ post_id: postId, user_id: user.id, content } as any)
    .select('*, profiles(*)')
    .single()

  if (error) return { error: error.message }

  // Fire-and-forget: award XP for commenting without blocking response
  Promise.resolve(
    supabase.rpc('increment_xp', {
      target_user_id: user.id,
      xp_amount: XP_REWARDS.COMMENT,
      xp_reason: 'Commented on a post',
      xp_source_type: 'comment',
      xp_source_id: postId,
    } as any)
  ).catch(console.error)

  logActivity({
    userId: user.id,
    action: 'comment.create',
    entityType: 'post',
    entityId: postId,
    metadata: { commentId: (data as any)?.id, content },
    description: 'Commented on a post',
  })

  return { data }
}

export async function fetchComments(postId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('post_comments')
    .select('*, profiles(*)')
    .eq('post_id', postId)
    .order('created_at', { ascending: true })

  if (error) return { error: error.message, comments: [] }
  return { comments: data || [] }
}

export async function fetchCommentById(id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('post_comments')
    .select('*, profiles(*)')
    .eq('id', id)
    .single()

  if (error || !data) return { error: error?.message || 'Comment not found', comment: null }
  return { comment: data }
}

export async function deletePost(postId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Verify caller is either the post author or an admin
  const [postRes, profileRes] = await Promise.all([
    supabase.from('posts').select('author_id').eq('id', postId).single(),
    supabase.from('profiles').select('role').eq('id', user.id).single()
  ])

  const post = postRes.data
  const profile = profileRes.data

  const isAuthor = post?.author_id === user.id
  const isAdminUser = profile?.role === 'admin' || profile?.role === 'superadmin'

  if (!isAuthor && !isAdminUser) {
    return { error: 'You do not have permission to delete this post.' }
  }

  const { error } = await supabase.from('posts').delete().eq('id', postId)
  if (error) return { error: error.message }
  if (user) logActivity({ userId: user.id, action: 'post.delete', entityType: 'post', entityId: postId, description: 'Deleted a post' })
  return { success: true }
}

export async function deleteComment(commentId: string) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Check authorization in action as well
  const [commentRes, profileRes] = await Promise.all([
    supabase.from('post_comments').select('post_id, user_id, content').eq('id', commentId).maybeSingle(),
    supabase.from('profiles').select('role').eq('id', user.id).single()
  ])

  const comment = commentRes.data
  const profile = profileRes.data

  if (!comment) return { error: 'Comment not found' }

  const isAuthor = comment.user_id === user.id
  const isAdminUser = profile?.role === 'admin' || profile?.role === 'superadmin'

  if (!isAuthor && !isAdminUser) {
    return { error: 'You do not have permission to delete this comment.' }
  }

  const { error } = await supabase.from('post_comments').delete().eq('id', commentId)
  if (error) return { error: error.message }

  logActivity({
    userId: user.id,
    action: 'comment.delete',
    entityType: 'post',
    entityId: (comment as any)?.post_id ?? undefined,
    metadata: {
      commentId,
      content: (comment as any)?.content ?? null,
      commentAuthorId: (comment as any)?.user_id ?? null,
    },
    description: 'Deleted a comment',
  })

  return { success: true }
}

export async function voteInPoll(postId: string, optionIndex: number) {
  const supabase = await createClient()
  const user = await getSessionUser()
  if (!user) return { error: 'Not authenticated' }

  // Check if user has already voted
  const { data: existingVote } = await supabase
    .from('poll_votes')
    .select('id, option_index')
    .eq('post_id', postId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existingVote) {
    if (existingVote.option_index === optionIndex) {
      // If user clicked the same option, retract the vote
      const { error } = await supabase
        .from('poll_votes')
        .delete()
        .eq('id', existingVote.id)
      if (error) return { error: error.message }
      logActivity({
        userId: user.id,
        action: 'poll.retract',
        entityType: 'post',
        entityId: postId,
        metadata: { optionIndex },
        description: `Retracted poll vote for option ${optionIndex}`,
      })
      return { success: true, action: 'retracted' }
    } else {
      // If user clicked a different option, update the vote
      const { error } = await supabase
        .from('poll_votes')
        .update({ option_index: optionIndex })
        .eq('id', existingVote.id)
      if (error) return { error: error.message }
      logActivity({
        userId: user.id,
        action: 'poll.vote',
        entityType: 'post',
        entityId: postId,
        before: { option_index: existingVote.option_index },
        after: { option_index: optionIndex },
        description: `Changed poll vote to option ${optionIndex}`,
      })
      return { success: true, action: 'updated' }
    }
  } else {
    // If no existing vote, insert a new one
    const { error } = await supabase
      .from('poll_votes')
      .insert({ post_id: postId, user_id: user.id, option_index: optionIndex })
    if (error) return { error: error.message }
    logActivity({
      userId: user.id,
      action: 'poll.vote',
      entityType: 'post',
      entityId: postId,
      metadata: { optionIndex },
      description: `Voted for option ${optionIndex} in a poll`,
    })
    return { success: true, action: 'voted' }
  }
}
