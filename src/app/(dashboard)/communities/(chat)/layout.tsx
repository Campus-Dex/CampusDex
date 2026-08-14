import { redirect } from 'next/navigation'
import { CommunitiesPane } from './communities-pane'
import { getSessionProfile, getSessionUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ensureClubCommunitiesExist } from '@/actions/communities'

export default async function CommunitiesLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const user = await getSessionUser()

  if (!user) redirect('/portal')

  // Run club community sync asynchronously in the background so it never blocks page rendering
  ensureClubCommunitiesExist().catch(err => console.error('Background club sync error:', err))

  // Fetch profile, memberships, and public communities in parallel
  const [profile, myMembershipsRes, publicCommunitiesRes] = await Promise.all([
    getSessionProfile(),
    supabase
      .from('community_members')
      .select(`
        community_id,
        communities (
          id,
          name,
          description,
          avatar_url,
          community_type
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
        community_type
      `)
      .eq('is_private', false)
      .order('created_at', { ascending: false })
  ])

  const userRole = profile?.role || 'student'
  const isAdmin = userRole === 'admin' || userRole === 'superadmin'

  let myCommunities: any[] = []
  let availableCommunities: any[] = []

  if (isAdmin) {
    // For System Admins, fetch all communities in one query
    const { data: allCommunities } = await supabase
      .from('communities')
      .select(`
        id,
        name,
        description,
        avatar_url,
        community_type
      `)
      .order('created_at', { ascending: false })

    myCommunities = allCommunities || []
    availableCommunities = []
  } else {
    myCommunities = myMembershipsRes.data?.map(m => m.communities).filter(Boolean) || []
    const myCommunityIds = new Set(myCommunities.map((c: any) => c.id))

    const isStudent = userRole === 'student'
    availableCommunities = publicCommunitiesRes.data?.filter(c => {
      if (myCommunityIds.has(c.id)) return false
      if (isStudent && (c.community_type === 'club' || c.community_type === 'cell')) return false
      return true
    }) || []
  }

  return (
    <div className="flex h-[calc(100vh-6.5rem)] w-full overflow-hidden relative">
      <CommunitiesPane 
        myCommunities={myCommunities} 
        availableCommunities={availableCommunities} 
        userRole={userRole}
      />
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {children}
      </div>
    </div>
  )
}
