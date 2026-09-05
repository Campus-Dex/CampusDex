'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { IndianRupee, Loader2, Pencil, Search, Trash2, UserCog } from 'lucide-react'
import { toast } from 'sonner'

import { fetchLoans, type DeskLoan } from '@/actions/library/circulation'
import {
  chargeFine, editFine, fetchMemberLedger, recordPayment, reverseEntry,
  type LedgerEntry,
} from '@/actions/library/fines'
import {
  MANUAL_CHARGE_REASONS, ledgerTotals, loanBalances, unattachedBalance, type ManualChargeReason,
} from '@/lib/library/fines'
import { fetchMemberDetail, searchMembers, reactivateMember, suspendMember, type MemberHit } from '@/actions/library/members'
import { formatLoanDate as fmt, localToday as today } from '@/lib/constants'
import { cn } from '@/lib/utils'

import { Modal } from '@/components/ui/modal'

import { Action, BookCode, Cell, Field, PrimaryButton, Section, Select, Spinner, paise, rupeesToPaise } from './library-ui'

/**
 * The last few members opened at this desk. Kept in the browser rather than the
 * database on purpose: it is a convenience for whoever is standing at this
 * terminal, not a record — and who the librarian looked up is not something
 * worth storing about a student.
 */
type RecentMember = { memberId: string; name: string; code: string }

const RECENTS_KEY = 'campusdex.library.recentMembers'
const RECENTS_MAX = 6

function readRecents(): RecentMember[] {
  // Throws outright in a private window or with site data blocked, so every
  // read is guarded and an empty list is a perfectly good answer.
  try {
    const raw = localStorage.getItem(RECENTS_KEY)
    return raw ? (JSON.parse(raw) as RecentMember[]).slice(0, RECENTS_MAX) : []
  } catch {
    return []
  }
}

function writeRecents(next: RecentMember[]) {
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next))
  } catch {
    // Storage unavailable or full — the list is a nicety, never worth an error.
  }
}

/**
 * localStorage is state that lives outside React, so it is read through
 * useSyncExternalStore rather than an effect: that gives an empty list on the
 * server and the stored one on the client without a hydration mismatch, and
 * without a setState firing on every mount.
 *
 * The cache is what makes it safe — getSnapshot has to return a referentially
 * stable value or React re-renders forever.
 */
let recentsCache: RecentMember[] | null = null
const recentsListeners = new Set<() => void>()
const NO_RECENTS: RecentMember[] = []

function recentsSnapshot(): RecentMember[] {
  if (recentsCache === null) recentsCache = readRecents()
  return recentsCache
}

function subscribeRecents(onChange: () => void) {
  recentsListeners.add(onChange)
  return () => { recentsListeners.delete(onChange) }
}

function saveRecents(next: RecentMember[]) {
  recentsCache = next.slice(0, RECENTS_MAX)
  writeRecents(recentsCache)
  recentsListeners.forEach(l => l())
}

/** Everything about one member: what they hold, what they owe, what was done about it. */
export function MembersPanel() {
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<MemberHit[]>([])
  const [memberId, setMemberId] = useState<string | null>(null)
  const recents = useSyncExternalStore(subscribeRecents, recentsSnapshot, () => NO_RECENTS)

  function open(member: RecentMember) {
    setMemberId(member.memberId)
    setResults([])
    setSearch('')
    // Most recent first, no duplicates.
    saveRecents([member, ...recents.filter(r => r.memberId !== member.memberId)])
  }

  async function runSearch(e: React.FormEvent) {
    e.preventDefault()
    if (!search.trim()) return
    setSearching(true)
    const res = await searchMembers(search)
    setSearching(false)
    if (res.error) return toast.error(res.error)
    setResults(res.members)
    if (res.members.length === 0) toast.error('Nobody matched that.')
  }

  return (
    <div className="space-y-8">
      <Section title="Find a member" icon={Search}>
        <form onSubmit={runSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Name or roll number..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold disabled:opacity-50"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
          </button>
        </form>

        {/* Only while nothing is being searched: the desk sees the same person
            several times in a morning, and retyping a roll number to get back
            to someone is the thing that wastes the queue's time. */}
        {results.length === 0 && recents.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[hsl(var(--muted-foreground))]">Recent</span>
            {recents.map(r => (
              <button
                key={r.memberId}
                onClick={() => open(r)}
                className="px-3 py-1.5 rounded-lg bg-[hsl(var(--muted))] text-xs font-semibold hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                {r.name}
                <span className="ml-1.5 font-normal text-[hsl(var(--muted-foreground))]">{r.code}</span>
              </button>
            ))}
            <button
              onClick={() => saveRecents([])}
              className="text-xs text-[hsl(var(--muted-foreground))] hover:text-red-500"
            >
              Clear
            </button>
          </div>
        )}

        {results.length > 0 && (
          <div className="divide-y divide-[hsl(var(--border)/0.5)] rounded-xl border border-[hsl(var(--border))] overflow-hidden">
            {results.map(m => (
              <button
                key={m.user_id}
                onClick={() => m.member_id && open({ memberId: m.member_id, name: m.full_name, code: m.member_code })}
                disabled={!m.member_id}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-[hsl(var(--muted))] disabled:opacity-50"
                title={m.member_id ? undefined : 'This person has never borrowed — their card is created on their first issue.'}
              >
                <span className="font-medium">{m.full_name}</span>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">
                  {m.member_code}
                  {!m.member_id && ' · no loans yet'}
                </span>
              </button>
            ))}
          </div>
        )}
      </Section>

      {memberId && <MemberDetail key={memberId} memberId={memberId} />}
    </div>
  )
}

// ---------------------------------------------------------------------------

/** Exported so the circulation desk can open the same 360 from a loan row. */
export function MemberDetail({ memberId }: { memberId: string }) {
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof fetchMemberDetail>> | null>(null)
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [balancePaise, setBalance] = useState(0)
  const [loans, setLoans] = useState<DeskLoan[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [showDeleted, setShowDeleted] = useState(false)

  const reload = () => setTick(t => t + 1)

  // No setLoading(true) here: the caller keys this component by memberId, so
  // picking a different member remounts it and the spinner comes back for free.
  useEffect(() => {
    Promise.all([
      fetchMemberDetail(memberId),
      fetchMemberLedger(memberId),
      fetchLoans({ memberId, status: 'all' }),
    ]).then(([d, ledger, loanRes]) => {
      if ('error' in d && d.error) toast.error(d.error)
      setDetail(d)
      setEntries(ledger.entries)
      setBalance(ledger.balancePaise)
      setLoans(loanRes.loans)
      setLoading(false)
    })
  }, [memberId, tick])

  if (loading) return <Spinner />
  if (!detail || 'error' in detail && detail.error) return null

  const member = 'member' in detail ? detail.member : null
  const profile = 'profile' in detail ? detail.profile : null
  if (!member) return null

  const active = loans.filter(l => l.status === 'active')

  // Money sits in one of two buckets: against a book, or against the card.
  // Computed here rather than in each panel so the "Fines by book" rows and the
  // ledger's Pay buttons can never disagree about what is still owed.
  //
  // Unattached goes NEGATIVE when a payment was taken against the card while
  // every live charge belongs to a book — that is an unapplied credit, not zero,
  // and hiding it is what makes the card total and the per-book totals look
  // like they contradict each other.
  const owedByLoan = loanBalances(entries)
  const unattachedPaise = unattachedBalance(balancePaise, owedByLoan)

  /** What the bucket behind one charge still owes. Zero once it is settled. */
  const bucketOwed = (entry: LedgerEntry) =>
    entry.loan_id ? owedByLoan.get(entry.loan_id) ?? 0 : unattachedPaise

  // A deleted entry and the row that cancelled it are both hidden: they net to
  // zero, and showing the pair is what made "delete" look like it had not
  // worked. Still one toggle away, because this is a money record.
  const isDeleted = (e: LedgerEntry) => e.reversed || e.entry_type === 'reversal'
  const deletedCount = entries.filter(isDeleted).length

  /**
   * A charge that still owes money. NOT the same as "is a charge": a ₹100
   * damage charge whose bucket has since been paid off owes nothing, and
   * listing it beside live charges is what made a settled fine read as money
   * still due.
   */
  const isLiveCharge = (e: LedgerEntry) =>
    !isDeleted(e) && e.amount_paise > 0 && bucketOwed(e) > 0

  // What is owed first, what has been settled below it. The desk's question is
  // always "what does this student still owe" — burying a live charge under
  // three months of receipts is what makes it get missed. Sort is stable and
  // the query already returns newest-first, so each group keeps that order.
  const visibleEntries = (showDeleted ? entries : entries.filter(e => !isDeleted(e)))
    .slice()
    .sort((a, b) => Number(isLiveCharge(b)) - Number(isLiveCharge(a)))

  // The desk's reconciliation, spelled out. Two numbers that do not obviously
  // subtract to the third is the single thing that sends a librarian looking
  // for a bug that is not there.
  const { chargedPaise, paidPaise } = ledgerTotals(entries)

  return (
    <div className="space-y-6">
      <Section
        title={profile?.full_name ?? 'Member'}
        icon={UserCog}
        action={
          member.status === 'active' ? (
            <SuspendControl memberId={memberId} onDone={reload} />
          ) : (
            <Action
              id={`${memberId}:reactivate`}
              label="Reactivate"
              busy={busy}
              setBusy={setBusy}
              run={() => reactivateMember(memberId)}
              onDone={reload}
            />
          )
        }
      >
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <Cell label="Card" value={member.member_code} />
          <Cell label="Category" value={member.member_category} />
          <Cell
            label="Status"
            value={member.status}
            danger={member.status !== 'active'}
          />
          {profile?.department && <Cell label="Department" value={profile.department} />}
          {profile?.semester && <Cell label="Semester" value={String(profile.semester)} />}
          <Cell label="Books out" value={String(active.length)} />
          <Cell label="Outstanding" value={paise(balancePaise)} danger={balancePaise > 0} />
        </div>
        {member.suspension_reason && (
          <p className="text-xs text-red-500">Suspended: {member.suspension_reason}</p>
        )}
      </Section>

      {active.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-bold text-sm">Holding now</h3>
          {active.map(loan => (
            <div key={loan.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
              <p className="flex-1 min-w-[12rem] font-semibold text-sm flex items-center gap-2">
                {loan.title}
                <BookCode code={loan.accession_number} />
              </p>
              <Cell label="Due" value={fmt(loan.due_date)} danger={loan.due_date < today()} />
              {loan.finePaise > 0 && <Cell label="Fine" value={paise(loan.finePaise)} danger />}
            </div>
          ))}
        </section>
      )}

      <BookFines
        memberId={memberId}
        loans={loans}
        owedByLoan={owedByLoan}
        unattachedPaise={unattachedPaise}
        onDone={reload}
      />

      <ChargePanel memberId={memberId} loans={loans} onDone={reload} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h3 className="font-bold text-sm">Ledger</h3>
            {/* charged − paid = outstanding, in that order, so the figure in
                the header above can be checked against the rows below it. */}
            <p className="text-xs text-[hsl(var(--muted-foreground))] tabular-nums">
              {paise(chargedPaise)} charged − {paise(paidPaise)} paid ={' '}
              <span className={cn(
                'font-semibold',
                balancePaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-[hsl(var(--foreground))]',
              )}>
                {paise(balancePaise)} outstanding
              </span>
            </p>
          </div>
          {deletedCount > 0 && (
            <button
              onClick={() => setShowDeleted(v => !v)}
              className="text-xs font-semibold text-[hsl(var(--muted-foreground))] hover:text-blue-600 dark:hover:text-blue-400"
            >
              {showDeleted ? 'Hide' : 'Show'} {deletedCount} deleted
            </button>
          )}
        </div>
        {visibleEntries.length === 0 ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))]">Nothing charged yet.</p>
        ) : (
          visibleEntries.map((entry, i) => (
            <div key={entry.id}>
              {/* Where "still owed" ends and "done with" begins, so the two
                  are not read as one list. A charge that has been paid off
                  belongs below this line, not above it. */}
              {!isLiveCharge(entry) && (i === 0 || isLiveCharge(visibleEntries[i - 1])) && (
                <p className="pt-3 pb-1 text-xs font-semibold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
                  Settled
                </p>
              )}
            <div
              className={cn(
                'flex flex-wrap items-center gap-x-6 gap-y-2 p-4 rounded-2xl border bg-[hsl(var(--card))]',
                entry.reversed || entry.entry_type === 'reversal'
                  ? 'border-[hsl(var(--border)/0.5)] opacity-60'
                  : 'border-[hsl(var(--border))]',
              )}
            >
              <div className="flex-1 min-w-[12rem]">
                <p className="font-semibold text-sm">
                  {entry.reason_code.replace(/_/g, ' ')}
                  {entry.reversed && <span className="ml-2 text-xs text-[hsl(var(--muted-foreground))]">deleted</span>}
                </p>
                {/* Which book this row is for — the whole point of tracking
                    fines per loan is being able to see it here. */}
                {entry.loan_title && (
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">
                    {entry.loan_title}
                    {entry.loan_accession ? ` · ${entry.loan_accession}` : ''}
                  </p>
                )}
                {entry.reason_note && (
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">{entry.reason_note}</p>
                )}
                {entry.receipt_no && (
                  <p className="text-xs text-[hsl(var(--muted-foreground))]">Receipt {entry.receipt_no}</p>
                )}
              </div>
              <Cell label="Date" value={fmt(entry.created_at.slice(0, 10))} />
              <Cell
                label={
                  entry.amount_paise <= 0 ? 'Credited'
                    : isLiveCharge(entry) ? 'Charged'
                    : 'Charged · settled'
                }
                value={paise(Math.abs(entry.amount_paise))}
                danger={isLiveCharge(entry)}
              />
              {/* Settle this one charge, straight off its own row. Anything
                  that is not a live charge has nothing to pay: a payment is
                  already money in, and a deleted row owes nothing. */}
              {/* Never more than the bucket behind it still owes, and gone
                  entirely once that is settled. Billing the face amount let a
                  paid-off ₹100 charge keep offering "Pay ₹100", and the money
                  collected landed on a bucket that owed nothing. */}
              {!entry.reversed && entry.entry_type !== 'reversal' && entry.amount_paise > 0
                && bucketOwed(entry) > 0 && (
                <PayControl
                  memberId={memberId}
                  loanId={entry.loan_id ?? undefined}
                  owedPaise={Math.min(entry.amount_paise, bucketOwed(entry))}
                  onDone={reload}
                  compact
                />
              )}
              {/* A hand-written charge can be corrected to a different figure;
                  everything else can only be reversed. An accrual is derived
                  from the loan, and a payment is money that changed hands. */}
              {!entry.reversed && entry.entry_type === 'adjustment' && entry.amount_paise > 0 && (
                <EditChargeControl entryId={entry.id} onDone={reload} />
              )}
              {!entry.reversed && entry.entry_type !== 'reversal' && (
                <DeleteControl entryId={entry.id} onDone={reload} />
              )}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  )
}

/**
 * What each book owes, and a way to settle them one at a time. A student with
 * three overdue books owes three separate debts — they can clear one today and
 * the rest later, and each payment is recorded against the book it settled.
 */
function BookFines({ memberId, loans, owedByLoan: owed, unattachedPaise: otherPaise, onDone }: {
  memberId: string
  loans: DeskLoan[]
  owedByLoan: Map<string, number>
  unattachedPaise: number
  onDone: () => void
}) {
  // Only books that still owe something. A settled book drops off the list
  // rather than sitting there at ₹0 for the rest of the year.
  const unpaid = loans.filter(l => (owed.get(l.id) ?? 0) > 0)

  if (unpaid.length === 0 && otherPaise === 0) return null

  return (
    <Section title="Fines by book" icon={IndianRupee}>
      {unpaid.map(loan => (
        <div
          key={loan.id}
          className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 border-b border-[hsl(var(--border))] last:border-0"
        >
          <div className="flex-1 min-w-[12rem]">
            <p className="font-semibold text-sm flex items-center gap-2">
              {loan.title}
              <BookCode code={loan.accession_number} />
            </p>
          </div>
          <Cell label="Issued" value={fmt(loan.issued_at.slice(0, 10))} />
          <Cell label="Due" value={fmt(loan.due_date)} danger={loan.due_date < today()} />
          <Cell label="Owes" value={paise(owed.get(loan.id) ?? 0)} danger />
          <PayControl
            memberId={memberId}
            loanId={loan.id}
            owedPaise={owed.get(loan.id) ?? 0}
            onDone={onDone}
            compact
          />
        </div>
      ))}

      {/* What is owed against no book at all — a replacement card, a photocopy
          bill. It has to be collectable somewhere, and this is the only place
          money is taken now, so it gets its own row rather than becoming
          uncollectable. */}
      {otherPaise > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 border-t border-[hsl(var(--border))]">
          <div className="flex-1 min-w-[12rem]">
            <p className="font-semibold text-sm">Other charges</p>
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Not against a book — see the ledger below.
            </p>
          </div>
          <Cell label="Owes" value={paise(otherPaise)} danger />
          <PayControl memberId={memberId} owedPaise={otherPaise} onDone={onDone} compact />
        </div>
      )}

      {/* Money already taken that is not against any book. Shown, not hidden:
          it is the whole difference between the card total and the sum of the
          books above, and a librarian staring at ₹444 and ₹500 has no other
          way to see where the gap went. */}
      {otherPaise < 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 border-t border-[hsl(var(--border))]">
          <div className="flex-1 min-w-[12rem]">
            <p className="font-semibold text-sm">Unapplied credit</p>
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Paid against the card, not yet against a book.
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">Credit</p>
            <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
              −{paise(Math.abs(otherPaise))}
            </p>
          </div>
        </div>
      )}
    </Section>
  )
}

const CHARGE_LABELS: Record<ManualChargeReason, string> = {
  damage_charge: 'Damage',
  lost_replacement: 'Replacement',
  processing_fee: 'Processing fee',
  admin_correction: 'Correction',
}

/**
 * A charge the librarian writes by hand — a damaged spine, a replacement card.
 * Overdue fines are not here on purpose: those come from the loan's own frozen
 * rule via the accrual sweep, and a second way to type them in would mean two
 * sources of truth for one number.
 */
function ChargePanel({ memberId, loans, onDone }: {
  memberId: string
  loans: DeskLoan[]
  onDone: () => void
}) {
  const [amount, setAmount] = useState('')
  const [reasonCode, setReasonCode] = useState<ManualChargeReason>('damage_charge')
  const [note, setNote] = useState('')
  const [loanId, setLoanId] = useState('')
  const [busy, setBusy] = useState(false)

  // Books still out first — a damage charge is usually raised on something the
  // student is holding or has just handed back.
  const bookOptions = [
    ...loans
      .slice()
      .sort((a, b) => (a.status === b.status ? 0 : a.status === 'active' ? -1 : 1))
      .map(l => ({
        value: l.id,
        label: `${l.title} · ${l.accession_number}${l.status === 'active' ? '' : ' (returned)'}`,
      })),
    // Kept, because not every charge is about a book: a replacement card, a
    // photocopy bill. Those belong on the card, not on a loan.
    { value: '', label: 'Not for a specific book' },
  ]

  async function charge() {
    const p = rupeesToPaise(amount)
    if (!Number.isFinite(p) || p <= 0) return toast.error('Enter an amount.')
    if (!note.trim()) return toast.error('Say what this charge is for.')

    setBusy(true)
    const res = await chargeFine({
      memberId,
      amountPaise: p,
      reasonCode,
      reasonNote: note.trim(),
      loanId: loanId || undefined,
    })
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setAmount(''); setNote(''); setLoanId('')
    onDone()
  }

  return (
    <Section title="Add a charge" icon={IndianRupee}>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Amount ₹" value={amount} onChange={setAmount} placeholder="50" className="w-32" />
        <Select
          label="Reason"
          value={reasonCode}
          onChange={setReasonCode}
          options={MANUAL_CHARGE_REASONS.map(r => ({ value: r, label: CHARGE_LABELS[r] }))}
        />
        {bookOptions.length > 1 && (
          <Select
            label="Which book?"
            value={loanId}
            onChange={setLoanId}
            options={bookOptions}
            className="flex-1 min-w-[16rem]"
          />
        )}
        <Field
          label="What is this for?"
          value={note}
          onChange={setNote}
          placeholder="Torn pages 40-52"
          className="flex-1 min-w-[16rem]"
        />
        <PrimaryButton onClick={charge} busy={busy} disabled={!amount.trim() || !note.trim()}>
          Charge
        </PrimaryButton>
      </div>
      <p className="text-xs text-[hsl(var(--muted-foreground))]">
        Pick the book and the student sees the title next to the charge, and can settle it on
        its own from &ldquo;Fines by book&rdquo;. Leave it unset only for charges that belong to no
        book — a replacement card, a photocopy bill. Overdue fines are added automatically and
        are not entered here.
      </p>
    </Section>
  )
}

function SuspendControl({ memberId, onDone }: { memberId: string; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  return (
    <div className="flex items-center gap-2">
      <input
        value={reason}
        onChange={e => setReason(e.target.value)}
        placeholder="Reason to suspend"
        className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs w-48 focus:outline-none focus:ring-2 focus:ring-red-500/40"
      />
      <Action
        id={`${memberId}:suspend`}
        label="Suspend"
        busy={busy}
        setBusy={setBusy}
        run={() => suspendMember(memberId, reason)}
        onDone={() => { setReason(''); onDone() }}
      />
    </div>
  )
}

const PAY_METHODS = [
  { value: 'cash' as const, label: 'Cash' },
  { value: 'upi' as const, label: 'UPI' },
  { value: 'card' as const, label: 'Card' },
  { value: 'online' as const, label: 'Online' },
]

/**
 * The one way money is taken. A Pay button that opens a dialog with the two
 * things the desk actually does: settle it all, or take part of it and leave
 * the rest owing.
 *
 * `loanId` keeps the payment attached to the book the charge was on, so the
 * per-book figures stay correct; without it the payment goes against the card,
 * which is how charges belonging to no book get settled.
 */
function PayControl({ memberId, loanId, owedPaise, onDone, compact }: {
  memberId: string
  loanId?: string
  owedPaise: number
  onDone: () => void
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'upi' | 'card' | 'online'>('cash')
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)

  const partPaise = rupeesToPaise(amount)
  const partValid = Number.isFinite(partPaise) && partPaise > 0 && partPaise <= owedPaise
  // Shown live as they type, so the librarian sees what the student still owes
  // before taking the money rather than after.
  const remaining = partValid ? owedPaise - partPaise : owedPaise

  async function pay(amountPaise: number) {
    setBusy(true)
    const res = await recordPayment({
      memberId,
      loanId,
      amountPaise,
      method,
      reference: reference.trim() || undefined,
    })
    setBusy(false)
    if (res.error) return toast.error(res.error)

    // Long, because the receipt number is the only copy of it the librarian gets.
    toast.success(res.success!, { duration: 8000 })
    setOpen(false); setAmount(''); setReference('')
    onDone()
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cn(
          'flex items-center gap-1.5 rounded-lg font-semibold transition-colors',
          'bg-[hsl(var(--muted))] hover:bg-green-500/10 hover:text-green-600 dark:hover:text-green-400',
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
        )}
      >
        <IndianRupee className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        Pay {paise(owedPaise)}
      </button>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Take payment">
        <div className="space-y-5">
          <div className="text-center py-2">
            <p className="text-xs uppercase tracking-widest text-[hsl(var(--muted-foreground))]">Due</p>
            <p className="text-3xl font-bold tabular-nums">{paise(owedPaise)}</p>
          </div>

          <Select label="Method" value={method} onChange={setMethod} options={PAY_METHODS} className="w-full" />

          {method !== 'cash' && (
            <Field
              label="Reference"
              value={reference}
              onChange={setReference}
              placeholder="UPI txn id"
              className="w-full"
            />
          )}

          <button
            onClick={() => pay(owedPaise)}
            disabled={busy}
            className="w-full px-5 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-500 text-white text-sm font-bold disabled:opacity-50 shadow-md hover:shadow-lg active:scale-[0.99] transition-all"
          >
            Fully paid — {paise(owedPaise)}
          </button>

          <div className="flex items-center gap-3">
            <span className="flex-1 h-px bg-[hsl(var(--border))]" />
            <span className="text-xs text-[hsl(var(--muted-foreground))]">or take part of it</span>
            <span className="flex-1 h-px bg-[hsl(var(--border))]" />
          </div>

          <div className="space-y-3">
            <Field label="Amount ₹" value={amount} onChange={setAmount} placeholder="0" className="w-full" />

            {amount.trim() !== '' && !partValid ? (
              <p className="text-xs font-semibold text-red-500">
                {Number.isFinite(partPaise) && partPaise > owedPaise
                  ? `That is more than the ${paise(owedPaise)} due.`
                  : 'Enter an amount.'}
              </p>
            ) : (
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {partValid
                  ? <>Leaves <span className="font-semibold text-[hsl(var(--foreground))]">{paise(remaining)}</span> still due.</>
                  : 'A part payment leaves the rest owing.'}
              </p>
            )}

            <button
              onClick={() => pay(partPaise)}
              disabled={busy || !partValid}
              className="w-full px-5 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-bold disabled:opacity-50 transition-all"
            >
              {partValid ? `Collect ${paise(partPaise)}` : 'Collect part payment'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}

/**
 * "Edit" a charge. The ledger is append-only, so this reverses the original and
 * writes a corrected one — both stay visible, which is what makes the change
 * defensible if the student disputes it later.
 */
function EditChargeControl({ entryId, onDone }: { entryId: string; onDone: () => void }) {
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[hsl(var(--muted))] hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
      >
        <Pencil className="w-3.5 h-3.5" />
        Edit
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <input
        value={amount}
        onChange={e => setAmount(e.target.value)}
        placeholder="₹"
        autoFocus
        className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs w-20 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
      />
      <input
        value={reason}
        onChange={e => setReason(e.target.value)}
        placeholder="Why the correction?"
        className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs w-48 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
      />
      <Action
        id={`${entryId}:edit`}
        label="Save"
        busy={busy}
        setBusy={setBusy}
        run={() => editFine(entryId, rupeesToPaise(amount), reason)}
        onDone={() => { setOpen(false); setAmount(''); setReason(''); onDone() }}
      />
    </div>
  )
}

/**
 * Deletes an entry off the ledger. "Delete" is what it is from the desk — the
 * row disappears from this list and from the student's page, and the balance
 * drops it. Underneath it appends a cancelling row rather than issuing a DELETE,
 * because the ledger is append-only: a charge that can be made to have never
 * existed is one nobody can defend when the student disputes it.
 */
function DeleteControl({ entryId, onDone }: { entryId: string; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[hsl(var(--muted))] hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
        Delete
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <input
        value={reason}
        onChange={e => setReason(e.target.value)}
        placeholder="Why is this wrong?"
        autoFocus
        className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs w-48 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
      />
      <Action
        id={`${entryId}:delete`}
        label="Confirm delete"
        busy={busy}
        setBusy={setBusy}
        run={() => reverseEntry(entryId, reason)}
        onDone={() => { setOpen(false); setReason(''); onDone() }}
      />
    </div>
  )
}
