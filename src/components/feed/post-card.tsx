'use client'

import { useState, useEffect, type CSSProperties } from 'react'
import { likePost, unlikePost, deletePost } from '@/actions/posts'
import { useSessionUserId } from '@/providers/session-provider'
import { CommentSection } from './comment-section'
import { formatRelativeTime, getInitials, cn } from '@/lib/utils'
import { getStageTitle } from '@/lib/constants'
import { isAdmin } from '@/lib/roles'
import { Heart, MessageCircle, Trash2, BadgeCheck } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import type { PostWithAuthor } from '@/types/database'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { createClient } from '@/lib/supabase/client'

interface PostWithStatus extends PostWithAuthor {
  user_has_saved?: boolean
  user_has_liked?: boolean
}

interface PostCardProps {
  post: PostWithStatus
  onLikeToggle: (postId: string, liked: boolean) => void
  onDelete: (postId: string) => void
  style?: CSSProperties
  userRole?: string
  currentUserId?: string
}

interface PollWidgetProps {
  postId: string
  options: string[]
  votes: Array<{ id?: string; user_id: string; option_index: number }>
  currentUserId?: string
}

function PollWidget({ postId, options, votes, currentUserId }: PollWidgetProps) {
  const [localVotes, setLocalVotes] = useState(votes)

  const totalVotes = localVotes.length
  
  // Find current user's vote
  const userVote = currentUserId ? localVotes.find((v: any) => v.user_id === currentUserId) : null
  const userVotedIndex = userVote ? userVote.option_index : null

  // Realtime subscription for votes
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel(`poll_votes:${postId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'poll_votes',
        filter: `post_id=eq.${postId}`
      }, (payload) => {
        if (payload.eventType === 'INSERT') {
          const newVote = payload.new as any
          setLocalVotes(prev => {
            if (prev.some(v => v.user_id === newVote.user_id)) return prev
            return [...prev, newVote]
          })
        } else if (payload.eventType === 'DELETE') {
          const oldVote = payload.old as any
          setLocalVotes(prev => prev.filter(v => v.id !== oldVote.id && v.user_id !== oldVote.user_id))
        } else if (payload.eventType === 'UPDATE') {
          const newVote = payload.new as any
          setLocalVotes(prev => prev.map(v => v.user_id === newVote.user_id ? newVote : v))
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [postId])

  async function handleVote(idx: number) {
    if (!currentUserId) {
      toast.error('Please log in to vote')
      return
    }

    const previousVotes = [...localVotes]

    // Optimistically update UI
    if (userVotedIndex === idx) {
      setLocalVotes(prev => prev.filter(v => v.user_id !== currentUserId))
    } else if (userVotedIndex !== null) {
      setLocalVotes(prev => prev.map(v => v.user_id === currentUserId ? { ...v, option_index: idx } : v))
    } else {
      setLocalVotes(prev => [...prev, { user_id: currentUserId, option_index: idx }])
    }

    try {
      const { voteInPoll } = await import('@/actions/posts')
      const result = await voteInPoll(postId, idx)
      
      if (result.error) {
        setLocalVotes(previousVotes)
        toast.error(result.error)
      }
    } catch (err) {
      setLocalVotes(previousVotes)
      toast.error('Failed to register vote')
    }
  }

  return (
    <div className="mb-4 p-4 rounded-xl border border-[hsl(var(--border)/0.5)] bg-[hsl(var(--muted)/0.25)] space-y-3">
      <div className="space-y-2">
        {options.map((opt, idx) => {
          const optVotes = localVotes.filter(v => v.option_index === idx).length
          const percentage = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0
          const isSelected = userVotedIndex === idx

          return (
            <button
              key={idx}
              onClick={() => handleVote(idx)}
              className="relative w-full flex items-center justify-between p-3 rounded-lg border border-[hsl(var(--border)/0.5)] bg-[hsl(var(--card))] overflow-hidden transition-all hover:bg-[hsl(var(--muted)/0.5)] text-left"
            >
              <div 
                className={cn(
                  "absolute inset-y-0 left-0 transition-all duration-500 ease-out",
                  isSelected ? "bg-[hsl(var(--primary)/0.15)]" : "bg-[hsl(var(--muted)/0.4)]"
                )}
                style={{ width: `${percentage}%` }}
              />

              <div className="relative z-10 flex items-center gap-2">
                <span className={cn(
                  "text-sm font-semibold",
                  isSelected ? "text-[hsl(var(--primary))]" : "text-[hsl(var(--foreground))]"
                )}>
                  {opt}
                </span>
                {isSelected && (
                  <span className="text-[10px] bg-[hsl(var(--primary))] text-primary-foreground px-1.5 py-0.5 rounded font-bold uppercase tracking-wider scale-90">
                    Voted
                  </span>
                )}
              </div>

              <span className="relative z-10 text-xs font-bold text-[hsl(var(--muted-foreground))]">
                {percentage}% ({optVotes})
              </span>
            </button>
          )
        })}
      </div>

      <div className="text-xs text-[hsl(var(--muted-foreground))] font-medium flex items-center justify-between">
        <span>{totalVotes} vote{totalVotes !== 1 ? 's' : ''}</span>
        {userVotedIndex !== null && (
          <span className="text-[hsl(var(--primary))] font-semibold">Tap your choice again to retract vote</span>
        )}
      </div>
    </div>
  )
}

export function PostCard({ post, onLikeToggle, onDelete, style, userRole, currentUserId }: PostCardProps) {
  const [showComments, setShowComments] = useState(false)
  const [animateLike, setAnimateLike] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  // Rendered once per post, so the old mount-effect fired one auth round trip
  // per card. The session context already knows who this is.
  const sessionUserId = useSessionUserId()
  const activeUserId = currentUserId || sessionUserId

  const isAuthor = Boolean(activeUserId && (post.author_id === activeUserId || post.profiles?.id === activeUserId))
  const canDelete = isAdmin(userRole) || isAuthor

  async function handleLike() {
    const originallyLiked = !!post.user_has_liked

    // Optimistically toggle UI state
    onLikeToggle(post.id, !originallyLiked)
    if (!originallyLiked) {
      setAnimateLike(true)
      setTimeout(() => setAnimateLike(false), 600)
    }

    try {
      const result = originallyLiked ? await unlikePost(post.id) : await likePost(post.id)
      if (result.error) {
        // Rollback state if the database request fails
        onLikeToggle(post.id, originallyLiked)
        toast.error(result.error)
      }
    } catch (err) {
      // Rollback state on network/uncaught error
      onLikeToggle(post.id, originallyLiked)
      toast.error('Failed to update like status')
    }
  }

  async function handleDelete() {
    if (!window.confirm('Are you sure you want to delete this post?')) return
    if (deleteLoading) return
    setDeleteLoading(true)
    const result = await deletePost(post.id)
    if (result.error) {
      toast.error(result.error)
      setDeleteLoading(false)
    } else {
      toast.success('Post deleted successfully')
      onDelete(post.id)
    }
  }

  const renderContent = (content: string) => {
    // Split by mentions syntax e.g. @[John Doe](mention:21CS03)
    const mentionRegex = /(@\[[^\]]+\]\(mention:[^\)]+\))/g;
    const parts = content.split(mentionRegex);

    return parts.flatMap((part, i) => {
      const match = part.match(/^@\[([^\]]+)\]\(mention:([^\)]+)\)$/);
      if (match) {
        const fullName = match[1];
        const rollNo = match[2];
        return (
          <Link
            key={i}
            href={`/profile/${rollNo}`}
            className="text-blue-500 font-bold hover:underline"
          >
            @{fullName}
          </Link>
        );
      }

      // Process standard markdown bold and hashtags on non-mention parts
      const subParts = part.split(/(\*\*.*?\*\*)/g);
      return subParts.map((subPart, j) => {
        if (subPart.startsWith('**') && subPart.endsWith('**') && subPart.length > 4) {
          return <strong key={`${i}-${j}`} className="font-bold">{subPart.slice(2, -2)}</strong>;
        }

        return subPart.split(/(#[a-z0-9_]+)/gi).map((tagPart, k) => {
          if (tagPart.match(/^#[a-z0-9_]+$/i)) {
            return <span key={`${i}-${j}-${k}`} className="text-blue-500 font-medium hover:underline cursor-pointer">{tagPart}</span>
          }
          return tagPart;
        });
      });
    });
  }

  return (
    <article className="glass rounded-2xl p-5 animate-fade-in card-hover" style={{ opacity: 0, ...style }}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        {post.club_id && (post as any).clubs ? (
          (() => {
            const clubData = Array.isArray((post as any).clubs) ? (post as any).clubs[0] : (post as any).clubs;
            return (
              <Link href={`/clubs/${post.club_id}`} className="flex items-center gap-3 group">
                <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-white text-sm font-semibold flex-shrink-0 ring-2 ring-transparent group-hover:ring-blue-500/30 transition-all border border-[hsl(var(--border)/0.5)]">
                  {clubData?.logo_url ? (
                    <img src={clubData.logo_url} alt="" className="w-full h-full rounded-full object-cover" />
                  ) : (
                    getInitials(clubData?.name || 'C')
                  )}
                </div>
                <div>
                  <p className="text-sm font-bold flex items-center gap-1.5 group-hover:text-blue-400 transition-colors">
                    {clubData?.name || 'Club Announcement'} 
                    <VerifiedBadge type="organization" />
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-[hsl(var(--muted-foreground))]">{formatRelativeTime(post.created_at || new Date().toISOString())}</span>
                  </div>
                </div>
              </Link>
            )
          })()
        ) : (
          <Link href={`/profile/${post.profiles?.username || post.profiles?.roll_no || post.profiles?.id}`} className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-white text-sm font-semibold flex-shrink-0 ring-2 ring-transparent group-hover:ring-blue-500/30 transition-all">
              {post.profiles?.avatar_url ? (
                <img src={post.profiles.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
              ) : (
                getInitials(post.profiles?.full_name || 'U')
              )}
            </div>
            <div>
              <p className="text-sm font-semibold group-hover:text-blue-400 transition-colors flex items-center gap-1.5">
                {post.profiles?.full_name}
                {post.profiles?.is_verified && <VerifiedBadge type={post.profiles?.verification_type} />}
              </p>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <span className="text-xs text-[hsl(var(--muted-foreground))]">@{post.profiles?.username || post.profiles?.roll_no}</span>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">·</span>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">{formatRelativeTime(post.created_at || new Date().toISOString())}</span>
              </div>
            </div>
          </Link>
        )}

        <div className="flex items-center gap-2">
          {canDelete && (
            <button
              onClick={handleDelete}
              disabled={deleteLoading}
              className="p-1.5 text-[hsl(var(--muted-foreground))] hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
              title="Delete Post"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      <p className="text-sm leading-relaxed whitespace-pre-wrap mb-4">{renderContent(post.content)}</p>

      {/* Poll */}
      {post.poll_options && Array.isArray(post.poll_options) && post.poll_options.length > 0 && (
        <PollWidget 
          postId={post.id} 
          options={post.poll_options} 
          votes={(post as any).poll_votes || []} 
          currentUserId={currentUserId}
        />
      )}

      {/* Media */}
      {post.media_urls && post.media_urls.length > 0 && (
        <div className="mb-4 rounded-xl overflow-hidden bg-black/20 border border-[hsl(var(--border)/0.5)] min-h-[200px] flex items-center justify-center">
          {post.media_urls[0].toLowerCase().endsWith('.pdf') ? (
            <div className="relative w-full h-[600px] sm:h-[800px]">
              <object 
                data={`${post.media_urls[0]}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`} 
                type="application/pdf" 
                className="absolute inset-0 w-full h-full"
              >
                <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-4">
                  <p className="text-gray-400">Your browser does not support inline PDFs.</p>
                  <a href={post.media_urls[0]} target="_blank" rel="noreferrer" className="px-4 py-2 bg-[hsl(var(--primary))] text-white rounded-lg font-medium hover:bg-[hsl(var(--primary)/0.9)] transition-colors">
                    Download PDF
                  </a>
                </div>
              </object>
            </div>
          ) : (
            <img src={post.media_urls[0]} alt="" loading="lazy" decoding="async" className="w-full object-contain max-h-[600px] bg-black/40" />
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-4 pt-2 border-t border-[hsl(var(--border)/0.5)]">
        <button
          onClick={handleLike}
          className={cn(
            'flex items-center gap-1.5 text-sm transition-all duration-200 py-1.5 px-2 rounded-lg hover:bg-[hsl(var(--muted))]',
            post.user_has_liked ? 'text-rose-500' : 'text-[hsl(var(--muted-foreground))]'
          )}
        >
          <Heart
            className={cn(
              'w-4 h-4 transition-all',
              post.user_has_liked && 'fill-rose-500',
              animateLike && 'animate-heart-beat'
            )}
          />
          <span className="text-xs font-medium">{post.likes_count}</span>
        </button>

        <button
          onClick={() => setShowComments(!showComments)}
          className="flex items-center gap-1.5 text-sm text-[hsl(var(--muted-foreground))] transition-all duration-200 py-1.5 px-2 rounded-lg hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="text-xs font-medium">{post.comments_count}</span>
        </button>

        <div className="flex-1" />

        <div className="flex-1" />
      </div>

      {/* Comments */}
      {showComments && (
        <CommentSection postId={post.id} />
      )}
    </article>
  )
}
