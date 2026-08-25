'use client'

import { useState, useEffect, useCallback } from 'react'
import { useInView } from 'react-intersection-observer'
import { fetchPosts } from '@/actions/posts'
import { isStaleDeploymentError, recoverFromStaleDeployment } from '@/lib/stale-deploy'
import { useSessionUserId } from '@/providers/session-provider'
import dynamic from 'next/dynamic'
import { PostCard } from '@/components/feed/post-card'
import { EventBanner } from '@/components/feed/event-banner'
import type { PostWithAuthor } from '@/types/database'

const CreatePostModal = dynamic(
  () => import('@/components/feed/create-post-modal').then(m => m.CreatePostModal),
  { ssr: false }
)
import { Loader2, Plus, SlidersHorizontal, PenSquare } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/utils'
import { canCreateContent } from '@/lib/roles'

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'social', label: 'Clubs' },
  { id: 'events', label: 'Events' },
  { id: 'announcements', label: 'Announcements' },
]

interface FeedClientProps {
  initialPosts: PostWithAuthor[]
  initialUserRole: string
}

export function FeedClient({ initialPosts, initialUserRole }: FeedClientProps) {
  const [posts, setPosts] = useState<PostWithAuthor[]>(initialPosts)
  const [loading, setLoading] = useState(false)
  const [userRole, setUserRole] = useState<string>(initialUserRole)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(initialPosts.length >= 10)
  const [activeCategory, setActiveCategory] = useState('all')
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isFilterOpen, setIsFilterOpen] = useState(false)

  const currentUserId = useSessionUserId() ?? undefined
  const { ref: loadMoreRef, inView } = useInView()

  const loadPosts = useCallback(async (cursor?: string) => {
    const isInitial = !cursor
    if (isInitial) setLoading(true)
    else setLoadingMore(true)

    const result = await fetchPosts(cursor, activeCategory)
    
    if (result.posts) {
      if (isInitial) {
        setPosts(result.posts as PostWithAuthor[])
        if (result.userRole) setUserRole(result.userRole)
      } else {
        setPosts(prev => {
          const newPosts = (result.posts as PostWithAuthor[]).filter(newP => !prev.some(p => p.id === newP.id))
          return [...prev, ...newPosts]
        })
      }
      setHasMore(result.posts.length >= 10)
    }

    setLoading(false)
    setLoadingMore(false)
  }, [activeCategory])

  // Only re-fetch if category changes (initial posts handle category='all')
  useEffect(() => {
    if (activeCategory !== 'all') {
      loadPosts()
    }
  }, [activeCategory, loadPosts])

  useEffect(() => {
    if (inView && hasMore && !loading && !loadingMore) {
      loadPosts(posts[posts.length - 1]?.created_at || undefined)
    }
  }, [inView, hasMore, loadingMore, posts, loadPosts, loading])

  // Polling for new posts, not a realtime channel: this is the main
  // scrolling surface, and a channel per viewer would burn through
  // Supabase free tier's 200 concurrent Realtime connection cap fast.
  useEffect(() => {
    const interval = setInterval(async () => {
      // Each call is a full server-action invocation (~120-250ms CPU). Left
      // ungated, every backgrounded tab kept firing them all day, stacking
      // concurrent renders into one isolate's shared 128 MB until it 1102'd.
      if (document.visibilityState !== 'visible') return
      try {
        const result = await fetchPosts(undefined, activeCategory)
        if (!result.posts) return
        setPosts(prev => {
          const newOnes = (result.posts as PostWithAuthor[]).filter(p => !prev.some(existing => existing.id === p.id))
          if (newOnes.length === 0) return prev
          return [...newOnes, ...prev]
        })
      } catch (err) {
        // Throwing here escapes React entirely (async, outside render), so no
        // error boundary sees it and the tab would just stop updating forever.
        // A tab open across a deploy is exactly how that happens: the Server
        // Action ID it holds no longer exists in the new build.
        if (isStaleDeploymentError(err)) recoverFromStaleDeployment()
      }
    }, 120_000)

    return () => clearInterval(interval)
  }, [activeCategory])

  const handlePostCreated = (newPost: PostWithAuthor) => {
    setPosts(prev => {
      if (prev.some(p => p.id === newPost.id)) return prev;
      return [newPost, ...prev]
    })
  }

  const handlePostLiked = (postId: string, liked: boolean) => {
    setPosts(prev =>
      prev.map(p =>
        p.id === postId
          ? { ...p, user_has_liked: liked, like_count: liked ? (p.like_count || 0) + 1 : Math.max(0, (p.like_count || 0) - 1) }
          : p
      )
    )
  }

  const handlePostDeleted = (postId: string) => {
    setPosts(prev => prev.filter(p => p.id !== postId))
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <EventBanner />
      
      {/* Main Feed Header */}
      <div className="relative z-20 flex items-center justify-between gap-4 animate-fade-in pb-4 border-b border-[hsl(var(--border)/0.5)]">
        {/* Left Side: Category Filter Dropdown & Heading */}
        <div className="flex items-center gap-2">
          
          {/* Category Filter Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsFilterOpen(!isFilterOpen)}
              className="p-1.5 rounded-xl hover:bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] transition-all cursor-pointer flex items-center justify-center"
              title="Filter Posts"
            >
              <SlidersHorizontal className="w-5 h-5" />
            </button>

            {/* Floating Menu */}
            {isFilterOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setIsFilterOpen(false)} />
                <div className="absolute left-0 mt-2 w-48 rounded-xl border border-[hsl(var(--border)/0.5)] bg-[hsl(var(--card))] shadow-lg p-1 z-40 animate-scale-in">
                  {CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        setActiveCategory(cat.id)
                        setIsFilterOpen(false)
                      }}
                      className={cn(
                        "w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-[hsl(var(--muted)/0.5)] cursor-pointer",
                        activeCategory === cat.id ? "text-[hsl(var(--primary))] font-semibold bg-[hsl(var(--primary)/0.05)]" : "text-[hsl(var(--muted-foreground))]"
                      )}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[hsl(var(--foreground))] select-none">Campus Pulse</h1>
        </div>

        {/* Right Side: Create Button */}
        <div className="flex items-center gap-3 shrink-0">
          {canCreateContent(userRole) && (
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl gradient-primary text-white font-bold text-sm shadow-md shadow-[hsl(var(--primary)/0.2)] hover:shadow-lg hover:shadow-[hsl(var(--primary)/0.4)] transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create</span>
            </button>
          )}
        </div>
      </div>

      <CreatePostModal 
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onPostCreated={handlePostCreated}
      />

      {loading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="glass rounded-2xl p-6 animate-pulse">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-[hsl(var(--muted))]" />
                <div className="space-y-2">
                  <div className="w-32 h-4 rounded bg-[hsl(var(--muted))]" />
                  <div className="w-20 h-3 rounded bg-[hsl(var(--muted))]" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="w-full h-4 rounded bg-[hsl(var(--muted))]" />
                <div className="w-3/4 h-4 rounded bg-[hsl(var(--muted))]" />
              </div>
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <EmptyState 
          icon={PenSquare}
          title="No posts yet"
          description="Be the first to share something with your campus community!"
        />
      ) : (
        <div className="space-y-4 relative z-10">
          {posts.map((post, i) => (
            <PostCard
              key={post.id}
              post={post}
              userRole={userRole}
              currentUserId={currentUserId}
              onLikeToggle={handlePostLiked}
              onDelete={handlePostDeleted}
              style={{ animationDelay: `${i * 0.05}s` }}
            />
          ))}

          {/* Load more trigger */}
          <div ref={loadMoreRef} className="flex justify-center py-4">
            {loadingMore && <Loader2 className="w-6 h-6 animate-spin text-blue-500" />}
          </div>
        </div>
      )}
    </div>
  )
}
