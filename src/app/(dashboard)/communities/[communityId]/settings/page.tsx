import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { SettingsForm } from './settings-form'

export default async function CommunitySettingsPage(props: {
  params: Promise<{ communityId: string }>
}) {
  const params = await props.params;
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/portal')

  // Fetch community details
  const { data: community } = await supabase
    .from('communities')
    .select('*')
    .eq('id', params.communityId)
    .single()

  if (!community) {
    redirect('/communities')
  }

  // Check if owner or admin
  const { data: membership } = await supabase
    .from('community_members')
    .select('role')
    .eq('community_id', params.communityId)
    .eq('user_id', user.id)
    .single()

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const isSystemAdmin = profile?.role === 'admin' || profile?.role === 'superadmin'
  const isCommunityAdmin = membership?.role === 'owner' || membership?.role === 'admin'

  if (!isSystemAdmin && !isCommunityAdmin) {
    redirect(`/communities/${params.communityId}`)
  }

  // Fetch available clubs for linking
  let clubsQuery = supabase.from('clubs').select('id, name, logo_url, description')
  
  if (!isSystemAdmin) {
    clubsQuery = clubsQuery.eq('leader_id', user.id)
  }
  
  const { data: clubs } = await clubsQuery

  return (
    <SettingsForm 
      community={community} 
      clubs={clubs || []} 
    />
  )
}
