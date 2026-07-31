import { redirect } from 'next/navigation'
import { listGvacCourses } from '@/actions/gvac'
import { isAdmin } from '@/lib/roles'
import { AdminCertificatesClient } from './client'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function AdminCertificatesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()
  if (!isAdmin(profile?.role)) redirect('/gvac')

  const courses = await listGvacCourses({ includeDrafts: true })

  return <AdminCertificatesClient courses={courses} />
}
