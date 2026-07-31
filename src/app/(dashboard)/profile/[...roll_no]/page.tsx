import { notFound } from 'next/navigation'
import { ProfileView } from '@/components/profile/profile-view'
import { sanitizeFilterValue } from '@/lib/sanitize'
import { getSessionUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'

export default async function PublicProfilePage({ params }: { params: Promise<{ roll_no: string[] | string }> }) {
  const { roll_no } = await params

  const supabase = await createClient()
  const user = await getSessionUser()

  // Reconstruct the roll number if it was split by the catch-all dynamic route
  const rawRollNo = Array.isArray(roll_no) ? roll_no.join('/') : roll_no
  const ident = sanitizeFilterValue(rawRollNo)

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .or(`roll_no.eq."${ident}",username.eq."${ident}"`)
    .single()

  if (!profile) notFound()

  const p = profile as any
  const isOwnProfile = user?.id === p.id

  return <ProfileView profile={p} isOwnProfile={isOwnProfile} />
}
