import { fetchPosts } from '@/actions/posts'
import { FeedClient } from '@/components/feed/feed-client'
import type { PostWithAuthor } from '@/types/database'

export default async function FeedPage() {
  const { posts = [], userRole = 'user' } = await fetchPosts()

  return (
    <FeedClient
      initialPosts={(posts || []) as PostWithAuthor[]}
      initialUserRole={userRole || 'user'}
    />
  )
}
