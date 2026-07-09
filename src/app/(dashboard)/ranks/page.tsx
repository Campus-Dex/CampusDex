import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getLevelFromXP } from '@/lib/constants'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { RankProgression } from '@/components/ranks/rank-progression'

export default async function RanksPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/portal')

  const { data: profile } = await supabase
    .from('profiles')
    .select('xp_points, level')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/portal')

  const currentLevel = profile.level || getLevelFromXP(profile.xp_points || 0)

  return (
    <div className="space-y-6">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 rounded-full border border-[hsl(var(--border))] bg-card px-3 py-1.5 text-xs font-semibold text-[hsl(var(--muted-foreground))] transition-colors hover:bg-[hsl(var(--muted))]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to profile
        </Link>
      </div>
      <RankProgression currentLevel={currentLevel} />
    </div>
  )
}
