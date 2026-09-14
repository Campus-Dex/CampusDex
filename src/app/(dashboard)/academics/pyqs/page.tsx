import { DashboardContainer } from '@/components/ui/dashboard-container'
import { PyqFolders } from '@/components/academics/pyq-folders'
import { fetchResources } from '@/actions/academics'
import { getSessionProfile } from '@/lib/auth'

export default async function AcademicsPyqsPage() {
  const [{ resources }, profile] = await Promise.all([fetchResources('pyq'), getSessionProfile()])
  return (
    <DashboardContainer title="Previous Year Questions">
      <PyqFolders resources={resources} myCourse={(profile as any)?.course ?? null} />
    </DashboardContainer>
  )
}
