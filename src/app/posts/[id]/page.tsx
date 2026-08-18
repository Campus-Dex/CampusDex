import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { fetchPostById } from '@/actions/posts'
import { getSessionProfile } from '@/lib/auth'
import { postOgImage } from '@/lib/media'
import { DashboardShell } from '@/app/(dashboard)/dashboard-shell'
import { PostView } from './post-view'
import type { PostWithAuthor } from '@/types/database'

type ClubRef = { name?: string | null }
type SharedPost = PostWithAuthor & {
  user_has_liked?: boolean
  user_has_saved?: boolean
  /** Supabase returns an embedded join as either an object or a one-element array. */
  clubs?: ClubRef | ClubRef[] | null
}

// Deliberately OUTSIDE the (dashboard) group: that layout redirects sessionless
// requests to /portal, which is what link-preview crawlers were scraping instead
// of the post. RLS on posts/profiles allows the anon read this page needs.

function authorName(post: SharedPost) {
  const club = Array.isArray(post.clubs) ? post.clubs[0] : post.clubs
  if (post?.club_id && club?.name) return club.name
  return post?.profiles?.full_name || 'Someone'
}

function summarise(content: string, max = 150) {
  const text = (content || '').replace(/@\[([^\]]+)\]\(mention:[^)]+\)/g, '@$1').replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  return text.slice(0, text.lastIndexOf(' ', max) > 0 ? text.lastIndexOf(' ', max) : max) + '...'
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const { post } = await fetchPostById(id)
  if (!post) return { title: 'Post not found', robots: { index: false, follow: false } }

  // The shared link keeps whatever host it was copied from (tenant subdomains
  // included), so build og:url from the request rather than metadataBase.
  const h = await headers()
  const host = h.get('x-forwarded-host') || h.get('host') || 'campusdex.com'
  const url = `${h.get('x-forwarded-proto') || 'https'}://${host}/posts/${id}`

  const title = `Post by ${authorName(post as SharedPost)}`
  const description = summarise(post.content) || 'Shared from the CampusDex campus feed.'
  const image = postOgImage(post.media_urls)

  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      type: 'article',
      title,
      description,
      url,
      siteName: 'CampusDex',
      ...(image ? { images: [{ url: image, width: 1200, height: 630 }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  }
}

export default async function PostPermalinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [{ post }, profile] = await Promise.all([fetchPostById(id), getSessionProfile()])

  const body = (
    <div className="w-full max-w-2xl mx-auto pb-6 space-y-4">
      {profile ? (
        <Link
          href="/feed"
          className="inline-flex items-center gap-2 p-2.5 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] text-xs font-bold transition-colors shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Feed
        </Link>
      ) : (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 border border-blue-500/20 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div>
            <h1 className="text-sm font-bold text-[hsl(var(--foreground))]">Shared from CampusDex</h1>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
              Log in with your campus account to like, comment and see the full feed.
            </p>
          </div>
          <Link
            href="/portal"
            className="w-full sm:w-auto text-center px-4 py-2.5 rounded-2xl gradient-primary text-white text-xs font-bold shadow-md hover:shadow-lg transition-all shrink-0"
          >
            Log in to CampusDex
          </Link>
        </div>
      )}

      {post ? (
        <PostView post={post as SharedPost} userRole={profile?.role} currentUserId={profile?.id} />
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

  // Signed-in readers keep the usual app chrome; guests get the bare page.
  if (profile) return <DashboardShell profile={profile}>{body}</DashboardShell>
  return <div className="min-h-screen p-4 lg:p-6">{body}</div>
}
