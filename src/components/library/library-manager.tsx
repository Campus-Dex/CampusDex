'use client'

import { useState, useEffect } from 'react'
import {
  fetchIssues, searchStudents, issueBook, updateIssue, returnBook, settleFine, type StaffIssue,
} from '@/actions/library'
import { libraryFine, addDays } from '@/lib/constants'
import { BookPlus, Loader2, Search, X, Undo2, IndianRupee, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

type Student = { id: string; full_name: string; roll_no: string | null }

const today = () => new Date().toLocaleDateString('en-CA')
const fmt = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

/** The librarian's desk: issue a book, take it back, settle the fine. */
export function LibraryManager({ finePerDay, loanDays }: { finePerDay: number; loanDays: number }) {
  const [issues, setIssues] = useState<StaffIssue[]>([])
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<Student[]>([])
  const [picked, setPicked] = useState<Student | null>(null)
  const [title, setTitle] = useState('')
  const [code, setCode] = useState('')
  const [issuedOn, setIssuedOn] = useState(today)
  const [dueOn, setDueOn] = useState('')

  const reload = () => setTick(t => t + 1)

  useEffect(() => {
    fetchIssues().then(res => {
      if (res.error) toast.error(res.error)
      setIssues(res.issues)
      setLoading(false)
    })
  }, [tick])

  // Default due date = issue date + whatever loan length the admin has set.
  // Re-runs when the librarian backdates the issue, which is what they expect.
  useEffect(() => {
    setDueOn(addDays(issuedOn, loanDays))
  }, [issuedOn, loanDays])

  async function runSearch(e: React.FormEvent) {
    e.preventDefault()
    if (!search.trim()) return
    setSearching(true)
    const res = await searchStudents(search)
    setSearching(false)
    if (res.error) return toast.error(res.error)
    setResults(res.students)
    if (res.students.length === 0) toast.error('No student matched that.')
  }

  async function onIssue() {
    if (!picked) return
    setBusy('issue')
    const res = await issueBook(picked.id, title, code, issuedOn, dueOn)
    setBusy(null)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setTitle('')
    setCode('')
    setIssuedOn(today())
    setPicked(null)
    setResults([])
    setSearch('')
    reload()
  }

  const fineOf = (i: StaffIssue) => libraryFine(i.due_on, i.returned_on, finePerDay)

  const out = issues.filter(i => !i.returned_on)
  const owing = issues.filter(i => !i.fine_paid && fineOf(i) > 0)

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="w-5 h-5 animate-spin text-[hsl(var(--muted-foreground))]" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* ── Issue a book ─────────────────────────────────────────────── */}
      <section className="p-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] space-y-4">
        <h2 className="font-bold text-sm flex items-center gap-2">
          <BookPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Issue a book
        </h2>

        {picked ? (
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold">{picked.full_name}</span>
            {picked.roll_no && (
              <span className="text-[hsl(var(--muted-foreground))]">{picked.roll_no}</span>
            )}
            <button
              onClick={() => setPicked(null)}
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
                  placeholder="Search a student by name or roll number..."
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
                {results.map(s => (
                  <button
                    key={s.id}
                    onClick={() => { setPicked(s); setResults([]) }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-[hsl(var(--muted))]"
                  >
                    <span className="font-medium">{s.full_name}</span>
                    <span className="text-xs text-[hsl(var(--muted-foreground))]">{s.roll_no || '—'}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Book title"
            className="flex-1 min-w-[14rem] px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          <input
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="Book code"
            className="w-40 px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
          />
          <DateField label="Issue date" value={issuedOn} max={today()} onChange={setIssuedOn} />
          <DateField label="Due date" value={dueOn} min={issuedOn} onChange={setDueOn} />
          <button
            onClick={onIssue}
            disabled={!picked || !title.trim() || !issuedOn || !dueOn || busy === 'issue'}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-sm font-bold disabled:opacity-50 shadow-md hover:shadow-lg active:scale-95 transition-all"
          >
            {busy === 'issue' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Issue'}
          </button>
        </div>
      </section>

      {/* ── Out now ──────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="font-bold text-sm">Out now ({out.length})</h2>
        {out.length === 0 ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))]">Nothing is on loan.</p>
        ) : (
          out.map(i =>
            editing === i.id ? (
              <EditRow
                key={i.id}
                issue={i}
                onCancel={() => setEditing(null)}
                onSaved={() => { setEditing(null); reload() }}
              />
            ) : (
              <Row key={i.id} issue={i} fine={fineOf(i)}>
                <button
                  onClick={() => setEditing(i.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[hsl(var(--muted))] hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </button>
                <Action
                  id={i.id}
                  label="Return"
                  icon={Undo2}
                  busy={busy}
                  setBusy={setBusy}
                  run={() => returnBook(i.id)}
                  onDone={reload}
                />
              </Row>
            )
          )
        )}
      </section>

      {/* ── Fines ────────────────────────────────────────────────────── */}
      <section className="space-y-3">
        <h2 className="font-bold text-sm flex items-center gap-1.5">
          <IndianRupee className="w-4 h-4" />
          Fines outstanding ({owing.length})
        </h2>
        {owing.length === 0 ? (
          <p className="text-sm text-[hsl(var(--muted-foreground))]">No fines to collect.</p>
        ) : (
          owing.map(i => (
            <Row key={i.id} issue={i} fine={fineOf(i)}>
              <Action
                id={i.id + ':paid'}
                label="Mark paid"
                busy={busy}
                setBusy={setBusy}
                run={() => settleFine(i.id, false)}
                onDone={reload}
              />
              <Action
                id={i.id + ':waive'}
                label="Waive"
                busy={busy}
                setBusy={setBusy}
                run={() => settleFine(i.id, true)}
                onDone={reload}
              />
            </Row>
          ))
        )}
      </section>
    </div>
  )
}

/** A loan being corrected: same fields as the issue form, minus the borrower. */
function EditRow({ issue, onCancel, onSaved }: {
  issue: StaffIssue; onCancel: () => void; onSaved: () => void
}) {
  const [title, setTitle] = useState(issue.book_title)
  const [code, setCode] = useState(issue.book_code ?? '')
  const [issuedOn, setIssuedOn] = useState(issue.issued_on)
  const [dueOn, setDueOn] = useState(issue.due_on)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    const res = await updateIssue(issue.id, title, code, issuedOn, dueOn)
    setSaving(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    onSaved()
  }

  return (
    <div className="p-4 rounded-2xl border border-blue-500/50 bg-[hsl(var(--card))] space-y-3">
      <p className="text-xs text-[hsl(var(--muted-foreground))]">
        Editing {issue.student_name}{issue.student_roll ? ` · ${issue.student_roll}` : ''}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Book title"
          className="flex-1 min-w-[14rem] px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
        />
        <input
          value={code}
          onChange={e => setCode(e.target.value)}
          placeholder="Book code"
          className="w-40 px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
        />
        <DateField label="Issue date" value={issuedOn} onChange={setIssuedOn} />
        <DateField label="Due date" value={dueOn} min={issuedOn} onChange={setDueOn} />
        <button
          onClick={save}
          disabled={!title.trim() || saving}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-500 text-white text-sm font-bold disabled:opacity-50 shadow-md active:scale-95 transition-all"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
        </button>
        <button
          onClick={onCancel}
          className="px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The copy's code, the one string the desk and the borrower match on. */
export function BookCode({ code }: { code: string }) {
  return (
    <span className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] text-[11px] font-mono font-semibold tracking-wider text-[hsl(var(--muted-foreground))]">
      {code}
    </span>
  )
}

function DateField({ label, value, min, max, onChange }: {
  label: string; value: string; min?: string; max?: string; onChange: (v: string) => void
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={e => onChange(e.target.value)}
        className="px-4 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
      />
    </label>
  )
}

function Row({ issue, fine, children }: { issue: StaffIssue; fine: number; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
      <div className="flex-1 min-w-[12rem]">
        <p className="font-semibold text-sm flex items-center gap-2">
          {issue.book_title}
          {issue.book_code && <BookCode code={issue.book_code} />}
        </p>
        <p className="text-xs text-[hsl(var(--muted-foreground))]">
          {issue.student_name}{issue.student_roll ? ` · ${issue.student_roll}` : ''}
        </p>
      </div>
      <Cell label="Issued" value={fmt(issue.issued_on)} />
      <Cell label="Due" value={fmt(issue.due_on)} danger={fine > 0} />
      {issue.returned_on && <Cell label="Returned" value={fmt(issue.returned_on)} />}
      {fine > 0 && <Cell label="Fine" value={`₹${fine}`} danger />}
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}

function Cell({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">{label}</p>
      <p className={cn('text-sm font-medium', danger ? 'text-red-500' : 'text-[hsl(var(--foreground))]')}>
        {value}
      </p>
    </div>
  )
}

/** Two-click confirm, same as the admin tabs: these change someone's record. */
function Action({ id, label, icon: Icon, busy, setBusy, run, onDone }: {
  id: string
  label: string
  icon?: any
  busy: string | null
  setBusy: (b: string | null) => void
  run: () => Promise<{ error?: string; success?: string }>
  onDone: () => void
}) {
  const [armed, setArmed] = useState(false)

  async function onClick() {
    if (!armed) {
      setArmed(true)
      setTimeout(() => setArmed(false), 4000)
      return
    }
    setArmed(false)
    setBusy(id)
    const res = await run()
    setBusy(null)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    onDone()
  }

  return (
    <button
      onClick={onClick}
      disabled={busy === id}
      className={cn(
        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50',
        armed
          ? 'bg-red-500 text-white'
          : 'bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400'
      )}
    >
      {busy === id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : Icon && <Icon className="w-3.5 h-3.5" />}
      {armed ? 'Confirm' : label}
    </button>
  )
}
