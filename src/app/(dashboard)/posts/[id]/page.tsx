'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { fetchPostById } from '@/actions/posts'
import { getUserRole } from '@/actions/auth'
import { PostCard } from '@/components/feed/post-card'
import { useSessionUserId } from '@/providers/session-provider'
import { ArrowLeft } from 'lucide-react'
import type { PostWithAuthor } from '@/types/database'
import Link from 'next/link'

type SharedPost = PostWithAuthor & { user_has_liked?: boolean; user_has_saved?: boolean }

/** Permalink for a single post — the target of the share button on PostCard. */
export default function PostDetailPage() {
  const params = useParams()
  const router = useRouter()
  const currentUserId = useSessionUserId()
  const postId = params.id as string

  const [post, setPost] = useState<SharedPost | null>(null)
  const [userRole, setUserRole] = useState<string | undefined>(undefined)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const [res, role] = await Promise.all([fetchPostById(postId), getUserRole()])
      setPost(res.post)
      setUserRole(role || undefined)
      setLoading(false)
    }
    load()
  }, [postId])

  function handleLikeToggle(_postId: string, liked: boolean) {
    setPost(prev => prev && ({
      ...prev,
      user_has_liked: liked,
      likes_count: Math.max(0, (prev.likes_count || 0) + (liked ? 1 : -1)),
    }))
  }

  return (
    <div className="w-full max-w-2xl mx-auto pb-6 space-y-4">
      <Link
        href="/feed"
        className="inline-flex items-center gap-2 p-2.5 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] text-xs font-bold transition-colors shadow-sm"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Feed
      </Link>

      {loading ? (
        <div className="glass rounded-2xl h-64 animate-pulse" />
      ) : post ? (
        <PostCard
          post={post}
          onLikeToggle={handleLikeToggle}
          onDelete={() => router.push('/feed')}
          userRole={userRole}
          currentUserId={currentUserId || undefined}
        />
      ) : (
        <div className="glass rounded-2xl p-10 text-center space-y-2">
          <h2 className="text-base font-bold">Post not found</h2>
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            It may have been deleted by its author.
          </p>
        </div>
      )}
    </div>
  )
}
