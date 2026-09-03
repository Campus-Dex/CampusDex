'use client'

import { useEffect, useState } from 'react'
import { BookmarkPlus, Clock, Search, X } from 'lucide-react'
import { toast } from 'sonner'

import { searchBooks } from '@/actions/library/catalog'
import { cancelHold, fetchHoldQueue, placeHold } from '@/actions/library/reservations'
import type { BookWithCounts, ReservationView } from '@/types/library'

import { Action, BookCode, Cell, Field, PrimaryButton, Section, Spinner } from './library-ui'

/**
 * The hold queue. Students do not browse the catalogue in CampusDex, so every
 * hold is placed here — someone asks at the desk for a book that is all out and
 * the librarian queues them for it.
 */
export function HoldsPanel() {
  const [holds, setHolds] = useState<ReservationView[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)

  const reload = () => setTick(t => t + 1)

  useEffect(() => {
    fetchHoldQueue().then(res => {
      if (res.error) toast.error(res.error)
      setHolds(res.holds)
      setLoading(false)
    })
  }, [tick])

  const ready = holds.filter(h => h.status === 'ready')
  const pending = holds.filter(h => h.status === 'pending')

  return (
    <div className="space-y-8">
      <PlaceHoldForm onPlaced={reload} />

      {loading ? (
        <Spinner />
      ) : (
        <>
          {/* Physically on the hold shelf, waiting to be collected. This is the
              list the desk checks when someone walks in. */}
          <Section title={`Ready for pickup (${ready.length})`} icon={Clock}>
            {ready.length === 0 ? (
              <Empty>Nothing waiting on the hold shelf.</Empty>
            ) : (
              ready.map(h => <HoldRow key={h.id} hold={h} busy={busy} setBusy={setBusy} onDone={reload} />)
            )}
          </Section>

          <Section title={`Waiting in the queue (${pending.length})`} icon={BookmarkPlus}>
            {pending.length === 0 ? (
              <Empty>Nobody is queued for anything.</Empty>
            ) : (
              pending.map(h => <HoldRow key={h.id} hold={h} busy={busy} setBusy={setBusy} onDone={reload} />)
            )}
          </Section>
        </>
      )}
    </div>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-[hsl(var(--muted-foreground))]">{children}</p>
)

function HoldRow({ hold, busy, setBusy, onDone }: {
  hold: ReservationView
  busy: string | null
  setBusy: (b: string | null) => void
  onDone: () => void
}) {
  const expiring = hold.expires_at ? new Date(hold.expires_at) : null

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 border-b border-[hsl(var(--border))] last:border-0">
      <div className="flex-1 min-w-[12rem]">
        <p className="font-semibold text-sm">{hold.title}</p>
        <p className="text-xs text-[hsl(var(--muted-foreground))]">
          {hold.member_name} · <BookCode code={hold.member_code ?? '—'} />
        </p>
      </div>

      {hold.status === 'pending' ? (
        <Cell label="Position" value={`#${hold.position}`} />
      ) : (
        <Cell
          label="Collect by"
          value={
            expiring
              ? expiring.toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit',
                })
              : '—'
          }
          // Red once the pickup window has run out: the sweep will take the copy
          // back at the top of the hour and the desk should stop holding it.
          danger={!!expiring && expiring < new Date()}
        />
      )}

      <Action
        id={`cancel-${hold.id}`}
        label="Cancel"
        icon={X}
        busy={busy}
        setBusy={setBusy}
        run={() => cancelHold(hold.id)}
        onDone={onDone}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------

/** Find the title, name the member, queue them. */
function PlaceHoldForm({ onPlaced }: { onPlaced: () => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<BookWithCounts[]>([])
  const [picked, setPicked] = useState<BookWithCounts | null>(null)
  const [memberCode, setMemberCode] = useState('')
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)

  async function runSearch() {
    if (!q.trim()) return
    setSearching(true)
    const res = await searchBooks({ q })
    setSearching(false)
    if (res.error) return toast.error(res.error)
    setResults(res.books)
    if (res.books.length === 0) toast.error('Nothing matched that.')
  }

  async function submit() {
    if (!picked) return toast.error('Pick a book first.')
    if (!memberCode.trim()) return toast.error('Enter the member code.')

    setSaving(true)
    const res = await placeHold(picked.id, memberCode)
    setSaving(false)
    if (res.error) return toast.error(res.error)

    toast.success(res.success!)
    setPicked(null)
    setResults([])
    setQ('')
    setMemberCode('')
    onPlaced()
  }

  return (
    <Section title="Place a hold" icon={BookmarkPlus}>
      <form onSubmit={e => { e.preventDefault(); runSearch() }} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Find the title to queue for..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
        </div>
        <button type="submit" disabled={searching} className="px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold disabled:opacity-50">
          Search
        </button>
      </form>

      {results.length > 0 && !picked && (
        <div className="space-y-1 max-h-64 overflow-y-auto">
          {results.map(b => (
            <button
              key={b.id}
              onClick={() => { setPicked(b); setResults([]) }}
              className="w-full text-left p-3 rounded-xl hover:bg-[hsl(var(--muted)/0.5)] transition-colors"
            >
              <p className="text-sm font-semibold">{b.title}</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {b.authors.join(', ') || 'Unknown author'} · {b.available_copies} of {b.total_copies} on shelf
              </p>
            </button>
          ))}
        </div>
      )}

      {picked && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-[hsl(var(--muted))]">
            <div className="flex-1">
              <p className="text-sm font-semibold">{picked.title}</p>
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {picked.available_copies > 0
                  // Worth saying out loud: if a copy is on the shelf the person
                  // should just be handed it, not put in a queue behind it.
                  ? `${picked.available_copies} on the shelf now — issue it instead of holding.`
                  : 'All copies are out.'}
              </p>
            </div>
            <button onClick={() => setPicked(null)} className="p-1.5 rounded-lg hover:bg-[hsl(var(--background))]">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <Field
              label="Member code"
              value={memberCode}
              onChange={setMemberCode}
              placeholder="Roll number"
              mono
              className="flex-1 min-w-[12rem]"
            />
            <PrimaryButton onClick={submit} busy={saving}>Place hold</PrimaryButton>
          </div>
        </div>
      )}
    </Section>
  )
}
