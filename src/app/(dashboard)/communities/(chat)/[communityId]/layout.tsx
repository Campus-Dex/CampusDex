import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ClientLayout } from './client-layout'
import { getSessionUser, getSessionProfile } from '@/lib/auth'

export default async function CommunityDetailLayout(props: {
  children: React.ReactNode
  params: Promise<{ communityId: string }>
}) {
  const params = await props.params;
  const { children } = props;

  const supabase = await createClient()
  const user = await getSessionUser()

  if (!user) redirect('/portal')

  // Fetch community details, channels, members, and user profile in parallel
  const [{ data: community }, { data: channels }, { data: membersResponse }, profile] = await Promise.all([
    supabase.from('communities').select('*').eq('id', params.communityId).single(),
    supabase.from('community_channels').select('*').eq('community_id', params.communityId).order('position', { ascending: true }),
    supabase.from('community_members')
      .select(`
        role,
        joined_at,
        profiles:user_id (
          id,
          full_name,
          email,
          avatar_url,
          role
        )
      `)
      .eq('community_id', params.communityId),
    getSessionProfile()
  ])

  if (!community) {
    redirect('/communities')
  }

  const members = membersResponse || []

  // Check role: System admins/superadmins automatically have full admin permissions
  const isSystemAdmin = profile?.role === 'admin' || profile?.role === 'superadmin'
  const membership = members.find((m: any) => m.profiles?.id === user.id || m.user_id === user.id)
  const isAdmin = isSystemAdmin || membership?.role === 'owner' || membership?.role === 'admin'

  return (
    <ClientLayout community={community} channels={channels || []} members={members} isAdmin={isAdmin}>
      {children}
    </ClientLayout>
  )
}
