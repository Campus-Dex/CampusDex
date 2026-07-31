'use client'

import { useState, useEffect } from 'react'
import { Bell, Heart, MessageSquare, Info, Check, AlertCircle, Smartphone } from 'lucide-react'
import { fetchNotifications, markAsRead, markAllAsRead } from '@/actions/notifications'
import { savePushSubscription } from '@/actions/push'
import { createClient } from '@/lib/supabase/client'
import { useSessionUserId } from '@/providers/session-provider'
import { formatRelativeTime } from '@/lib/utils'
import Link from 'next/link'
import type { DbNotification } from '@/types/database'
import { toast } from 'sonner'

export function NotificationBell() {
  const [notifications, setNotifications] = useState<DbNotification[]>([])
  const [isOpen, setIsOpen] = useState(false)
  // Drives the realtime subscription filter below; read from the session
  // context so the bell doesn't cost an auth round trip on every page load.
  const userId = useSessionUserId()
  const [pushPermission, setPushPermission] = useState<NotificationPermission>('default')

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushPermission(Notification.permission)
    }
  }, [])
  const supabase = createClient()

  useEffect(() => {
    async function load() {
      const res = await fetchNotifications()
      if (res.notifications) {
        setNotifications(res.notifications as DbNotification[])
      }
    }
    load()
  }, [])

  useEffect(() => {
    if (!userId) return

    // Subscribe to realtime notifications
    const channel = supabase.channel('realtime_notifications')
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'notifications',
        filter: `user_id=eq.${userId}`
      }, (payload) => {
        const newNotif = payload.new as DbNotification
        setNotifications(prev => [newNotif, ...prev])
        toast(newNotif.title, { description: newNotif.message })
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId])

  const unreadCount = notifications.filter(n => !n.is_read).length

  async function handleMarkRead(id: string) {
    await markAsRead(id)
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n))
  }

  async function handleMarkAllRead() {
    await markAllAsRead()
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
  }

  const getIcon = (type: string) => {
    switch (type) {
      case 'like': return <Heart className="w-4 h-4 text-pink-500" />
      case 'comment': return <MessageSquare className="w-4 h-4 text-blue-500" />
      case 'announcement': return <AlertCircle className="w-4 h-4 text-amber-500" />
      default: return <Info className="w-4 h-4 text-blue-500" />
    }
  }

  async function subscribeToPush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      toast.error('Push notifications are not supported in this browser.')
      return
    }

    try {
      const permission = await Notification.requestPermission()
      setPushPermission(permission)
      
      if (permission === 'granted') {
        const registration = await navigator.serviceWorker.register('/sw.js')
        await navigator.serviceWorker.ready

        const publicVapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
        if (!publicVapidKey) {
          toast.error('VAPID public key is missing in environment.')
          return
        }

        // Convert base64url to Uint8Array for iOS Safari compatibility
        const padding = '='.repeat((4 - publicVapidKey.length % 4) % 4)
        const base64 = (publicVapidKey + padding).replace(/\-/g, '+').replace(/_/g, '/')
        const rawData = window.atob(base64)
        const outputArray = new Uint8Array(rawData.length)
        for (let i = 0; i < rawData.length; ++i) {
          outputArray[i] = rawData.charCodeAt(i)
        }

        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: outputArray
        })

        const result = await savePushSubscription(JSON.parse(JSON.stringify(subscription)))
        if (result?.error) {
          toast.error('Failed to save push subscription.')
        } else {
          toast.success('Native push notifications enabled! 🎉')
        }
      }
    } catch (err) {
      console.error('Failed to subscribe to push:', err)
      toast.error('Could not enable push notifications.')
    }
  }

  return (
    <div className="relative">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="p-2 rounded-xl hover:bg-[hsl(var(--muted))] transition-colors relative text-[hsl(var(--foreground))]"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-[hsl(var(--background))] animate-pulse" />
        )}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-80 bg-[hsl(var(--card))] rounded-2xl shadow-xl border border-[hsl(var(--border))] z-50 overflow-hidden animate-scale-in">
            <div className="p-4 border-b border-[hsl(var(--border)/0.5)] flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-2">
                Notifications
                {unreadCount > 0 && (
                  <span className="bg-blue-500 text-white text-[10px] px-2 py-0.5 rounded-full">
                    {unreadCount} new
                  </span>
                )}
              </h3>
              {unreadCount > 0 && (
                <button 
                  onClick={handleMarkAllRead}
                  className="text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors flex items-center gap-1"
                >
                  <Check className="w-3 h-3" /> Mark all read
                </button>
              )}
            </div>
            
            <div className="max-h-[400px] overflow-y-auto">
              {pushPermission === 'default' && (
                <div className="p-3 bg-blue-500/10 border-b border-blue-500/20 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm text-blue-400">
                    <Smartphone className="w-4 h-4" />
                    <span>Get native push notifications</span>
                  </div>
                  <button 
                    onClick={subscribeToPush}
                    className="text-xs bg-blue-500 text-white px-2 py-1 rounded-lg hover:bg-blue-600 transition-colors whitespace-nowrap"
                  >
                    Enable
                  </button>
                </div>
              )}
              {notifications.length > 0 ? (
                notifications.map(n => (
                  <div 
                    key={n.id} 
                    className={`p-4 border-b border-[hsl(var(--border)/0.3)] last:border-0 hover:bg-[hsl(var(--muted)/0.5)] transition-colors ${!n.is_read ? 'bg-[hsl(var(--muted)/0.3)]' : ''}`}
                    onClick={() => { if (!n.is_read) handleMarkRead(n.id) }}
                  >
                    <div className="flex gap-3">
                      <div className="mt-1">{getIcon(n.type)}</div>
                      <div className="flex-1">
                        {n.link ? (
                          <Link href={n.link} className="block group">
                            <p className="text-sm font-medium group-hover:underline">{n.title}</p>
                            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-relaxed">{n.message}</p>
                          </Link>
                        ) : (
                          <>
                            <p className="text-sm font-medium">{n.title}</p>
                            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-relaxed">{n.message}</p>
                          </>
                        )}
                        <p className="text-[10px] text-[hsl(var(--muted-foreground)/0.7)] mt-2">
                          {formatRelativeTime(n.created_at || new Date().toISOString())}
                        </p>
                      </div>
                      {!n.is_read && (
                        <div className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0 mt-1.5" />
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
                  No notifications yet.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
