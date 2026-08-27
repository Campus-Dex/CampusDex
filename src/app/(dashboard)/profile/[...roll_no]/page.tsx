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

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ident)

  const { data: profile } = isUuid
    ? await supabase.from('profiles').select('*').or(`id.eq."${ident}",username.eq."${ident}",roll_no.eq."${ident}"`).maybeSingle()
    : await supabase.from('profiles').select('*').or(`roll_no.eq."${ident}",username.eq."${ident}"`).maybeSingle()

  // An unconfirmed signup has no public presence until it verifies the address.
  if (!profile || !(profile as any).email_confirmed) notFound()

  const p = profile as any
  const isOwnProfile = user?.id === p.id

  return <ProfileView profile={p} isOwnProfile={isOwnProfile} />
}
