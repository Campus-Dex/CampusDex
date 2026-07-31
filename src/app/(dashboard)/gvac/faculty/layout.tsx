import { redirect } from 'next/navigation'
import { getSessionRole, getSessionUser } from '@/lib/auth'
import { canCoordinateGvac } from '@/lib/gvac'

/** Faculty coordinator section — faculty and administrators only. */
export default async function GvacFacultyLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const role = await getSessionRole()
  if (!canCoordinateGvac(role)) redirect('/gvac')

  return <>{children}</>
}
