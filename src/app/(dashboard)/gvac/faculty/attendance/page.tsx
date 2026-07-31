import { getCoordinatedCourses } from '@/actions/gvac-faculty'
import { FacultyAttendanceClient } from './client'

export const dynamic = 'force-dynamic'

export default async function FacultyAttendancePage() {
  const courses = await getCoordinatedCourses()
  return <FacultyAttendanceClient courses={courses} />
}
