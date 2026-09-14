'use client'

import Link from 'next/link'
import { format } from 'date-fns'
import { MapPin, Calendar, Users, ArrowRight, Trophy, Check, GraduationCap } from 'lucide-react'
import type { EventWithOrganizer } from '@/types/database'

interface EventCardProps {
  event: EventWithOrganizer
  index: number
}

export function EventCard({ event, index }: EventCardProps) {
  const isPast = event.end_date ? new Date(event.end_date) < new Date() : false
  const isFull = event.max_attendees ? (event.registered_count || 0) >= event.max_attendees : false

  return (
    <Link
      href={`/events/${event.id}`}
      className="glass rounded-2xl overflow-hidden card-hover animate-fade-in flex flex-col h-full group border border-[hsl(var(--border)/0.5)] shadow-md"
      style={{ opacity: 0, animationDelay: `${index * 0.05}s` }}
    >
      {/* Banner (Fixed Height/Aspect Ratio) */}
      <div className="w-full relative overflow-hidden aspect-[4/3] bg-[hsl(var(--muted)/0.5)]">
        <img 
          src={event.banner_url || '/default-event-banner.png'} 
          alt="" 
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover block" 
        />
        
        {/* Banner Badges */}
        <div className="absolute top-3 right-3 flex gap-1.5 z-10 flex-wrap justify-end">
          {event.is_faculty_only && (
            <span className="px-2 py-0.5 rounded-full bg-purple-600/90 text-white text-[9.5px] font-extrabold backdrop-blur-md border border-purple-400/30 flex items-center gap-1 shadow-sm">
              <GraduationCap className="w-3 h-3" /> Faculty Only
            </span>
          )}
          {isPast && (
            <span className="px-2 py-0.5 rounded-full bg-black/60 text-white text-[9.5px] font-bold backdrop-blur-md border border-white/10 flex items-center gap-1 shadow-sm">
              <Check className="w-3 h-3 text-emerald-400" /> Completed
            </span>
          )}
          {isFull && !isPast && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500/80 text-white text-[9.5px] font-bold backdrop-blur-md border border-white/10 flex items-center gap-1 shadow-sm">
              Full
            </span>
          )}
        </div>

      </div>

      <div className="p-4 flex flex-col flex-1 space-y-2">
        <div className="flex items-start gap-3">
          {/* Date Badge Pill beside Event Heading */}
          <div className="bg-[#0b2545] dark:bg-blue-950/80 rounded-xl w-[44px] h-[48px] flex flex-col justify-center items-center border border-blue-500/20 shadow-md shrink-0">
            <p className="text-lg font-black text-white leading-none tracking-tighter">{new Date(event.start_date).toLocaleDateString('en-IN', { day: '2-digit', timeZone: 'Asia/Kolkata' })}</p>
            <p className="text-[9px] text-blue-300 uppercase font-extrabold tracking-wider mt-0.5 leading-none">{new Date(event.start_date).toLocaleDateString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' })}</p>
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-extrabold text-base group-hover:text-blue-500 transition-colors leading-tight text-[hsl(var(--foreground))] line-clamp-1">
              {event.title}
            </h3>
            <p className="text-xs text-[hsl(var(--muted-foreground))] font-normal mt-1 line-clamp-1">
              {event.description}
            </p>
          </div>
        </div>

        {/* Bottom metadata row */}
        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[hsl(var(--border)/0.3)] mt-auto">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
            <span className="flex items-center gap-0.5">
              <MapPin className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
              {event.location}
            </span>
            <div className="h-3 w-[1px] bg-[hsl(var(--border))] mx-0.5"></div>
            <span className="flex items-center gap-0.5">
              <Users className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
              {event.registered_count || 0} Attending
            </span>
          </div>

          <div className="flex gap-1 flex-wrap justify-end">
            <span className="px-2 py-1 rounded-full bg-purple-500/10 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 text-[10px] font-bold flex items-center gap-0.5 border border-purple-500/10">
              <Trophy className="w-3 h-3" />
              {event.category || 'Competitive'}
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}
