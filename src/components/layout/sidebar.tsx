'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { signOut } from '@/actions/auth'
import { VerifiedBadge } from '@/components/ui/verified-badge'
import {
  Newspaper,
  Users,
  CalendarDays,
  Trophy,
  User,
  Shield,
  Zap,
  ChevronLeft,
  ChevronRight,
  Menu,
  CreditCard,
  BookOpen,
  Settings,
  LogOut,
  Award,
  Briefcase,
  ShoppingBag,
  Heart,
  MessageSquare,
  Megaphone,
  Home,
  Crown,
  Image as ImageIcon,
  Library,
  GraduationCap,
} from 'lucide-react'
import { useState } from 'react'
import { isAdmin, isSuperAdmin, isLibrarian, getRoleLabel, canCreateBanners } from '@/lib/roles'
import { CustomClubIcon } from '@/components/icons/custom-club-icon'
import { motion, AnimatePresence } from 'framer-motion'

// Navigation sequence as requested
const mainNavItems = [
  { href: '/feed', label: 'Home', icon: Home },
  { href: '/events', label: 'Events', icon: CalendarDays },
  { href: '/clubs', label: 'Clubs', icon: CustomClubIcon },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { href: '/wallet', label: 'Wallet', icon: CreditCard },
  { href: '/academics', label: 'Academics', icon: GraduationCap },
  { href: '/library', label: 'Library', icon: Library },
  { href: '/settings', label: 'Settings', icon: Settings },
]

// A librarian is staff for the library and nothing else — they get the desk and
// their own settings, not the campus social app.
const librarianNavItems = [
  { href: '/library', label: 'Library', icon: Library },
  { href: '/settings', label: 'Settings', icon: Settings },
]

function NavLink({ href, label, icon: Icon, isActive, collapsed, onClick, gradient }: {
  href: string, label: string, icon: any, isActive: boolean, collapsed: boolean, onClick?: () => void, gradient?: boolean
}) {
  return (
    <Link
      href={href}
      prefetch={true}
      onClick={onClick}
      className={cn(
        'flex items-center px-3 py-3 rounded-xl transition-all duration-300 group',
        isActive
          ? 'bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 font-semibold shadow-sm'
          : 'text-[hsl(var(--muted-foreground))] hover:text-blue-600 hover:bg-blue-500/5 dark:hover:text-blue-400 dark:hover:bg-blue-500/10',
        collapsed ? 'justify-center px-2' : 'gap-3 px-3'
      )}
    >
      <div className={cn(
        "flex items-center justify-center transition-transform duration-300 shrink-0",
        !isActive && "group-hover:scale-110",
        gradient && !isActive && "text-purple-500"
      )}>
        {gradient ? (
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
            <Icon className="w-4 h-4 text-white flex-shrink-0" />
          </div>
        ) : (
          <Icon className="w-6 h-6 flex-shrink-0" />
        )}
      </div>
      
      <motion.span
        animate={{
          opacity: collapsed ? 0 : 1,
          width: collapsed ? 0 : 'auto',
        }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className={cn(
          "text-sm tracking-wide whitespace-nowrap overflow-hidden origin-left block",
          collapsed ? "w-0 opacity-0" : "w-auto opacity-100"
        )}
      >
        {label}
      </motion.span>
    </Link>
  )
}

function NavSection({ title, collapsed }: { title: string, collapsed: boolean }) {
  return (
    <div className="relative overflow-hidden">
      <motion.div
        animate={{
          opacity: collapsed ? 0 : 1,
          height: collapsed ? 0 : 'auto',
          marginTop: collapsed ? 0 : 16,
        }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="overflow-hidden"
      >
        <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-[hsl(var(--muted-foreground)/0.6)] whitespace-nowrap">
          {title}
        </p>
      </motion.div>
      <motion.div
        animate={{
          opacity: collapsed ? 1 : 0,
          height: collapsed ? 'auto' : 0,
        }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="overflow-hidden"
      >
        <div className="my-2 mx-3 border-t border-[hsl(var(--border)/0.3)]" />
      </motion.div>
    </div>
  )
}

const adminItems = [
  { href: '/admin', label: 'Dashboard', icon: Shield },
]

import type { Profile } from '@/types/database'

interface SidebarProps {
  user: Profile | null
  mobileOpen?: boolean
  setMobileOpen?: (open: boolean) => void
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
}

export function Sidebar({ user, mobileOpen, setMobileOpen, collapsed, setCollapsed }: SidebarProps) {
  const pathname = usePathname()

  const getInitials = (name?: string) => {
    if (!name) return '?'
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
  }

  const userRole = user?.role
  const isCollapsed = collapsed && !mobileOpen

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/')

  const navItems = isLibrarian(userRole) ? librarianNavItems : mainNavItems

  return (
    <>
      {/* Mobile Overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
            onClick={() => setMobileOpen?.(false)}
          />
        )}
      </AnimatePresence>

      <motion.aside
        onMouseEnter={() => {
          if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
            setCollapsed(false)
          }
        }}
        onMouseLeave={() => {
          if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
            setCollapsed(true)
          }
        }}
        animate={{
          width: isCollapsed ? 72 : 252,
        }}
        transition={{ type: 'spring', stiffness: 280, damping: 32 }}
        className={cn(
          'flex flex-col fixed left-0 top-0 h-screen z-50 bg-[hsl(var(--card))] border-r border-[hsl(var(--border)/0.8)] shadow-2xl rounded-r-[2rem] overflow-hidden transition-transform duration-300 ease-in-out',
          isCollapsed ? 'w-[72px]' : 'w-[252px]',
          !mobileOpen ? '-translate-x-full lg:translate-x-0' : 'translate-x-0'
        )}
      >
      {/* Mini Profile */}
      <div className={cn(
        "flex items-center border-b border-[hsl(var(--border)/0.3)] mb-2 min-h-[80px] transition-all duration-300",
        isCollapsed ? "justify-center px-3 py-4" : "p-4 pr-3 pb-4"
      )}>
        {user && (
          <Link 
            href="/profile" 
            onClick={() => setMobileOpen?.(false)}
            className={cn(
              "flex items-center hover:bg-[hsl(var(--muted))] p-2 rounded-2xl transition-all duration-300 w-full overflow-hidden",
              isCollapsed ? "justify-center" : "gap-4"
            )}
          >
            {/* Avatar Container */}
            <motion.div
              animate={{
                width: isCollapsed ? 40 : 56,
                height: isCollapsed ? 40 : 56,
              }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              className={cn(
                "flex-shrink-0 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center text-[hsl(var(--muted-foreground))] font-bold border-2 border-blue-500/80 dark:border-blue-400/80 shadow-md overflow-hidden relative",
                isCollapsed ? "w-10 h-10" : "w-14 h-14"
              )}
            >
              {user.avatar_url ? (
                <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <motion.span 
                  animate={{ scale: isCollapsed ? 0.75 : 1 }}
                  transition={{ duration: 0.3, ease: 'easeInOut' }}
                  className="text-lg font-bold"
                >
                  {getInitials(user.full_name)}
                </motion.span>
              )}
            </motion.div>

            {/* Profile Text Details */}
            <motion.div
              animate={{
                opacity: isCollapsed ? 0 : 1,
                width: isCollapsed ? 0 : 'auto',
              }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              className={cn(
                "flex flex-col overflow-hidden min-w-0 origin-left",
                isCollapsed ? "w-0 opacity-0" : "w-auto opacity-100"
              )}
            >
              <span className="text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-1.5 whitespace-nowrap min-w-0">
                <span className="truncate">{user.full_name}</span>
                {user.is_verified && <VerifiedBadge type={user.verification_type} className="flex-shrink-0" />}
              </span>
              {isAdmin(user.role) ? (
                <span className={cn(
                  'text-[11px] font-semibold truncate uppercase tracking-widest mt-0.5 flex items-center gap-1 whitespace-nowrap',
                  isSuperAdmin(user.role) ? 'text-amber-400' : 'text-primary',
                )}>
                  {isSuperAdmin(user.role) && <Crown className="w-3 h-3 shrink-0" />}
                  {getRoleLabel(user.role)}
                </span>
              ) : isLibrarian(user.role) ? (
                <span className="text-[11px] font-medium truncate text-primary uppercase tracking-widest mt-0.5 whitespace-nowrap">Librarian</span>
              ) : user.role === 'faculty' ? (
                <span className="text-[11px] font-medium truncate text-primary uppercase tracking-widest mt-0.5 whitespace-nowrap">Faculty</span>
              // ) : user.role === 'alumni' ? (
              //   <span className="text-[11px] font-medium truncate text-emerald-500 uppercase tracking-widest mt-0.5">Alumni</span>
              ) : (
                <span className="text-xs text-[hsl(var(--muted-foreground))] font-medium truncate whitespace-nowrap">
                  {user.username ? `@${user.username}` : user.roll_no ? `@${user.roll_no}` : ''}
                </span>
              )}
            </motion.div>
          </Link>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-2 space-y-2 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink key={item.href} {...item} isActive={isActive(item.href)} collapsed={isCollapsed}
            onClick={() => setMobileOpen?.(false)} />
        ))}

        {/* Banner manager — granted faculty only; admins use the admin panel. */}
        {!isAdmin(userRole) && canCreateBanners(user) && (
          <NavLink href="/banners" label="Banners" icon={ImageIcon} isActive={isActive('/banners')}
            collapsed={isCollapsed} onClick={() => setMobileOpen?.(false)} />
        )}

        {/* Admin */}
        {isAdmin(userRole) && (
          <>
            <NavSection title={isSuperAdmin(userRole) ? 'Super Admin' : 'Admin'} collapsed={isCollapsed} />
            {adminItems.map((item) => (
              <NavLink key={item.href} {...item} isActive={isActive(item.href)} collapsed={isCollapsed}
                onClick={() => setMobileOpen?.(false)} />
            ))}
          </>
        )}
      </nav>
    </motion.aside>
    </>
  )
}
