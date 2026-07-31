import { GvacMenuView } from '@/components/gvac/menu-view'
import { redirect } from 'next/navigation'
import { isAdmin, isFaculty } from '@/lib/roles'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function GvacMainPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()

  if (isAdmin(profile?.role)) redirect('/gvac/admin')
  if (isFaculty(profile?.role)) redirect('/gvac/faculty')

  return <GvacMenuView role={profile?.role} />
}
