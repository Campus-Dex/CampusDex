import { getCoordinatedCourses } from '@/actions/gvac-faculty'
import { FacultyCertificatesClient } from './client'

export const dynamic = 'force-dynamic'

export default async function FacultyCertificatesPage() {
  const courses = await getCoordinatedCourses()
  return <FacultyCertificatesClient courses={courses} />
}
