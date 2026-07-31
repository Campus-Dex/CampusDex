import { redirect } from 'next/navigation'
import { ProfileView } from '@/components/profile/profile-view'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export default async function ProfilePage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()

  if (!profile) redirect('/portal')

  return <ProfileView profile={profile} isOwnProfile={true} />
}
