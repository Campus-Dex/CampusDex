'use client'

import { useState, useEffect } from 'react'
import { Bell } from 'lucide-react'
import { fetchNotifications } from '@/actions/notifications'
import { useSessionUserId } from '@/providers/session-provider'
import Link from 'next/link'
import type { DbNotification } from '@/types/database'
import { toast } from 'sonner'

export function NotificationBell() {
  const [notifications, setNotifications] = useState<DbNotification[]>([])
  const userId = useSessionUserId()

  // Polling, not a realtime channel: this bell mounts on every dashboard
  // page for every logged-in user, so a channel per user would burn
  // through Supabase free tier's 200 concurrent Realtime connection cap
  // almost immediately at scale.
  useEffect(() => {
    if (!userId) return

    let latestId: string | undefined

    async function load(isFirstLoad: boolean) {
      const res = await fetchNotifications()
      if (!res.notifications) return
      const list = res.notifications as DbNotification[]
      if (!isFirstLoad && list[0] && list[0].id !== latestId) {
        toast(list[0].title, { description: list[0].message })
      }
      latestId = list[0]?.id
      setNotifications(list)
    }

    load(true)
    // Gated on visibility for the same reason the feed poll is: this bell
    // mounts on every dashboard page, so every backgrounded tab was firing a
    // full server-action invocation forever, stacking concurrent renders into
    // one isolate until it 1102'd.
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      load(false)
    }, 60_000)
    return () => clearInterval(interval)
  }, [userId])

  const unreadCount = notifications.filter(n => !n.is_read).length

  return (
    <Link 
      href="/notifications"
      className="p-2 rounded-xl hover:bg-[hsl(var(--muted))] transition-colors relative text-[hsl(var(--foreground))] block"
      title="Notifications"
    >
      <Bell className="w-5 h-5" />
      {unreadCount > 0 && (
        <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-[hsl(var(--background))] animate-pulse" />
      )}
    </Link>
  )
}
