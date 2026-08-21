'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { ChevronLeft, Activity } from 'lucide-react'
import { fetchActiveUsers } from '@/actions/admin'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { EmptyState } from '@/components/ui/empty-state'
import { ListSkeleton } from '@/components/ui/skeleton'
import { Pagination } from '@/components/ui/pagination'
import { getInitials, formatRelativeTime, cn } from '@/lib/utils'

const WINDOWS = [
  { label: 'Today', days: 1 },
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
]

const PER_PAGE = 25

/** One row of active_users_detail() — see migrations/175_active_users_detail.sql */
type ActiveUser = {
  id: string
  full_name: string
  username: string | null
  avatar_url: string | null
  role: string | null
  department: string | null
  college: string | null
  roll_no: string | null
  actions: number
  last_active: string
  last_action: string | null
}

export default function ActiveUsersPage() {
  const [days, setDays] = useState(7)
  const [users, setUsers] = useState<ActiveUser[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  // The window buttons set `loading`/`page` themselves — doing it here would be a
  // setState inside the effect body, which cascades renders.
  useEffect(() => {
    let stale = false
    fetchActiveUsers(days).then(res => {
      if (stale) return
      setUsers(res.users || [])
      setLoading(false)
    })
    return () => { stale = true }
  }, [days])

  function switchWindow(next: number) {
    if (next === days) return
    setLoading(true)
    setPage(1)
    setDays(next)
  }

  const pageUsers = users.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  return (
    <DashboardContainer
      title="Active Users"
      subtitle="Everyone who did something in the app during the selected window, most recent first."
      backButton={
        <Link href="/admin" className="p-2 -ml-2 rounded-xl hover:bg-[hsl(var(--muted))] transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </Link>
      }
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2">
          {WINDOWS.map(w => (
            <button
              key={w.days}
              onClick={() => switchWindow(w.days)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors",
                days === w.days
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                  : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]'
              )}
            >
              {w.label}
            </button>
          ))}
        </div>
        {!loading && (
          <p className="text-xs text-[hsl(var(--muted-foreground))]">
            {users.length} active user{users.length !== 1 ? 's' : ''}
          </p>
        )}
      </div>

      {loading ? (
        <ListSkeleton />
      ) : users.length === 0 ? (
        <EmptyState icon={Activity} title="No activity yet" description="Nobody used the app in this window." />
      ) : (
        <>
        <div className="glass rounded-2xl overflow-hidden">
          {pageUsers.map(user => (
            <Link
              key={user.id}
              href={`/profile/${user.username || user.roll_no || user.id}`}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-b border-[hsl(var(--border)/0.3)] last:border-0 hover:bg-[hsl(var(--muted)/0.3)] transition-colors"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center text-white text-sm font-semibold shrink-0">
                  {user.avatar_url ? <img src={user.avatar_url} alt="" className="w-full h-full rounded-full object-cover" /> : getInitials(user.full_name)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{user.full_name}</p>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">
                    {user.username ? `@${user.username} · ` : ''}
                    {user.roll_no ? `${user.roll_no} · ` : ''}
                    {user.department || 'No dept'}
                    {user.role && user.role !== 'student' && user.role !== 'user' ? ` · ${user.role}` : ''}
                  </p>
                  {user.last_action && (
                    <p className="text-xs text-[hsl(var(--muted-foreground))]/70 truncate mt-0.5">{user.last_action}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-4 shrink-0 sm:justify-end">
                <span className="text-xs font-semibold text-emerald-500 whitespace-nowrap">
                  {user.actions} action{user.actions !== 1 ? 's' : ''}
                </span>
                <span className="text-xs text-[hsl(var(--muted-foreground))] whitespace-nowrap">
                  {formatRelativeTime(user.last_active)}
                </span>
              </div>
            </Link>
          ))}
        </div>
        <Pagination
          page={page}
          total={users.length}
          perPage={PER_PAGE}
          onChange={p => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
        />
        </>
      )}
    </DashboardContainer>
  )
}
