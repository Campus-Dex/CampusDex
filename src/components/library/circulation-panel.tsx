'use client'

import { useEffect, useState } from 'react'
import { BookPlus, Loader2, Search, Undo2, X, RefreshCw, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'

import {
  checkIssueAllowed, fetchLoans, issueBook, renewLoan, returnBook, type DeskLoan,
} from '@/actions/library/circulation'
import { searchMembers, type MemberHit } from '@/actions/library/members'
import { formatLoanDate as fmt, localToday as today } from '@/lib/constants'
import { cn } from '@/lib/utils'

import { Modal } from '@/components/ui/modal'

import { MemberDetail } from './members-panel'

import { Action, BookCode, Cell, Field, PrimaryButton, Section, Spinner, paise } from './library-ui'

/** Issue, return, renew — the three things the desk does all day. */
export function CirculationPanel() {
  const [loans, setLoans] = useState<DeskLoan[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  // Which borrower's card is open. The desk's next question after "who has it"
  // is always "what else do they hold and what do they owe", which is exactly
  // what MemberDetail already answers on the Members tab.
  const [openMemberId, setOpenMemberId] = useState<string | null>(null)

  const reload = () => setTick(t => t + 1)

  function closeDetail() {
    setOpenMemberId(null)
    // A fine charged or a membership suspended in there changes this list.
    reload()
  }

  useEffect(() => {
    fetchLoans({ status: 'active' }).then(res => {
      if (res.error) toast.error(res.error)
      setLoans(res.loans)
      setLoading(false)
    })
  }, [tick])

  const overdue = loans.filter(l => l.due_date < today())

  return (
    <div className="space-y-8">
      <IssueForm onIssued={reload} />
      <ReturnForm onReturned={reload} />

      <section className="space-y-3">
        <h2 className="font-bold text-sm">
          Out now ({loans.length}){overdue.length > 0 && (
            <span className="ml-2 text-red-500">· {overdue.length} overdue</span>
          )}
        </h2>

        {loading ? (
          <Spinner />
        ) : loans.length === 0 ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))]">Nothing is on loan.</p>
        ) : (
          loans.map(loan => (
            <div
              key={loan.id}
              className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]"
            >
              <button
                type="button"
                onClick={() => setOpenMemberId(loan.member_id)}
                className="flex-1 min-w-[12rem] text-left rounded-lg -m-1 p-1 hover:bg-[hsl(var(--muted))] transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                title={`Open ${loan.member_name}'s card`}
              >
                <p className="font-semibold text-sm flex items-center gap-2">
                  {loan.title}
                  <BookCode code={loan.accession_number} />
                </p>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {loan.member_name} · {loan.member_code}
                </p>
              </button>
              <Cell label="Issued" value={fmt(loan.issued_at.slice(0, 10))} />
              <Cell label="Due" value={fmt(loan.due_date)} danger={loan.due_date < today()} />
              {loan.finePaise > 0 && <Cell label="Fine" value={paise(loan.finePaise)} danger />}
              <div className="flex items-center gap-2">
                <Action
                  id={`${loan.id}:renew`}
                  label="Renew"
                  icon={RefreshCw}
                  busy={busy}
                  setBusy={setBusy}
                  run={() => renewLoan(loan.id)}
                  onDone={reload}
                />
                <Action
                  id={`${loan.id}:return`}
                  label="Return"
                  icon={Undo2}
                  busy={busy}
                  setBusy={setBusy}
                  run={() => returnBook({ accessionNumber: loan.accession_number })}
                  onDone={reload}
                />
              </div>
            </div>
          ))
        )}
      </section>

      <Modal
        isOpen={!!openMemberId}
        onClose={closeDetail}
        title="Borrower"
        maxWidth="max-w-3xl"
      >
        {openMemberId && <MemberDetail key={openMemberId} memberId={openMemberId} />}
      </Modal>
    </div>
  )
}

// ---------------------------------------------------------------------------

/**
 * Two things to identify and one button. The block check runs as soon as both
 * are known, so the librarian sees "already holding 3 books" before they
 * commit rather than after.
 */
function IssueForm({ onIssued }: { onIssued: () => void }) {
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<MemberHit[]>([])
  const [picked, setPicked] = useState<MemberHit | null>(null)
  const [accession, setAccession] = useState('')
  const [busy, setBusy] = useState(false)

  const [check, setCheck] = useState<Awaited<ReturnType<typeof checkIssueAllowed>> | null>(null)
  const [overrideReason, setOverrideReason] = useState('')

  // Re-run the pre-flight whenever either half of the pair changes.
  useEffect(() => {
    if (!picked || !accession.trim()) {
      setCheck(null)
      return
    }
    let live = true
    checkIssueAllowed(
      picked.member_id ? { memberId: picked.member_id } : { userId: picked.user_id },
      { accessionNumber: accession.trim() },
    ).then(res => { if (live) setCheck(res) })
    return () => { live = false }
  }, [picked, accession])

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

  async function onIssue() {
    if (!picked) return
    setBusy(true)
    const res = await issueBook(
      picked.member_id ? { memberId: picked.member_id } : { userId: picked.user_id },
      { accessionNumber: accession.trim() },
      overrideReason.trim() || undefined,
    )
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setAccession('')
    setPicked(null)
    setResults([])
    setSearch('')
    setOverrideReason('')
    setCheck(null)
    onIssued()
  }

  const block = check?.block ?? null
  const overridable = check?.overridable ?? false
  const duePaise = check?.balancePaise ?? 0

  return (
    <Section title="Issue a book" icon={BookPlus}>
      {picked ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-semibold">{picked.full_name}</span>
          <span className="text-[hsl(var(--muted-foreground))]">{picked.member_code}</span>
          <span className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] text-[11px] font-semibold uppercase tracking-wider">
            {picked.member_category}
          </span>
          {duePaise > 0 && (
            <span className="text-xs text-red-500 font-semibold">{paise(duePaise)} due</span>
          )}
          {check && !check.error && (
            <span className="text-xs text-[hsl(var(--muted-foreground))]">{check.activeLoans ?? 0} out</span>
          )}
          <button
            onClick={() => { setPicked(null); setCheck(null) }}
            className="p-1 rounded-lg hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={runSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(var(--muted-foreground))]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by name or roll number..."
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
                  onClick={() => { setPicked(m); setResults([]) }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-[hsl(var(--muted))]"
                >
                  <span className="font-medium">{m.full_name}</span>
                  <span className="text-xs text-[hsl(var(--muted-foreground))]">
                    {m.member_code} · {m.member_category}
                    {m.status !== 'active' && <span className="text-red-500 ml-2">{m.status}</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {block && (
        <div className={cn(
          'flex items-start gap-2 p-3 rounded-xl text-sm',
          'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30',
        )}>
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-2 flex-1">
            <p className="font-semibold">{block.message}</p>
            {overridable ? (
              <>
                <p className="text-xs opacity-80">
                  You may issue anyway. The reason is recorded against your account.
                </p>
                <input
                  value={overrideReason}
                  onChange={e => setOverrideReason(e.target.value)}
                  placeholder="Reason for overriding..."
                  className="w-full px-3 py-2 rounded-lg border border-red-500/30 bg-[hsl(var(--background))] text-sm text-[hsl(var(--foreground))] focus:outline-none focus:ring-2 focus:ring-red-500/40"
                />
              </>
            ) : (
              <p className="text-xs opacity-80">This one cannot be overridden.</p>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <Field
          label="Accession number"
          value={accession}
          onChange={setAccession}
          placeholder="Scan or type the copy"
          className="flex-1 min-w-[14rem]"
          mono
        />
        <PrimaryButton
          onClick={onIssue}
          busy={busy}
          disabled={!picked || !accession.trim() || (!!block && (!overridable || !overrideReason.trim()))}
        >
          Issue
        </PrimaryButton>
      </div>
    </Section>
  )
}

/**
 * One field. The librarian is handed a book and scans it — who has it is the
 * database's problem, not something they should have to look up first.
 */
function ReturnForm({ onReturned }: { onReturned: () => void }) {
  const [accession, setAccession] = useState('')
  const [busy, setBusy] = useState(false)

  async function onReturn() {
    if (!accession.trim()) return
    setBusy(true)
    const res = await returnBook({ accessionNumber: accession.trim() })
    setBusy(false)
    if (res.error) return toast.error(res.error)
    // The fine and the new balance are in the message on purpose: the student
    // is standing there, and this is the moment to collect.
    toast.success(res.success!, { duration: res.finePaise ? 8000 : 4000 })
    setAccession('')
    onReturned()
  }

  return (
    <Section title="Take a book back" icon={Undo2}>
      <form
        onSubmit={e => { e.preventDefault(); onReturn() }}
        className="flex flex-wrap items-end gap-3"
      >
        <Field
          label="Accession number"
          value={accession}
          onChange={setAccession}
          placeholder="Scan the returned copy"
          className="flex-1 min-w-[14rem]"
          mono
          autoFocus
        />
        <PrimaryButton type="submit" busy={busy} disabled={!accession.trim()}>
          Return
        </PrimaryButton>
      </form>
    </Section>
  )
}
