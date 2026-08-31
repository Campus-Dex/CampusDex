import { fetchMyTimetable } from '@/actions/classes'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { CalendarDays } from 'lucide-react'
import { TimetableView } from './timetable-view'

export const dynamic = 'force-dynamic'

/**
 * The timetable of the class an admin put this student in — nothing is matched
 * by batch or course, so nobody is ever shown another class's sheet.
 */
export default async function TimetablePage() {
  const { name, imageUrl } = await fetchMyTimetable()

  if (!name) {
    return (
      <DashboardContainer title="Timetable">
        <EmptyState
          icon={CalendarDays}
          title="No class yet"
          description="You haven't been added to a class. Ask an admin to add you, then your timetable shows up here."
        />
      </DashboardContainer>
    )
  }

  return (
    <DashboardContainer title="Timetable" subtitle={name}>
      {imageUrl ? (
        <TimetableView src={imageUrl} />
      ) : (
        <EmptyState
          icon={CalendarDays}
          title="Not uploaded yet"
          description={`The timetable for ${name} hasn't been uploaded yet. Check back soon.`}
        />
      )}
    </DashboardContainer>
  )
}
