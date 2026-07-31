import { DashboardContainer } from '@/components/ui/dashboard-container'
import { listAdminCourses, listFacultyOptions } from '@/actions/gvac-admin'
import { GvacBackButton } from '@/components/gvac/back-button'
import { AdminCoursesClient } from './client'

export const dynamic = 'force-dynamic'

export default async function AdminCoursesPage() {
  const [courses, faculty] = await Promise.all([listAdminCourses(), listFacultyOptions()])

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="Course Management"
      subtitle="Create GVAC courses, assign faculty coordinators and control seat capacity."
    >
      <AdminCoursesClient initialCourses={courses} faculty={faculty as any[]} />
    </DashboardContainer>
  )
}

