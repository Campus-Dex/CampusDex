'use client'

import { useState, useEffect, useId } from 'react'
import { addComment, fetchComments, fetchCommentById, deleteComment } from '@/actions/posts'
import { createClient } from '@/lib/supabase/client'
import { formatRelativeTime, getInitials } from '@/lib/utils'
import { getStageTitle } from '@/lib/constants'
import { Send, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'
import type { CommentWithAuthor } from '@/types/database'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import { useSessionUserId, useSessionProfile } from '@/providers/session-provider'
import { isAdmin } from '@/lib/roles'

interface CommentSectionProps {
  postId: string
  currentUserId?: string
  userRole?: string
  onCommentCountChange?: (delta: number) => void
}

export function CommentSection({ postId, currentUserId, userRole, onCommentCountChange }: CommentSectionProps) {
  const [comments, setComments] = useState<CommentWithAuthor[]>([])
  const [newComment, setNewComment] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  // Realtime topics are global: `supabase.channel(topic)` hands back the
  // EXISTING channel when the name matches. Two CommentSections for one post
  // (feed list + reel modal, say) therefore shared a channel, and the second
  // one's `.on('postgres_changes', ...)` threw "cannot add callbacks ... after
  // `subscribe()`" straight into the route error boundary. Name it per instance.
  // React 19's useId is `«r0»`; strip it to word chars for the topic name.
  const channelId = useId().replace(/\W/g, '')

  const sessionUserId = useSessionUserId()
  const sessionProfile = useSessionProfile()
  const activeUserId = currentUserId || sessionUserId
  const activeRole = userRole || sessionProfile?.role

  useEffect(() => {
    async function load() {
      const result = await fetchComments(postId)
      setComments((result.comments || []) as CommentWithAuthor[])
      setLoading(false)
    }
    load()
  }, [postId])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel(`public:post_comments:${postId}:${channelId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments', filter: `post_id=eq.${postId}` }, async (payload) => {
        if (payload.eventType === 'INSERT') {
          // Verify we don't already have this comment (if we just added it ourselves)
          setComments((prev: any) => {
            if (prev.find((c: any) => c.id === payload.new.id)) return prev
            return prev
          })
          const { comment } = await fetchCommentById(payload.new.id)
          if (comment) {
            setComments((prev: any) => {
              if (prev.find((c: any) => c.id === comment.id)) return prev
              return [...prev, comment as CommentWithAuthor]
            })
          }
        } else if (payload.eventType === 'DELETE') {
          setComments((prev: any) => prev.filter((c: any) => c.id !== payload.old.id))
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [postId, channelId])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!newComment.trim() || submitting) return

    setSubmitting(true)
    const result = await addComment(postId, newComment) as any

    if (result.error) {
      toast.error(result.error)
    } else if (result.data) {
      setComments(prev => [...prev, result.data as CommentWithAuthor])
      setNewComment('')
      onCommentCountChange?.(1)
      toast.success('+5 XP! 💬')
    }
    setSubmitting(false)
  }

  async function handleDelete(commentId: string) {
    if (!window.confirm('Are you sure you want to delete this comment?')) return
    if (deletingId) return

    setDeletingId(commentId)
    try {
      const result = await deleteComment(commentId)
      if (result.error) {
        toast.error(result.error)
      } else {
        setComments(prev => prev.filter(c => c.id !== commentId))
        onCommentCountChange?.(-1)
        toast.success('Comment deleted')
      }
    } catch (err) {
      toast.error('Failed to delete comment')
    } finally {
      setDeletingId(null)
    }
  }

  function canDelete(comment: CommentWithAuthor) {
    if (!activeUserId) return false
    const isAuthor = comment.user_id === activeUserId || comment.author_id === activeUserId || comment.profiles?.id === activeUserId
    const isUserAdmin = isAdmin(activeRole)
    return Boolean(isAuthor || isUserAdmin)
  }

  return (
    <div className="mt-3 pt-3 border-t border-[hsl(var(--border)/0.5)] space-y-3 animate-fade-in">
      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--muted-foreground))]" />
        </div>
      ) : (
        <>
          {comments.map(comment => (
            <div key={comment.id} className="flex gap-2.5 animate-fade-in group">
              <Link href={`/profile/${comment.profiles?.username || comment.profiles?.roll_no || comment.profiles?.id}`}>
                <div className="w-7 h-7 rounded-full gradient-primary flex items-center justify-center text-white text-[10px] font-semibold flex-shrink-0">
                  {comment.profiles?.avatar_url ? (
                    <img src={comment.profiles.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
                  ) : (
                    getInitials(comment.profiles?.full_name || 'U')
                  )}
                </div>
              </Link>
              <div className="flex-1 bg-[hsl(var(--muted))] rounded-xl px-3 py-2 relative group/comment">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold flex items-center gap-1">
                      {comment.profiles?.full_name}
                      {comment.profiles?.is_verified && <VerifiedBadge type={comment.profiles?.verification_type} iconClassName="w-3.5 h-3.5" />}
                    </span>
                    <span className="text-[10px] text-[hsl(var(--muted-foreground))]">{formatRelativeTime(comment.created_at || new Date().toISOString())}</span>
                  </div>
                  {canDelete(comment) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(comment.id)}
                      disabled={deletingId === comment.id}
                      className="text-[hsl(var(--muted-foreground))] hover:text-rose-500 p-1 rounded-md transition-colors opacity-70 hover:opacity-100 disabled:opacity-50"
                      title="Delete comment"
                      aria-label="Delete comment"
                    >
                      {deletingId === comment.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-500" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
                <p className="text-xs text-[hsl(var(--foreground)/0.9)] mt-0.5 whitespace-pre-wrap break-words">{comment.content}</p>
              </div>
            </div>
          ))}
        </>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={newComment}
          onChange={e => setNewComment(e.target.value)}
          placeholder="Write a comment..."
          className="flex-1 px-3 py-2 rounded-xl bg-[hsl(var(--muted))] border border-transparent text-xs text-[hsl(var(--foreground))] placeholder:text-[hsl(var(--muted-foreground)/0.5)] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring)/0.5)] transition-all"
        />
        <button
          type="submit"
          disabled={!newComment.trim() || submitting}
          className="p-2 rounded-xl gradient-primary text-white disabled:opacity-50 transition-opacity"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>
    </div>
  )
}
