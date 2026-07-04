'use client'

import { useState, useTransition } from 'react'
import { Check, X, Star } from 'lucide-react'
import { decideEventAction } from '@/actions/tenancy'

export function ApprovalRow({
  event,
}: {
  event: { id: string; title: string; venue: string | null; startDate: string; isFlagship: boolean }
}) {
  const [pending, startTransition] = useTransition()
  const [done, setDone] = useState<null | 'approved' | 'rejected'>(null)
  const [error, setError] = useState<string | null>(null)

  function decide(decision: 'approved' | 'rejected') {
    setError(null)
    startTransition(async () => {
      const res = await decideEventAction({ eventId: event.id, decision })
      if (res.ok) setDone(decision)
      else setError(res.error)
    })
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-[hsl(var(--border))] p-4 text-sm text-[hsl(var(--muted-foreground))]">
        “{event.title}” was {done}.
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-semibold truncate">{event.title}</span>
          {event.isFlagship && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-600 px-2 py-0.5 text-[11px] font-medium">
              <Star className="w-3 h-3" /> Flagship
            </span>
          )}
        </div>
        <div className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
          {new Date(event.startDate).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          {event.venue ? ` · ${event.venue}` : ''}
        </div>
        {error && <div className="text-xs text-rose-600 mt-1">{error}</div>}
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => decide('rejected')}
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[hsl(var(--border))] px-3 py-2 text-sm font-medium disabled:opacity-50"
        >
          <X className="w-4 h-4" /> Reject
        </button>
        <button
          onClick={() => decide('approved')}
          disabled={pending}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          <Check className="w-4 h-4" /> Approve
        </button>
      </div>
    </div>
  )
}
