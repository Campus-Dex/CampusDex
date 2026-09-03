'use client'

import { useEffect, useState } from 'react'
import { IndianRupee, Loader2, Pencil, Search, Trash2, UserCog } from 'lucide-react'
import { toast } from 'sonner'

import { fetchLoans, type DeskLoan } from '@/actions/library/circulation'
import {
  chargeFine, editFine, fetchMemberLedger, recordPayment, reverseEntry, waiveFine,
  type LedgerEntry,
} from '@/actions/library/fines'
import { MANUAL_CHARGE_REASONS, loanBalances, type ManualChargeReason } from '@/lib/library/fines'
import { fetchMemberDetail, searchMembers, reactivateMember, suspendMember, type MemberHit } from '@/actions/library/members'
import { formatLoanDate as fmt, localToday as today } from '@/lib/constants'
import { cn } from '@/lib/utils'

import { Action, BookCode, Cell, Field, PrimaryButton, Section, Select, Spinner, paise, rupeesToPaise } from './library-ui'

/** Everything about one member: what they hold, what they owe, what was done about it. */
export function MembersPanel() {
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<MemberHit[]>([])
  const [memberId, setMemberId] = useState<string | null>(null)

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

        {results.length > 0 && (
          <div className="divide-y divide-[hsl(var(--border)/0.5)] rounded-xl border border-[hsl(var(--border))] overflow-hidden">
            {results.map(m => (
              <button
                key={m.user_id}
                onClick={() => { setMemberId(m.member_id); setResults([]) }}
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

function MemberDetail({ memberId }: { memberId: string }) {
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

  // A deleted entry and the row that cancelled it are both hidden: they net to
  // zero, and showing the pair is what made "delete" look like it had not
  // worked. Still one toggle away, because this is a money record.
  const isDeleted = (e: LedgerEntry) => e.reversed || e.entry_type === 'reversal'
  const deletedCount = entries.filter(isDeleted).length
  const visibleEntries = showDeleted ? entries : entries.filter(e => !isDeleted(e))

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

      <BookFines memberId={memberId} loans={loans} entries={entries} onDone={reload} />

      <ChargePanel memberId={memberId} onDone={reload} />

      <CollectPanel memberId={memberId} balancePaise={balancePaise} onDone={reload} />

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-bold text-sm">Ledger</h3>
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
          visibleEntries.map(entry => (
            <div
              key={entry.id}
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
                label={entry.amount_paise > 0 ? 'Charged' : 'Credited'}
                value={paise(Math.abs(entry.amount_paise))}
                danger={entry.amount_paise > 0}
              />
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
function BookFines({ memberId, loans, entries, onDone }: {
  memberId: string
  loans: DeskLoan[]
  entries: LedgerEntry[]
  onDone: () => void
}) {
  const owed = loanBalances(entries)
  // Only books that still owe something. A settled book drops off the list
  // rather than sitting there at ₹0 for the rest of the year.
  const unpaid = loans.filter(l => (owed.get(l.id) ?? 0) > 0)

  if (unpaid.length === 0) return null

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
          <PayBookControl
            memberId={memberId}
            loanId={loan.id}
            owedPaise={owed.get(loan.id) ?? 0}
            onDone={onDone}
          />
        </div>
      ))}
    </Section>
  )
}

/** Settle one book. Defaults to its full amount; a part payment is allowed. */
function PayBookControl({ memberId, loanId, owedPaise, onDone }: {
  memberId: string
  loanId: string
  owedPaise: number
  onDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(String(owedPaise / 100))
  const [method, setMethod] = useState<'cash' | 'upi' | 'card' | 'online'>('cash')
  const [busy, setBusy] = useState<string | null>(null)

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[hsl(var(--muted))] hover:bg-green-500/10 hover:text-green-600 dark:hover:text-green-400 transition-colors"
      >
        <IndianRupee className="w-3.5 h-3.5" />
        Pay {paise(owedPaise)}
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <input
        value={amount}
        onChange={e => setAmount(e.target.value)}
        autoFocus
        className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs w-20 focus:outline-none focus:ring-2 focus:ring-green-500/50"
      />
      <select
        value={method}
        onChange={e => setMethod(e.target.value as typeof method)}
        className="px-2 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs"
      >
        <option value="cash">Cash</option>
        <option value="upi">UPI</option>
        <option value="card">Card</option>
        <option value="online">Online</option>
      </select>
      <Action
        id={`${loanId}:pay`}
        label="Confirm"
        busy={busy}
        setBusy={setBusy}
        run={() => recordPayment({ memberId, loanId, amountPaise: rupeesToPaise(amount), method })}
        onDone={() => { setOpen(false); onDone() }}
      />
    </div>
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
function ChargePanel({ memberId, onDone }: { memberId: string; onDone: () => void }) {
  const [amount, setAmount] = useState('')
  const [reasonCode, setReasonCode] = useState<ManualChargeReason>('damage_charge')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function charge() {
    const p = rupeesToPaise(amount)
    if (!Number.isFinite(p) || p <= 0) return toast.error('Enter an amount.')
    if (!note.trim()) return toast.error('Say what this charge is for.')

    setBusy(true)
    const res = await chargeFine({ memberId, amountPaise: p, reasonCode, reasonNote: note.trim() })
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setAmount(''); setNote('')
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
        The student sees this on their library page straight away. Overdue fines are added
        automatically and are not entered here.
      </p>
    </Section>
  )
}

/** Money in, or money written off. Both need a figure; the waiver needs a reason. */
function CollectPanel({ memberId, balancePaise, onDone }: {
  memberId: string; balancePaise: number; onDone: () => void
}) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'cash' | 'upi' | 'card' | 'online'>('cash')
  const [reference, setReference] = useState('')
  const [waiveReason, setWaiveReason] = useState('')
  const [busy, setBusy] = useState(false)

  if (balancePaise <= 0) return null

  async function collect() {
    const p = rupeesToPaise(amount)
    if (!Number.isFinite(p) || p <= 0) return toast.error('Enter an amount.')
    setBusy(true)
    const res = await recordPayment({ memberId, amountPaise: p, method, reference: reference.trim() || undefined })
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!, { duration: 8000 })
    setAmount(''); setReference('')
    onDone()
  }

  async function waive() {
    const p = rupeesToPaise(amount)
    if (!Number.isFinite(p) || p <= 0) return toast.error('Enter an amount to waive.')
    if (!waiveReason.trim()) return toast.error('A waiver needs a reason.')
    setBusy(true)
    const res = await waiveFine({ memberId, amountPaise: p, reasonNote: waiveReason.trim() })
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setAmount(''); setWaiveReason('')
    onDone()
  }

  return (
    <Section title={`Outstanding ${paise(balancePaise)}`} icon={IndianRupee}>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Amount ₹" value={amount} onChange={setAmount} placeholder={String(balancePaise / 100)} className="w-32" />
        {/* The common case by far: the student pays the lot. Typing the figure
            by hand only invites a typo that leaves ₹2 outstanding forever. */}
        <button
          type="button"
          onClick={() => setAmount(String(balancePaise / 100))}
          className="px-3 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-xs font-semibold"
        >
          Full {paise(balancePaise)}
        </button>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">Method</span>
          <select
            value={method}
            onChange={e => setMethod(e.target.value as any)}
            className="px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          >
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="online">Online</option>
          </select>
        </label>
        <Field label="Reference" value={reference} onChange={setReference} placeholder="UPI txn id" className="w-48" />
        <PrimaryButton onClick={collect} busy={busy} disabled={!amount.trim()}>
          {rupeesToPaise(amount) >= balancePaise ? 'Mark paid' : 'Collect'}
        </PrimaryButton>
      </div>

      <div className="flex flex-wrap items-end gap-3 pt-2 border-t border-[hsl(var(--border)/0.5)]">
        <Field
          label="Waive instead — reason"
          value={waiveReason}
          onChange={setWaiveReason}
          placeholder="Book was returned during the strike"
          className="flex-1 min-w-[16rem]"
        />
        <button
          onClick={waive}
          disabled={busy || !amount.trim() || !waiveReason.trim()}
          className="px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold disabled:opacity-50"
        >
          Waive {amount.trim() ? `₹${amount.trim()}` : ''}
        </button>
      </div>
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
