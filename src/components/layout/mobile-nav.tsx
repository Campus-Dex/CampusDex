'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { Home, CalendarDays, Trophy } from 'lucide-react'
import { CustomUsersIcon } from '@/components/icons/custom-users-icon'
import { CustomClubIcon } from '@/components/icons/custom-club-icon'
import { motion } from 'framer-motion'

const primaryNavItems = [
  { href: '/feed', label: 'Home', icon: Home },
  { href: '/events', label: 'Events', icon: CalendarDays },
  { href: '/clubs', label: 'Clubs', icon: CustomClubIcon },
  { href: '/communities', label: 'Communities', icon: CustomUsersIcon },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
]

export function MobileNav() {
  const pathname = usePathname()

  const activeIndex = primaryNavItems.findIndex(
    (item) => pathname === item.href || pathname.startsWith(item.href + '/')
  )

  return (
    <nav className="lg:hidden fixed inset-x-0 bottom-5 mx-auto z-50 max-w-[360px] w-[calc(100%-2rem)] bg-[hsl(var(--card))/0.85] dark:bg-[hsl(var(--card))/0.75] backdrop-blur-2xl backdrop-saturate-150 border border-[hsl(var(--border)/0.5)] rounded-full shadow-[0_12px_36px_rgba(0,0,0,0.18)] px-1.5 py-1.5 transition-all">
      <div className="flex items-center justify-between w-full">
        {primaryNavItems.map((item, index) => {
          const isActive = index === activeIndex

          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              className="flex items-center justify-center relative flex-1"
            >
              <div className="relative flex items-center justify-center w-full max-w-[60px] h-10">
                {isActive && (
                  <motion.div
                    layoutId="active-nav-pill"
                    className="absolute inset-0 bg-blue-500 rounded-full shadow-[0_4px_12px_rgba(59,130,246,0.3)]"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
                <span
                  className={cn(
                    "relative z-10 flex items-center justify-center transition-colors duration-300 pointer-events-none select-none",
                    isActive ? "text-white" : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                  )}
                >
                  <item.icon className="w-6 h-6 stroke-[1.8] transition-all duration-300" />
                </span>
              </div>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
