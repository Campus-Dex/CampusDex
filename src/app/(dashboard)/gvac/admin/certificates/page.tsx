import { redirect } from 'next/navigation'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Panel } from '@/components/gvac/controls'
import { listGvacCourses } from '@/actions/gvac'
import { isAdmin } from '@/lib/roles'
import { GvacBackButton } from '@/components/gvac/back-button'
import { BookOpen } from 'lucide-react'
import { AdminCertificatesClient } from './client'
import { getSessionProfile, getSessionUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function AdminCertificatesPage() {
  const user = await getSessionUser()
  if (!user) redirect('/portal')

  const profile = await getSessionProfile()
  if (!isAdmin(profile?.role)) redirect('/gvac')

  const courses = await listGvacCourses({ includeDrafts: true })

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Admin Portal" />}
      title="Certificate Designer & Issuing"
      subtitle="Upload custom certificate templates, align student text placement, customize fonts course-by-course & issue certificates."
    >
      {courses.length === 0 ? (
        <Panel>
          <EmptyState
            icon={BookOpen}
            title="No courses found"
            description="Create and publish courses first to design certificate templates and issue certificates."
          />
        </Panel>
      ) : (
        <AdminCertificatesClient courses={courses} />
      )}
    </DashboardContainer>
  )
}
