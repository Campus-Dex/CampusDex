'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as Lucide from 'lucide-react'
import { Menu, X, LogOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { signOut } from '@/actions/auth'
import { ROLE_LABELS, type SystemRole } from '@/lib/rbac/roles'
import type { NavGroup } from '@/lib/rbac/navigation'

/**
 * Dynamic dashboard chrome. Receives the fully-resolved, permission-filtered
 * navigation from the server layout and renders it — the client never decides
 * what a user may see; it only paints what the RBAC layer already decided.
 */

type IconName = string

// Resolve a lucide icon by name with a safe fallback (icon set names vary by
// version, so we never crash on a missing glyph).
function Icon({ name, className }: { name: IconName; className?: string }) {
  const Cmp = (Lucide as Record<string, unknown>)[name] as React.ComponentType<{ className?: string }> | undefined
  const Fallback = Lucide.Circle
  const C = Cmp ?? Fallback
  return <C className={className} />
}

interface AppShellUser {
  fullName: string
  email: string
  avatarUrl: string | null
  role: SystemRole
}

export function AppShell({
  navGroups,
  user,
  children,
}: {
  navGroups: NavGroup[]
  user: AppShellUser
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  const nav = (
    <nav className="flex flex-col gap-6 p-4">
      <div className="px-2">
        <div className="text-lg font-black tracking-tight">CampusDex</div>
        <div className="text-[11px] uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
          {ROLE_LABELS[user.role]}
        </div>
      </div>

      {navGroups.map((group) => (
        <div key={group.section} className="space-y-1">
          <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
            {group.label}
          </div>
          {group.items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/')
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-[hsl(var(--primary)/0.12)] text-[hsl(var(--primary))]'
                    : 'text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]',
                )}
              >
                <Icon name={item.icon} className="w-[18px] h-[18px]" />
                {item.label}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen flex">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:flex-col w-64 shrink-0 border-r border-[hsl(var(--border))] sticky top-0 h-screen overflow-y-auto">
        {nav}
        <UserFooter user={user} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 bg-[hsl(var(--background))] border-r border-[hsl(var(--border))] overflow-y-auto">
            <div className="flex justify-end p-2">
              <button onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="w-5 h-5" />
              </button>
            </div>
            {nav}
            <UserFooter user={user} />
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="md:hidden flex items-center gap-3 border-b border-[hsl(var(--border))] p-3 sticky top-0 bg-[hsl(var(--background))] z-30">
          <button onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-black">CampusDex</span>
        </header>
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}

function UserFooter({ user }: { user: AppShellUser }) {
  return (
    <div className="mt-auto border-t border-[hsl(var(--border))] p-4 flex items-center gap-3">
      <div className="w-9 h-9 rounded-full bg-[hsl(var(--muted))] flex items-center justify-center text-sm font-bold overflow-hidden">
        {user.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          user.fullName.charAt(0).toUpperCase()
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium truncate">{user.fullName}</div>
        <div className="text-xs text-[hsl(var(--muted-foreground))] truncate">{user.email}</div>
      </div>
      <form action={signOut}>
        <button aria-label="Sign out" className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]">
          <LogOut className="w-[18px] h-[18px]" />
        </button>
      </form>
    </div>
  )
}
