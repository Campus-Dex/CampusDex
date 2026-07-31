'use client'

import Link from 'next/link'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { cn } from '@/lib/utils'
import {
  Award,
  BarChart3,
  BookOpen,
  ChevronRight,
  ClipboardCheck,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  ListOrdered,
  SlidersHorizontal,
  UserCog,
  Users,
} from 'lucide-react'

export interface GvacMenuOption {
  href: string
  label: string
  desc: string
  icon: React.ComponentType<{ className?: string }>
}

const ADMIN_OPTIONS: GvacMenuOption[] = [
  {
    href: '/gvac/admin/dashboard',
    label: 'Dashboard',
    desc: 'Overview, seat utilisation, timeline & window status.',
    icon: LayoutDashboard,
  },
  {
    href: '/gvac/admin/courses',
    label: 'Courses',
    desc: 'Create, edit, manage and publish GVAC courses.',
    icon: BookOpen,
  },
  {
    href: '/gvac/admin/requests',
    label: 'Preference Requests',
    desc: 'Review student ranked choices & allocate seats manually or automatically.',
    icon: ListOrdered,
  },
  {
    href: '/gvac/admin/allocations',
    label: 'Allocations',
    desc: 'View all allocated, waitlisted, dropped and completed student records.',
    icon: GraduationCap,
  },
  {
    href: '/gvac/admin/students',
    label: 'Students',
    desc: 'Browse student directory, track preference status & filter cohorts.',
    icon: Users,
  },
  {
    href: '/gvac/admin/faculty',
    label: 'Faculty',
    desc: 'Manage faculty coordinators and assign course coordinators.',
    icon: UserCog,
  },
  {
    href: '/gvac/admin/attendance',
    label: 'Attendance',
    desc: 'Monitor, mark and manage student attendance for all courses.',
    icon: ClipboardCheck,
  },
  {
    href: '/gvac/admin/reports',
    label: 'Reports',
    desc: 'Seat utilisation analytics, department reports & export data.',
    icon: BarChart3,
  },
  {
    href: '/gvac/admin/certificates',
    label: 'Certificates Designer',
    desc: 'Upload custom certificate templates, adjust font styles & issue certificates.',
    icon: Award,
  },
  {
    href: '/gvac/admin/settings',
    label: 'Settings',
    desc: 'Configure preference window, required choices & auto-allocation rules.',
    icon: SlidersHorizontal,
  },
]

const FACULTY_OPTIONS: GvacMenuOption[] = [
  {
    href: '/gvac/faculty/dashboard',
    label: 'Dashboard',
    desc: 'Faculty coordinator overview & quick course statistics.',
    icon: LayoutDashboard,
  },
  {
    href: '/gvac/faculty/courses',
    label: 'My Courses',
    desc: 'Courses assigned to you as coordinator.',
    icon: BookOpen,
  },
  {
    href: '/gvac/faculty/attendance',
    label: 'Attendance',
    desc: 'Mark and manage student attendance per session.',
    icon: ClipboardCheck,
  },
  {
    href: '/gvac/faculty/resources',
    label: 'Resources',
    desc: 'Upload and manage course study materials and links.',
    icon: FolderOpen,
  },
  {
    href: '/gvac/faculty/certificates',
    label: 'Certificates',
    desc: 'Issue course completion certificates for assigned courses.',
    icon: Award,
  },
]

const STUDENT_OPTIONS: GvacMenuOption[] = [
  {
    href: '/gvac/dashboard',
    label: 'Dashboard',
    desc: 'GVAC status overview, welcome & timeline.',
    icon: LayoutDashboard,
  },
  {
    href: '/gvac/preferences',
    label: 'Course Preferences',
    desc: 'Select and rank your top 4 course choices.',
    icon: ListOrdered,
  },
  {
    href: '/gvac/my-courses',
    label: 'My Courses',
    desc: 'View your allocated course, schedule & coordinator details.',
    icon: BookOpen,
  },
  {
    href: '/gvac/attendance',
    label: 'Attendance',
    desc: 'Track your session attendance history.',
    icon: ClipboardCheck,
  },
  {
    href: '/gvac/resources',
    label: 'Resources',
    desc: 'Access course study materials, guides & links.',
    icon: FolderOpen,
  },
  {
    href: '/gvac/certificates',
    label: 'Certificates',
    desc: 'Download your course completion certificates.',
    icon: Award,
  },
]

export function GvacMenuView({ role }: { role?: string | null }) {
  const options =
    role === 'admin' || role === 'superadmin'
      ? ADMIN_OPTIONS
      : role === 'faculty'
        ? FACULTY_OPTIONS
        : STUDENT_OPTIONS

  const title =
    role === 'admin' || role === 'superadmin'
      ? 'GVAC Administration'
      : role === 'faculty'
        ? 'GVAC Faculty Portal'
        : 'GVAC Student Portal'

  const subtitle =
    role === 'admin' || role === 'superadmin'
      ? 'Manage courses, preferences, allocations, reports, and settings'
      : role === 'faculty'
        ? 'Manage your courses, attendance, resources, and rosters'
        : 'Explore courses, submit preferences, view attendance and certificates'

  return (
    <DashboardContainer title={title} subtitle={subtitle} className="max-w-3xl">
      <div className="space-y-4 animate-fade-in w-full">
        {options.map((t) => {
          const Icon = t.icon
          return (
            <Link
              key={t.href}
              href={t.href}
              className="w-full text-left glass rounded-3xl p-4 sm:p-5 border border-[hsl(var(--border)/0.5)] hover:bg-[hsl(var(--muted)/0.5)] transition-all flex items-center justify-between shadow-md hover:scale-[1.005] group"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-105">
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-base text-[hsl(var(--foreground))] group-hover:text-blue-500 transition-colors">
                    {t.label}
                  </h4>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[hsl(var(--muted-foreground))] group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0 ml-3" />
            </Link>
          )
        })}
      </div>
    </DashboardContainer>
  )
}
