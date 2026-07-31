import { redirect } from 'next/navigation'
import { getSessionRole, getSessionUser } from '@/lib/auth'
import { canManageGvac } from '@/lib/gvac'

/** GVAC administration — administrators and super admins only. */
export default async function GvacAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const role = await getSessionRole()
  if (!canManageGvac(role)) redirect('/gvac')

  return <>{children}</>
}
