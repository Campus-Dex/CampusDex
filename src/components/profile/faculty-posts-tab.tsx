'use client'

import { useState, useEffect } from 'react'
import { fetchUserPosts } from '@/actions/posts'
import { PostCard } from '@/components/feed/post-card'
import { CreatePostModal } from '@/components/feed/create-post-modal'
import { Modal } from '@/components/ui/modal'
import { Heart, MessageCircle, BarChart3, Image as ImageIcon, Plus } from 'lucide-react'
import type { PostWithAuthor } from '@/types/database'
import { toast } from 'sonner'
import { mediaThumbnailUrl } from '@/lib/media'

interface FacultyPostsTabProps {
  facultyId: string
  isOwnProfile: boolean
  facultyName: string
}

export function FacultyPostsTab({ facultyId, isOwnProfile, facultyName }: FacultyPostsTabProps) {
  const [posts, setPosts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPost, setSelectedPost] = useState<any | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  useEffect(() => {
    loadFacultyPosts()
  }, [facultyId])

  async function loadFacultyPosts() {
    setLoading(true)
    try {
      const res = await fetchUserPosts(facultyId)
      if (res.posts) {
        setPosts(res.posts)
      }
    } catch (err) {
      console.error('Failed to load faculty posts:', err)
      toast.error('Failed to load posts')
    } finally {
      setLoading(false)
    }
  }

  function handleLikeToggle(postId: string, liked: boolean) {
    setPosts(prev => prev.map(p => {
      if (p.id !== postId) return p
      return {
        ...p,
        user_has_liked: liked,
        like_count: liked ? (p.like_count || 0) + 1 : Math.max(0, (p.like_count || 1) - 1)
      }
    }))
    if (selectedPost && selectedPost.id === postId) {
      setSelectedPost((prev: any) => prev ? {
        ...prev,
        user_has_liked: liked,
        like_count: liked ? (prev.like_count || 0) + 1 : Math.max(0, (prev.like_count || 1) - 1)
      } : null)
    }
  }

  function handleDelete(postId: string) {
    setPosts(prev => prev.filter(p => p.id !== postId))
    if (selectedPost && selectedPost.id === postId) {
      setSelectedPost(null)
    }
  }

  function handlePostCreated(newPost: PostWithAuthor) {
    setPosts(prev => [newPost, ...prev])
    setIsCreateModalOpen(false)
    toast.success('Post published to your profile!')
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
        <div className="grid grid-cols-3 gap-1.5 sm:gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-square bg-[hsl(var(--muted))] rounded-2xl" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4 animate-fade-in">
      {/* Create Post Action Row (Only if own profile & posts exist) */}
      {isOwnProfile && posts.length > 0 && (
        <div className="flex justify-end">
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="py-2 px-4 rounded-xl gradient-primary text-white text-xs font-bold flex items-center gap-1.5 shadow-md hover:shadow-lg transition-all card-hover cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Post</span>
          </button>
        </div>
      )}

      {/* Instagram Grid Posts */}
      {posts.length === 0 ? (
        <div className="p-12 rounded-3xl border border-dashed border-[hsl(var(--border)/0.7)] text-center bg-card/40 backdrop-blur-sm space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto shadow-sm">
            <ImageIcon className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[hsl(var(--foreground))]">No posts yet</h3>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 max-w-sm mx-auto">
              {isOwnProfile
                ? "You haven't shared any posts or announcements yet. Click below to start sharing updates with your campus community!"
                : `${facultyName} hasn't published any posts yet.`}
            </p>
          </div>
          {isOwnProfile && (
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="py-2.5 px-6 rounded-xl gradient-primary text-white text-xs font-bold inline-flex items-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create First Post
            </button>
          )}
        </div>
      ) : (
        /* Instagram-style 3-Column Grid */
        <div className="grid grid-cols-3 gap-1.5 sm:gap-4">
          {posts.map((post) => {
            const hasMedia = post.media_urls && post.media_urls.length > 0
            const firstMedia = hasMedia ? post.media_urls[0] : null
            const isPoll = post.poll_options && post.poll_options.length > 0

            return (
              <div
                key={post.id}
                onClick={() => setSelectedPost(post)}
                className="group relative aspect-square bg-card border border-[hsl(var(--border)/0.5)] rounded-xl sm:rounded-2xl overflow-hidden cursor-pointer shadow-sm hover:shadow-md transition-all"
              >
                {hasMedia ? (
                  <img
                    src={mediaThumbnailUrl(firstMedia)}
                    alt=""
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  /* Text-only / Poll Post Card */
                  <div className="w-full h-full p-3 sm:p-4 bg-gradient-to-br from-blue-900/40 via-indigo-900/30 to-purple-900/40 flex flex-col justify-between group-hover:scale-105 transition-transform duration-300">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                        {post.category || 'Announcement'}
                      </span>
                      {isPoll && <BarChart3 className="w-3.5 h-3.5 text-indigo-400" />}
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-white line-clamp-3 sm:line-clamp-4 leading-tight">
                      {post.content}
                    </p>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {new Date(post.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                )}

                {/* Instagram Hover Overlay with Likes & Comments */}
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-4 sm:gap-6 text-white font-bold text-xs sm:text-base">
                  <div className="flex items-center gap-1.5">
                    <Heart className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                    <span>{post.like_count || 0}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
                    <span>{post.comment_count || 0}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Post Modal / Lightbox when clicking an Instagram grid item */}
      {selectedPost && (
        <Modal
          isOpen={!!selectedPost}
          onClose={() => setSelectedPost(null)}
          title="Post Details"
          maxWidth="max-w-xl"
        >
          <div className="py-2">
            <PostCard
              post={selectedPost}
              onLikeToggle={handleLikeToggle}
              onDelete={handleDelete}
            />
          </div>
        </Modal>
      )}

      {/* Create Post Modal for Faculty */}
      {isOwnProfile && (
        <CreatePostModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onPostCreated={handlePostCreated}
        />
      )}
    </div>
  )
}
