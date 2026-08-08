'use client'

import { useState, useEffect, useRef } from 'react'
import { fetchEvents } from '@/actions/events'
import { EventCard } from '@/components/events/event-card'
import { EventFeed } from '@/components/events/event-feed'
import { CalendarDays, CalendarX2, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import type { EventWithOrganizer } from '@/types/database'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { CardGridSkeleton } from '@/components/ui/skeleton'
import { isAdmin, isClubLeader } from '@/lib/roles'

const baseFilters = [
  { value: 'all', label: 'All' },
  { value: 'club-organized', label: 'Club Organized' },
  { value: 'past', label: 'Past' },
  { value: 'my-events', label: 'My Events' },
]

interface EventsClientProps {
  initialEvents: EventWithOrganizer[]
  clubs: any[]
  userRole: string | null
}

export function EventsClient({ initialEvents, userRole }: EventsClientProps) {
  const [events, setEvents] = useState<EventWithOrganizer[]>(initialEvents)
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const filterCache = useRef<Record<string, EventWithOrganizer[]>>({
    all: initialEvents,
  })

  const isFacultyOrAdmin = userRole === 'faculty' || isAdmin(userRole)
  const filters = isFacultyOrAdmin
    ? [...baseFilters.slice(0, 1), { value: 'faculty-only', label: '🎓 Faculty Only' }, ...baseFilters.slice(1)]
    : baseFilters

  useEffect(() => {
    // Instant response: use cached filter results if available
    if (filterCache.current[filter]) {
      setEvents(filterCache.current[filter])
      return
    }

    async function load() {
      setLoading(true)
      const result = await fetchEvents(filter)
      const fetchedEvents = (result.events || []) as EventWithOrganizer[]
      filterCache.current[filter] = fetchedEvents
      setEvents(fetchedEvents)
      setLoading(false)
    }
    load()
  }, [filter])

  const headerAction = (isAdmin(userRole) || isClubLeader(userRole) || userRole === 'faculty') && (
    <Link
      href="/events/create"
      className="flex items-center gap-1.5 px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs sm:text-sm font-bold transition-colors shadow-lg shadow-blue-500/20 whitespace-nowrap"
    >
      <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
      <span>Create</span>
    </Link>
  )

  return (
    <DashboardContainer 
      compactHeader
      title={
        <div className="flex items-center gap-2.5">
          <CalendarDays className="w-7 h-7 sm:w-8.5 sm:h-8.5 text-blue-500 stroke-[2.5]" />
          <span className="text-3xl sm:text-4xl font-black">Events</span>
        </div>
      }
      action={headerAction}
    >
      {/* Filters Row */}
      <div className="inline-flex bg-[hsl(var(--muted)/0.5)] rounded-2xl p-1 border border-[hsl(var(--border)/0.3)] shadow-sm shrink-0 w-full sm:w-auto gap-1 mb-2 animate-fade-in overflow-hidden">
        {filters.map(f => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "flex-1 sm:flex-initial text-center px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 whitespace-nowrap cursor-pointer",
              filter === f.value
                ? "bg-[hsl(var(--background))] text-blue-600 shadow-sm dark:text-blue-400"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filter === 'highlights' ? (
        <div className="max-w-3xl mx-auto">
          <EventFeed />
        </div>
      ) : loading ? (
        <CardGridSkeleton />
      ) : events.length === 0 ? (
        <EmptyState 
          icon={CalendarX2} 
          title="No events found" 
          description={filter === 'my-events' ? "You haven't registered for any events yet." : 'Check back later for new events.'} 
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((event, i) => (
            <EventCard key={event.id} event={event} index={i} />
          ))}
        </div>
      )}
    </DashboardContainer>
  )
}
