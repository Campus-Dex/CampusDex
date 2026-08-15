import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { ChatInterface } from './chat-interface'
import { getSessionUser } from '@/lib/auth'

export default async function ChannelPage(props: {
  params: Promise<{ communityId: string; channelId: string }>
}) {
  const params = await props.params;
  const supabase = await createClient()
  const user = await getSessionUser()

  if (!user) redirect('/portal')

  // Channel, members and the initial message page are independent — fetching
  // messages after the others cost a second sequential Supabase round trip.
  const [{ data: channel }, { data: membersResponse }, { data: initialMessages }] = await Promise.all([
    supabase.from('community_channels').select('*').eq('id', params.channelId).single(),
    supabase.from('community_members')
      .select(`
        role,
        joined_at,
        profiles:user_id (
          id,
          full_name,
          avatar_url,
          role
        )
      `)
      .eq('community_id', params.communityId),
    supabase
      .from('community_messages')
      .select(`
        id,
        content,
        created_at,
        user_id,
        profiles:user_id (
          id,
          full_name,
          avatar_url,
          role
        )
      `)
      .eq('channel_id', params.channelId)
      .order('created_at', { ascending: false })
      .limit(50)
  ])

  if (!channel) redirect(`/communities/${params.communityId}`)

  const members = membersResponse || []
  const messages = initialMessages?.reverse() || []

  return (
    <div className="flex-1 flex flex-col h-full bg-[hsl(var(--background)/0.3)]">
      {/* Chat Area & Header & Sidebar */}
      <ChatInterface 
        channelId={params.channelId} 
        initialMessages={messages} 
        currentUser={user}
        channel={channel}
        members={members}
      />
    </div>
  )
}
