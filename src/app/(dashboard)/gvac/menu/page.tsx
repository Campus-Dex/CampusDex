import { GvacMenuView } from '@/components/gvac/menu-view'
import { redirect } from 'next/navigation'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function GvacMenuPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()

  return <GvacMenuView role={profile?.role} />
}
