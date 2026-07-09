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

  // Dark-navy stage per the design spec — scoped to this page only.
  return (
    <div className="-m-4 min-h-screen bg-[#081326] text-white sm:-m-6 lg:-m-8">
      <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-white/70 transition-colors hover:bg-white/[0.08]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to profile
        </Link>
      </div>
      <RankProgression currentLevel={currentLevel} />
    </div>
  )
}
