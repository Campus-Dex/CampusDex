'use client'

import { useEffect, useState } from 'react'
import { formatDistanceToNow, format } from 'date-fns'
import { Loader2, CheckCircle2, XCircle, Info, Globe, Monitor, Smartphone, Tablet } from 'lucide-react'
import { getMySignInActivity, type SignInAttempt } from '@/actions/sessions'
import { parseUserAgent } from '@/lib/user-agent'
import { cn } from '@/lib/utils'

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const

// How each auth.* event reads to the person it happened to. Anything not listed
// falls back to the log's own description, so a newly added auth action still
// shows up rather than silently vanishing from their security history.
const EVENTS: Record<string, { label: string; tone: 'success' | 'failure' | 'neutral' }> = {
  'auth.login': { label: 'Signed in', tone: 'success' },
  'auth.otp_verified': { label: 'Verified sign-in code', tone: 'success' },
  'auth.signup': { label: 'Account created', tone: 'success' },
  'auth.login_failed': { label: 'Failed sign-in attempt', tone: 'failure' },
  'auth.login_blocked': { label: 'Sign-in blocked', tone: 'failure' },
  'auth.otp_failed': { label: 'Incorrect sign-in code', tone: 'failure' },
  'auth.logout': { label: 'Signed out', tone: 'neutral' },
  'auth.session_revoked': { label: 'Signed out another device', tone: 'neutral' },
  'auth.password_change': { label: 'Password changed', tone: 'neutral' },
  'auth.password_reset': { label: 'Password reset', tone: 'neutral' },
  'auth.password_reset_request': { label: 'Password reset requested', tone: 'neutral' },
  'auth.otp_resent': { label: 'Sign-in code resent', tone: 'neutral' },
}

const TONES = {
  success: { Icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
  failure: { Icon: XCircle, color: 'text-red-500', bg: 'bg-red-500/10' },
  neutral: { Icon: Info, color: 'text-[hsl(var(--muted-foreground))]', bg: 'bg-[hsl(var(--muted))]' },
} as const

type Filter = 'all' | 'success' | 'failure'

export function SignInActivity() {
  const [attempts, setAttempts] = useState<SignInAttempt[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    getMySignInActivity().then(r => {
      setAttempts(r.attempts)
      setLoading(false)
    })
  }, [])

  const toneOf = (a: SignInAttempt) => EVENTS[a.action]?.tone ?? 'neutral'
  const shown = filter === 'all' ? attempts : attempts.filter(a => toneOf(a) === filter)
  const failures = attempts.filter(a => toneOf(a) === 'failure').length

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading your sign-in activity…
      </div>
    )
  }

  if (attempts.length === 0) {
    return <p className="text-xs text-[hsl(var(--muted-foreground))]">No sign-in activity recorded yet.</p>
  }

  const filters: Array<[Filter, string]> = [
    ['all', `All (${attempts.length})`],
    ['success', 'Successful'],
    ['failure', `Failed (${failures})`],
  ]

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        {filters.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
              filter === value
                ? 'gradient-primary text-white border-transparent shadow-sm'
                : 'bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="text-xs text-[hsl(var(--muted-foreground))]">Nothing to show for this filter.</p>
      ) : (
        <div className="space-y-2">
          {shown.map(attempt => {
            const event = EVENTS[attempt.action]
            const tone = TONES[toneOf(attempt)]
            const ua = parseUserAgent(attempt.userAgent)
            const DeviceIcon = DEVICE_ICONS[ua.device]
            return (
              <div
                key={attempt.id}
                className="flex items-start gap-3 p-3 rounded-2xl bg-[hsl(var(--muted)/0.3)] border border-[hsl(var(--border)/0.5)]"
              >
                <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', tone.bg)}>
                  <tone.Icon className={cn('w-4 h-4', tone.color)} />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {event?.label ?? attempt.description}
                  </p>
                  {attempt.reason && (
                    <p className="text-xs text-red-500 truncate mt-0.5">{attempt.reason}</p>
                  )}
                  <p className="text-xs text-[hsl(var(--muted-foreground))] truncate flex items-center gap-1.5 mt-0.5">
                    <DeviceIcon className="w-3 h-3 shrink-0" />
                    <span>{ua.label}</span>
                    {attempt.ip && (
                      <>
                        <span>·</span>
                        <Globe className="w-3 h-3 shrink-0" />
                        <span className="font-mono">{attempt.ip}</span>
                      </>
                    )}
                  </p>
                </div>

                <p
                  className="text-[10px] text-[hsl(var(--muted-foreground))] whitespace-nowrap shrink-0 mt-1"
                  title={format(new Date(attempt.createdAt), 'dd MMM yyyy, hh:mm a')}
                >
                  {formatDistanceToNow(new Date(attempt.createdAt), { addSuffix: true })}
                </p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
