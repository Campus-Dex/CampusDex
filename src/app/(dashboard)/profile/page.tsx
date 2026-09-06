import { redirect } from 'next/navigation'
import { ProfileViewLazy } from '@/components/profile/profile-view-lazy'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export default async function ProfilePage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()

  if (!profile) redirect('/portal')

  return <ProfileViewLazy profile={profile} isOwnProfile={true} />
}
