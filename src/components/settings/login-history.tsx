'use client'

import { useEffect, useState } from 'react'
import { formatDistanceToNow, format } from 'date-fns'
import { Loader2, Monitor, Smartphone, Tablet, Globe, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { getMySessions, revokeSession, revokeOtherSessions, type ActiveSession } from '@/actions/sessions'
import { parseUserAgent } from '@/lib/user-agent'
import { cn } from '@/lib/utils'

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const

export function LoginHistory() {
  const [sessions, setSessions] = useState<ActiveSession[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [revokingAll, setRevokingAll] = useState(false)

  async function load() {
    const r = await getMySessions()
    if (r.error) toast.error(r.error)
    setSessions(r.sessions)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function handleRevoke(session: ActiveSession) {
    setBusyId(session.id)
    const r = await revokeSession(session.id)
    setBusyId(null)
    if (r.error) return toast.error(r.error)
    setSessions(prev => prev.filter(s => s.id !== session.id))
    toast.success(`Signed out ${parseUserAgent(session.userAgent).label}`)
  }

  async function handleRevokeAll() {
    setRevokingAll(true)
    const r = await revokeOtherSessions()
    setRevokingAll(false)
    if (r.error) return toast.error(r.error)
    setSessions(prev => prev.filter(s => s.isCurrent))
    toast.success(r.count ? `Signed out ${r.count} other device${r.count === 1 ? '' : 's'}` : 'No other devices were signed in')
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading your devices…
      </div>
    )
  }

  if (sessions.length === 0) {
    return <p className="text-xs text-[hsl(var(--muted-foreground))]">No active sessions found.</p>
  }

  const others = sessions.filter(s => !s.isCurrent).length

  return (
    <div>
      <div className="space-y-2">
        {sessions.map(session => {
          const ua = parseUserAgent(session.userAgent)
          const Icon = DEVICE_ICONS[ua.device]
          return (
            <div
              key={session.id}
              className={cn(
                'flex items-center gap-3 p-3 rounded-2xl border',
                session.isCurrent
                  ? 'bg-emerald-500/5 border-emerald-500/30'
                  : 'bg-[hsl(var(--muted)/0.3)] border-[hsl(var(--border)/0.5)]'
              )}
            >
              <div className={cn(
                'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                session.isCurrent ? 'bg-emerald-500/15 text-emerald-500' : 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]'
              )}>
                <Icon className="w-4 h-4" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate flex items-center gap-2">
                  {ua.label}
                  {session.isCurrent && (
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-500 shrink-0">
                      This device
                    </span>
                  )}
                </p>
                <p className="text-xs text-[hsl(var(--muted-foreground))] truncate flex items-center gap-1.5 mt-0.5">
                  {session.ip && (
                    <>
                      <Globe className="w-3 h-3 shrink-0" />
                      <span className="font-mono">{session.ip}</span>
                      <span>·</span>
                    </>
                  )}
                  <span title={format(new Date(session.lastSeenAt), 'dd MMM yyyy, hh:mm a')}>
                    active {formatDistanceToNow(new Date(session.lastSeenAt), { addSuffix: true })}
                  </span>
                </p>
              </div>

              {!session.isCurrent && (
                <button
                  type="button"
                  onClick={() => handleRevoke(session)}
                  disabled={busyId === session.id}
                  className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-500 text-xs font-bold hover:bg-red-500/20 disabled:opacity-50 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                  title="Sign out this device"
                >
                  {busyId === session.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                  Sign out
                </button>
              )}
            </div>
          )
        })}
      </div>

      {others > 0 && (
        <button
          type="button"
          onClick={handleRevokeAll}
          disabled={revokingAll}
          className="mt-4 px-4 py-2 rounded-xl bg-red-500/10 text-red-500 text-xs font-bold hover:bg-red-500/20 disabled:opacity-50 transition-colors flex items-center gap-2 cursor-pointer"
        >
          {revokingAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
          Sign out all other devices ({others})
        </button>
      )}
    </div>
  )
}
