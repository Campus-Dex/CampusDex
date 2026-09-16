import { DashboardContainer } from '@/components/ui/dashboard-container'
import { ResourceList } from '@/components/academics/resource-list'
import { fetchResources } from '@/actions/academics'
import { getSessionProfile } from '@/lib/auth'

export default async function AcademicsSyllabusPage() {
  const [{ resources }, profile] = await Promise.all([fetchResources('syllabus'), getSessionProfile()])
  return (
    <DashboardContainer title="Syllabus">
      <ResourceList
        resources={resources}
        myCourse={(profile as any)?.course ?? null}
        searchPlaceholder="Search by subject, e.g. Data Structures"
        emptyText="Your syllabus will show up here once an admin uploads it. Check back soon."
      />
    </DashboardContainer>
  )
}
