import { redirect } from 'next/navigation'
import { Megaphone } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'

export default async function CommunityRootPage(props: {
  params: Promise<{ communityId: string }>
}) {
  const params = await props.params;
  const supabase = await createClient()

  // Fetch first channel (preferably announcement or first channel by position)
  const { data: channels } = await supabase
    .from('community_channels')
    .select('id, channel_type')
    .eq('community_id', params.communityId)
    .order('position', { ascending: true })
    .limit(1)

  if (channels && channels.length > 0) {
    redirect(`/communities/${params.communityId}/${channels[0].id}`)
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[hsl(var(--background)/0.5)] relative overflow-hidden">
      <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4 shadow-xs border border-emerald-500/20">
        <Megaphone className="w-8 h-8" />
      </div>
      <h3 className="text-xl font-black text-[hsl(var(--foreground))] mb-2">No Sub-groups Yet</h3>
      <p className="text-xs text-[hsl(var(--muted-foreground))] font-medium max-w-sm">
        This community doesn't have any channels or sub-groups set up yet. Community admins can create sub-groups to start messaging.
      </p>
    </div>
  )
}
