'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Heart, MessageSquare, AlertCircle, Info, Check, 
  Smartphone, Trash2, CheckCheck, ExternalLink, ArrowLeft 
} from 'lucide-react'
import { fetchNotifications, markAsRead, markAllAsRead, clearAllNotifications } from '@/actions/notifications'
import { savePushSubscription, sendTestPushToSelf } from '@/actions/push'
import { pushSupported, registerAndSubscribe } from '@/lib/push-client'
import { useSessionUserId } from '@/providers/session-provider'
import { formatRelativeTime } from '@/lib/utils'
import Link from 'next/link'
import type { DbNotification } from '@/types/database'
import { toast } from 'sonner'

export default function NotificationsPage() {
  const userId = useSessionUserId()
  const [notifications, setNotifications] = useState<DbNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [pushPermission, setPushPermission] = useState<NotificationPermission>('default')
  const [isEnablingPush, setIsEnablingPush] = useState(false)
  const [isClearing, setIsClearing] = useState(false)
  const [isTestingPush, setIsTestingPush] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushPermission(Notification.permission)
    }
  }, [])

  useEffect(() => {
    if (!userId) return

    async function load() {
      setLoading(true)
      try {
        const res = await fetchNotifications()
        if (res.notifications) {
          setNotifications(res.notifications as DbNotification[])
        }
      } catch (err) {
        console.error('Failed to fetch notifications:', err)
        toast.error('Failed to load notifications')
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [userId])

  const unreadCount = notifications.filter(n => !n.is_read).length

  async function handleMarkRead(id: string) {
    await markAsRead(id)
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n))
  }

  async function handleMarkAllRead() {
    try {
      await markAllAsRead()
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })))
      toast.success('All notifications marked as read')
    } catch (err) {
      toast.error('Failed to mark all as read')
    }
  }

  async function handleClearAll() {
    if (!notifications.length) return
    setIsClearing(true)
    try {
      await clearAllNotifications()
      setNotifications([])
      toast.success('All notifications cleared')
    } catch (err) {
      toast.error('Failed to clear notifications')
    } finally {
      setIsClearing(false)
    }
  }

  async function subscribeToPush() {
    if (!pushSupported()) {
      toast.error('Push notifications are not supported in this browser.')
      return
    }

    setIsEnablingPush(true)
    try {
      const permission = await Notification.requestPermission()
      setPushPermission(permission)

      if (permission !== 'granted') {
        toast.error('Notifications are blocked. Allow them for this site in your browser settings.')
        return
      }

      const subscription = await registerAndSubscribe()
      const result = await savePushSubscription(JSON.parse(JSON.stringify(subscription)))
      if (result?.error) {
        toast.error('Failed to save push subscription.')
      } else {
        toast.success('Native push notifications enabled! 🎉')
      }
    } catch (err) {
      console.error('Failed to subscribe to push:', err)
      toast.error('Could not enable push notifications.')
    } finally {
      setIsEnablingPush(false)
    }
  }

  async function handleTestPush() {
    setIsTestingPush(true)
    try {
      // Make sure this device is registered before asking the server to push to it.
      if (pushSupported() && Notification.permission === 'granted') {
        const subscription = await registerAndSubscribe()
        await savePushSubscription(JSON.parse(JSON.stringify(subscription)))
      }
      const result = await sendTestPushToSelf()
      if (result?.sent) {
        toast.success(`Test push sent to ${result.sent} device${result.sent > 1 ? 's' : ''}.`)
      } else {
        toast.error(result?.error ? `Push failed: ${result.error}` : 'Push failed.')
      }
    } catch (err) {
      console.error('Test push failed:', err)
      toast.error('Could not send a test notification.')
    } finally {
      setIsTestingPush(false)
    }
  }

  const getIcon = (type: string) => {
    switch (type) {
      case 'like':
        return (
          <div className="w-10 h-10 rounded-2xl bg-pink-500/10 text-pink-500 flex items-center justify-center shrink-0 shadow-sm border border-pink-500/20">
            <Heart className="w-5 h-5 fill-pink-500/20" />
          </div>
        )
      case 'comment':
        return (
          <div className="w-10 h-10 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0 shadow-sm border border-blue-500/20">
            <MessageSquare className="w-5 h-5 fill-blue-500/20" />
          </div>
        )
      case 'announcement':
        return (
          <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0 shadow-sm border border-amber-500/20">
            <AlertCircle className="w-5 h-5" />
          </div>
        )
      default:
        return (
          <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0 shadow-sm border border-purple-500/20">
            <Info className="w-5 h-5" />
          </div>
        )
    }
  }

  return (
    <div className="w-full max-w-2xl mx-auto text-[hsl(var(--foreground))] pt-1 sm:pt-2 pb-6 px-3 sm:px-6 space-y-4">
      
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-3 py-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/feed"
            className="p-2.5 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] transition-colors shrink-0 shadow-sm"
            title="Back to Feed"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>

          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight truncate">Notifications</h1>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-blue-500 text-white text-[11px] font-bold shadow-sm shrink-0">
                {unreadCount}
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="p-2.5 sm:px-3.5 sm:py-2 rounded-2xl bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] text-xs font-bold text-[hsl(var(--foreground))] transition-all flex items-center gap-1.5 border border-[hsl(var(--border))] shadow-sm"
              title="Mark All as Read"
            >
              <CheckCheck className="w-4 h-4 text-blue-500" />
              <span className="hidden sm:inline">Mark All Read</span>
            </button>
          )}

          {notifications.length > 0 && (
            <button
              onClick={handleClearAll}
              disabled={isClearing}
              className="p-2.5 sm:px-3.5 sm:py-2 rounded-2xl bg-[hsl(var(--card))] hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-500 text-xs font-bold text-[hsl(var(--muted-foreground))] transition-all flex items-center gap-1.5 border border-[hsl(var(--border))] shadow-sm disabled:opacity-50"
              title="Clear All Notifications"
            >
              <Trash2 className="w-4 h-4 text-red-500" />
              <span className="hidden sm:inline">Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Native Push Notification Banner */}
      {pushPermission !== 'granted' && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-purple-500/10 border border-blue-500/20 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-500 text-white flex items-center justify-center shrink-0 shadow-md">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[hsl(var(--foreground))]">Enable Native Push Notifications</h3>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-normal">
                {pushPermission === 'denied'
                  ? 'Notifications are blocked for this site. Allow them in your browser settings, then tap below.'
                  : 'Receive instant alerts on your lock screen for post likes and campus announcements.'}
              </p>
            </div>
          </div>
          <button
            onClick={subscribeToPush}
            disabled={isEnablingPush}
            className="w-full sm:w-auto px-4 py-2.5 rounded-2xl gradient-primary text-white text-xs font-bold transition-all shadow-md hover:shadow-lg shrink-0 disabled:opacity-50"
          >
            {isEnablingPush ? 'Enabling...' : 'Enable Notifications'}
          </button>
        </motion.div>
      )}

      {pushPermission === 'granted' && (
        <button
          onClick={handleTestPush}
          disabled={isTestingPush}
          className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] text-xs font-bold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] transition-all shadow-sm disabled:opacity-50 flex items-center gap-2"
        >
          <Smartphone className="w-4 h-4 text-blue-500" />
          {isTestingPush ? 'Sending…' : 'Send a test notification to this device'}
        </button>
      )}

      {/* Notifications List Feed */}
      <div className="space-y-2">
        {loading ? (
          <div className="py-12 text-center text-sm text-[hsl(var(--muted-foreground))] animate-pulse">
            Loading notifications...
          </div>
        ) : notifications.length > 0 ? (
          <AnimatePresence>
            <div className="divide-y divide-[hsl(var(--border)/0.5)]">
              {notifications.map((n) => (
                <motion.div
                  key={n.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  onClick={() => { if (!n.is_read) handleMarkRead(n.id) }}
                  className={`group relative py-3.5 px-2 transition-all duration-200 cursor-pointer ${
                    !n.is_read
                      ? 'bg-blue-500/5 dark:bg-blue-500/10 rounded-2xl'
                      : 'hover:bg-[hsl(var(--muted)/0.4)] rounded-2xl'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    {getIcon(n.type)}
                    
                    <div className="flex-1 min-w-0 pr-2">
                      {n.link ? (
                        <Link href={n.link} className="block">
                          <h4 className="text-sm font-bold text-[hsl(var(--foreground))] group-hover:text-blue-500 transition-colors flex items-center gap-1.5 leading-snug">
                            <span>{n.title}</span>
                            <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </h4>
                          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-relaxed">
                            {n.message}
                          </p>
                        </Link>
                      ) : (
                        <>
                          <h4 className="text-sm font-bold text-[hsl(var(--foreground))] leading-snug">{n.title}</h4>
                          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-relaxed">
                            {n.message}
                          </p>
                        </>
                      )}
                      
                      <span className="inline-block text-[11px] font-medium text-[hsl(var(--muted-foreground)/0.7)] mt-1.5">
                        {formatRelativeTime(n.created_at || new Date().toISOString())}
                      </span>
                    </div>

                    {!n.is_read && (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0 mt-1.5 animate-pulse" />
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          </AnimatePresence>
        ) : (
          <div className="py-16 text-center space-y-1">
            <h3 className="text-base font-extrabold text-[hsl(var(--foreground))]">All Caught Up!</h3>
            <p className="text-xs text-[hsl(var(--muted-foreground))] max-w-sm mx-auto">
              You don't have any notifications at the moment.
            </p>
          </div>
        )}
      </div>

    </div>
  )
}
