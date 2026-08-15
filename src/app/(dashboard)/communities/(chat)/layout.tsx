import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { CommunitiesPane } from './communities-pane'
import { getSessionProfile, getSessionUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

async function CommunitiesPaneData() {
  const supabase = await createClient()
  const user = await getSessionUser()

  if (!user) redirect('/portal')

  // All three are independent — one round trip instead of three.
  const [{ data: myMemberships }, { data: publicCommunities }, profile] = await Promise.all([
    supabase
      .from('community_members')
      .select(`
        community_id,
        communities (
          id,
          name,
          description,
          avatar_url,
          community_members(count)
        )
      `)
      .eq('user_id', user.id),
    supabase
      .from('communities')
      .select(`
        id,
        name,
        description,
        avatar_url,
        community_members(count)
      `)
      .eq('is_private', false)
      .order('created_at', { ascending: false }),
    getSessionProfile(),
  ])

  const myCommunities = myMemberships?.map(m => m.communities) || []
  const myCommunityIds = new Set(myCommunities.map((c: any) => c.id))
  const availableCommunities = publicCommunities?.filter(c => !myCommunityIds.has(c.id)) || []

  return (
    <CommunitiesPane
      myCommunities={myCommunities}
      availableCommunities={availableCommunities}
      userRole={profile?.role || 'student'}
    />
  )
}

// Layout stays synchronous on purpose: an `await` here blocks every nested
// segment from starting its own queries, which is what turned one navigation
// into a chain of sequential Supabase round trips. Suspending the pane instead
// lets the community layout and channel page fetch concurrently with it.
export default function CommunitiesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[calc(100vh-6.5rem)] w-full overflow-hidden relative">
      <Suspense
        fallback={
          <div className="shrink-0 hidden md:flex w-[320px] lg:w-[360px] border-r border-[hsl(var(--border)/0.5)] bg-[hsl(var(--card))]" />
        }
      >
        <CommunitiesPaneData />
      </Suspense>
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {children}
      </div>
    </div>
  )
}
