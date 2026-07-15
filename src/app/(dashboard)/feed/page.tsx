'use client'

import { useState, useEffect, useCallback } from 'react'
import { useInView } from 'react-intersection-observer'
import { fetchPosts, fetchPostById } from '@/actions/posts'
import { createClient } from '@/lib/supabase/client'
import { PostCard } from '@/components/feed/post-card'
import { CreatePostModal } from '@/components/feed/create-post-modal'
import { EventBanner } from '@/components/feed/event-banner'
import type { PostWithAuthor } from '@/types/database'
import { Loader2, Plus, SlidersHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import { canCreateContent } from '@/lib/roles'

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'social', label: 'Clubs' },
  { id: 'events', label: 'Events' },
  { id: 'announcements', label: 'Announcements' },
]

export default function FeedPage() {
  const [posts, setPosts] = useState<PostWithAuthor[]>([])
  const [loading, setLoading] = useState(true)
  const [userRole, setUserRole] = useState<string>('user')
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [activeCategory, setActiveCategory] = useState('all')
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | undefined>(undefined)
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

  useEffect(() => {
    loadPosts()
  }, [loadPosts, activeCategory])

  // Fetch current user once at page level
  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setCurrentUserId(user.id)
    })
  }, [])

  useEffect(() => {
    if (inView && hasMore && !loading && !loadingMore) {
      loadPosts(posts[posts.length - 1]?.created_at || undefined)
    }
  }, [inView, hasMore, loadingMore, posts, loadPosts, loading])

  // REALTIME POSTS SUBSCRIPTION
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel('public:posts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, async (payload) => {
        if (payload.eventType === 'INSERT') {
          // A new post was created - fetch its full details (including profile/likes)
          const { post } = await fetchPostById(payload.new.id)
          if (post) {
            setPosts(prev => {
              if (prev.some(p => p.id === post.id)) return prev;
              return [post as PostWithAuthor, ...prev]
            })
          }
        } else if (payload.eventType === 'DELETE') {
          setPosts(prev => prev.filter(p => p.id !== payload.old.id))
        } else if (payload.eventType === 'UPDATE') {
          // If the post was updated (e.g. content edit), fetch and update in place
          const { post } = await fetchPostById(payload.new.id)
          if (post) {
            setPosts(prev => prev.map(p => p.id === payload.new.id ? { ...p, ...post } as PostWithAuthor : p))
          }
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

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
          ? { ...p, user_has_liked: liked, likes_count: liked ? (p.likes_count || 0) + 1 : Math.max(0, (p.likes_count || 0) - 1) }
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
          <div className="glass rounded-2xl p-12 text-center animate-fade-in">
            <p className="text-4xl mb-4">📝</p>
            <p className="text-lg font-medium">No posts yet</p>
            <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1">Be the first to share something!</p>
          </div>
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
