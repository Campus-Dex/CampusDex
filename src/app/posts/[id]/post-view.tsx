'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { PostCard } from '@/components/feed/post-card'
import type { PostWithAuthor } from '@/types/database'

type SharedPost = PostWithAuthor & { user_has_liked?: boolean; user_has_saved?: boolean }

/** PostCard needs like/delete callbacks, so the permalink's interactive half lives here. */
export function PostView({ post: initialPost, userRole, currentUserId }: {
  post: SharedPost
  userRole?: string
  currentUserId?: string
}) {
  const router = useRouter()
  const [post, setPost] = useState(initialPost)

  return (
    <PostCard
      post={post}
      onLikeToggle={(_id, liked) => setPost(prev => ({
        ...prev,
        user_has_liked: liked,
        likes_count: Math.max(0, (prev.likes_count || 0) + (liked ? 1 : -1)),
      }))}
      onDelete={() => router.push('/feed')}
      userRole={userRole}
      currentUserId={currentUserId}
    />
  )
}
