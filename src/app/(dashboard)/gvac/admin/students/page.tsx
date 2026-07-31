import { DashboardContainer } from '@/components/ui/dashboard-container'
import { listAdminCourses, listGvacStudents } from '@/actions/gvac-admin'
import { GvacBackButton } from '@/components/gvac/back-button'
import { AdminStudentsClient } from './client'

export const dynamic = 'force-dynamic'

export default async function AdminStudentsPage() {
  const [students, courses] = await Promise.all([listGvacStudents(), listAdminCourses()])

  return (
    <DashboardContainer
      backButton={<GvacBackButton href="/gvac/admin" label="Back to Administration" />}
      title="Students"
      subtitle="GVAC status for every student — submitted, allocated, waitlisted or yet to participate."
    >
      <AdminStudentsClient initialStudents={students as any[]} courses={courses} />
    </DashboardContainer>
  )
}

