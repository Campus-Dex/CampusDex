'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { Home, CalendarDays, Users, Trophy } from 'lucide-react'
import { CustomUsersIcon } from '@/components/icons/custom-users-icon'
import { CustomClubIcon } from '@/components/icons/custom-club-icon'

const primaryNavItems = [
  { href: '/feed', label: 'Home', icon: Home },
  { href: '/events', label: 'Events', icon: CalendarDays },
  { href: '/clubs', label: 'Clubs', icon: CustomClubIcon },
  { href: '/communities', label: 'Communities', icon: CustomUsersIcon },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
]

export function MobileNav() {
  const pathname = usePathname()

  return (
    <nav className="lg:hidden fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[360px] w-[calc(100%-2rem)] bg-[hsl(var(--card))] border border-[hsl(var(--border)/0.5)] rounded-full shadow-[0_12px_30px_rgba(0,0,0,0.15)] px-1.5 py-1.5 backdrop-blur-md">
      <div className="flex items-center justify-between w-full">
        {primaryNavItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              className="flex items-center justify-center relative flex-1"
            >
              {isActive ? (
                <div className="flex items-center justify-center bg-blue-500 text-white rounded-full py-2 px-6 shadow-[0_4px_12px_rgba(59,130,246,0.3)] transition-all duration-300 animate-scale-in">
                  <item.icon className="w-6 h-6 stroke-[2.5]" />
                </div>
              ) : (
                <div className="flex items-center justify-center p-2.5 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-all duration-200">
                  <item.icon className="w-6 h-6 stroke-[1.8]" />
                </div>
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
