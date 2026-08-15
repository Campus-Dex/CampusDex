import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ClientLayout } from './client-layout'
import { getSessionUser } from '@/lib/auth'

export default async function CommunityDetailLayout(props: {
  children: React.ReactNode
  params: Promise<{ communityId: string }>
}) {
  const params = await props.params;
  const { children } = props;

  const supabase = await createClient()
  const user = await getSessionUser()

  if (!user) redirect('/portal')

  // Community details, channels and the caller's role are independent —
  // fetch them in one round trip rather than three.
  const [{ data: community }, { data: channels }, { data: membership }] = await Promise.all([
    supabase.from('communities').select('*, community_members(count)').eq('id', params.communityId).single(),
    supabase.from('community_channels').select('*').eq('community_id', params.communityId).order('position', { ascending: true }),
    supabase
      .from('community_members')
      .select('role')
      .eq('community_id', params.communityId)
      .eq('user_id', user.id)
      .maybeSingle()
  ])

  if (!community) {
    redirect('/communities')
  }

  const isAdmin = membership?.role === 'owner' || membership?.role === 'admin'

  return (
    <ClientLayout community={community} channels={channels || []} isAdmin={isAdmin}>
      {children}
    </ClientLayout>
  )
}
