import { redirect } from 'next/navigation'
import { fetchPosts } from '@/actions/posts'
import { FeedClient } from '@/components/feed/feed-client'
import { getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import type { PostWithAuthor } from '@/types/database'

export default async function FeedPage() {
  // Eight separate places send a signed-in user to /feed after login. Guarding
  // the destination covers all of them; patching the callers would not.
  if (isLibrarian(await getSessionRole())) redirect('/library')

  const { posts = [], userRole = 'user' } = await fetchPosts()

  return (
    <FeedClient
      initialPosts={(posts || []) as PostWithAuthor[]}
      initialUserRole={userRole || 'user'}
    />
  )
}
