'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import {
  Award,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LayoutGrid,
  ListOrdered,
  SlidersHorizontal,
  UserCog,
  Users,
} from 'lucide-react'

interface GvacTab {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  /** Section index routes are prefixes of their children — match exactly. */
  exact?: boolean
}

/**
 * GVAC is three different products behind one name — a student ranks
 * preferences, a coordinator marks attendance, an administrator allocates
 * seats — so each role gets its own tab set.
 *
 * These are UX only; every route re-checks the role server-side.
 */
const STUDENT_TABS: GvacTab[] = [
  { href: '/gvac', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/gvac/preferences', label: 'Course Preferences', icon: ListOrdered },
  { href: '/gvac/my-courses', label: 'My Courses', icon: BookOpen },
  { href: '/gvac/attendance', label: 'Attendance', icon: ClipboardCheck },
  { href: '/gvac/resources', label: 'Resources', icon: FolderOpen },
  { href: '/gvac/certificates', label: 'Certificates', icon: Award },
  { href: '/gvac/menu', label: 'All Options', icon: LayoutGrid },
]

const FACULTY_TABS: GvacTab[] = [
  { href: '/gvac/faculty', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/gvac/faculty/courses', label: 'My Courses', icon: BookOpen },
  { href: '/gvac/faculty/attendance', label: 'Attendance', icon: ClipboardCheck },
  { href: '/gvac/faculty/resources', label: 'Resources', icon: FolderOpen },
  { href: '/gvac/faculty/certificates', label: 'Certificates', icon: Award },
  { href: '/gvac/menu', label: 'All Options', icon: LayoutGrid },
]

const ADMIN_TABS: GvacTab[] = [
  { href: '/gvac/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/gvac/admin/courses', label: 'Courses', icon: BookOpen },
  { href: '/gvac/admin/requests', label: 'Preference Requests', icon: ListOrdered },
  { href: '/gvac/admin/allocations', label: 'Allocations', icon: GraduationCap },
  { href: '/gvac/admin/students', label: 'Students', icon: Users },
  { href: '/gvac/admin/faculty', label: 'Faculty', icon: UserCog },
  { href: '/gvac/admin/reports', label: 'Reports', icon: BarChart3 },
  { href: '/gvac/admin/settings', label: 'Settings', icon: SlidersHorizontal },
  { href: '/gvac/admin/menu', label: 'All Options', icon: LayoutGrid },
]

export function GvacTabRail({ role }: { role?: string | null }) {
  const pathname = usePathname()

  const tabs =
    role === 'admin' || role === 'superadmin'
      ? ADMIN_TABS
      : role === 'faculty'
        ? FACULTY_TABS
        : STUDENT_TABS

  const isActive = (tab: GvacTab) =>
    tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(tab.href + '/')

  return (
    <nav
      aria-label="GVAC sections"
      className="glass rounded-2xl p-1.5 overflow-x-auto scrollbar-none"
    >
      <ul className="flex items-center gap-1 min-w-max">
        {tabs.map((tab) => {
          const active = isActive(tab)

          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                prefetch
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors duration-200',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)/0.6)]'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="gvac-tab-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-blue-500/10 dark:bg-blue-500/15"
                  />
                )}
                <tab.icon className="w-4 h-4 shrink-0 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
