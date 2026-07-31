import { redirect } from 'next/navigation'
import { getSessionRole, getSessionUser } from '@/lib/auth'
import { isAdmin } from '@/lib/roles'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getSessionUser()

  if (!user) {
    redirect('/portal')
  }

  const role = await getSessionRole()

  if (!isAdmin(role)) {
    redirect('/feed')
  }

  return <>{children}</>
}
