'use client'

import { useEffect, useRef, useState } from 'react'
import { ClipboardCheck, ScanLine, ShieldCheck, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'

import { markCopyLost } from '@/actions/library/fines'
import {
  checkClearance, closeStockTake, fetchOpenStockTake, issueClearance,
  scanCopy, startStockTake, stockTakeReport,
  type ClearanceCheck, type StockTake, type StockTakeReport,
} from '@/actions/library/reports'

import { Action, BookCode, Cell, Field, PrimaryButton, Section, Spinner, paise } from './library-ui'

/** The two end-of-term jobs: count the shelves, then sign people off. */
export function AuditPanel() {
  return (
    <div className="space-y-8">
      <StockTakeSection />
      <ClearanceSection />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Stock-take
// ---------------------------------------------------------------------------

function StockTakeSection() {
  const [take, setTake] = useState<StockTake | null>(null)
  const [report, setReport] = useState<StockTakeReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [shelf, setShelf] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const scanBox = useRef<HTMLInputElement>(null)

  useEffect(() => {
    fetchOpenStockTake().then(res => {
      setTake(res.stockTake)
      setLoading(false)
    })
  }, [])

  async function begin() {
    setStarting(true)
    const res = await startStockTake(shelf)
    setStarting(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    const open = await fetchOpenStockTake()
    setTake(open.stockTake)
    setReport(null)
  }

  /**
   * One scan. The box is cleared and refocused immediately so a barcode gun
   * firing Enter between reads never drops a book.
   */
  async function scan(e: React.FormEvent) {
    e.preventDefault()
    if (!take || !code.trim()) return

    const scanned = code
    setCode('')
    scanBox.current?.focus()

    const res = await scanCopy(take.id, scanned)
    if (res.error) return toast.error(res.error)

    if (res.duplicate) toast(res.success!)
    else {
      toast.success(`${res.title} — ${res.success}`)
      setTake(t => (t ? { ...t, scanned: t.scanned + 1 } : t))
    }
  }

  async function showReport() {
    if (!take) return
    const res = await stockTakeReport(take.id)
    if (res.error) return toast.error(res.error)
    setReport(res.report)
  }

  async function close() {
    if (!take) return
    const res = await closeStockTake(take.id)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setTake(null)
    setReport(null)
  }

  if (loading) return <Spinner />

  return (
    <Section
      title="Shelf audit"
      icon={ScanLine}
      action={take ? <button onClick={close} className="text-xs font-semibold text-red-500 hover:underline">Close audit</button> : undefined}
    >
      {!take ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field
            label="Shelf prefix (optional)"
            value={shelf}
            onChange={setShelf}
            placeholder="Leave blank to count everything"
            className="flex-1 min-w-[14rem]"
          />
          <PrimaryButton onClick={begin} busy={starting}>Start audit</PrimaryButton>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Cell label="Started" value={new Date(take.started_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' })} />
            <Cell label="Shelves" value={take.shelf_prefix ? `${take.shelf_prefix}*` : 'All'} />
            <Cell label="Counted" value={String(take.scanned)} />
          </div>

          <form onSubmit={scan} className="flex gap-2">
            <input
              ref={scanBox}
              autoFocus
              value={code}
              onChange={e => setCode(e.target.value)}
              placeholder="Scan or type an accession number..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            <PrimaryButton type="submit">Count</PrimaryButton>
          </form>

          <button onClick={showReport} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
            Show what is missing
          </button>

          {report && <MissingList report={report} busy={busy} setBusy={setBusy} onChanged={showReport} />}
        </div>
      )}
    </Section>
  )
}

function MissingList({ report, busy, setBusy, onChanged }: {
  report: StockTakeReport
  busy: string | null
  setBusy: (b: string | null) => void
  onChanged: () => void
}) {
  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Cell label="Expected" value={String(report.expected)} />
        <Cell label="Counted" value={String(report.scanned)} />
        <Cell label="Missing" value={String(report.missing.length)} danger={report.missing.length > 0} />
      </div>

      {report.missing.length > 0 && (
        <div>
          <p className="text-sm font-semibold flex items-center gap-2 mb-2">
            <TriangleAlert className="w-4 h-4 text-amber-500" />
            Not found on the shelf
          </p>
          {/* Writing off is per copy and deliberate: a book missing from one
              walk turns up on the next shelf over more often than it is lost. */}
          {report.missing.map(m => (
            <div key={m.copy_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 border-b border-[hsl(var(--border))] last:border-0">
              <div className="flex-1 min-w-[12rem]">
                <p className="text-sm font-semibold">{m.title}</p>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  <BookCode code={m.accession_number} /> {m.shelf_location ?? 'no shelf recorded'}
                </p>
              </div>
              <Action
                id={`lost-${m.copy_id}`}
                label="Mark lost"
                busy={busy}
                setBusy={setBusy}
                run={() => markCopyLost(m.copy_id, undefined, 'Not found during shelf audit')}
                onDone={onChanged}
              />
            </div>
          ))}
        </div>
      )}

      {report.unexpected.length > 0 && (
        <div>
          <p className="text-sm font-semibold mb-2">Counted but not expected on the shelf</p>
          {report.unexpected.map(u => (
            <p key={u.copy_id} className="text-xs text-[hsl(var(--muted-foreground))] py-1">
              <BookCode code={u.accession_number} /> {u.title} — recorded as {u.status.replace('_', ' ')}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Clearance
// ---------------------------------------------------------------------------

function ClearanceSection() {
  const [code, setCode] = useState('')
  const [check, setCheck] = useState<ClearanceCheck | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(e: React.FormEvent) {
    e.preventDefault()
    if (!code.trim()) return
    setBusy(true)
    const res = await checkClearance(code)
    setBusy(false)
    if (res.error) { setCheck(null); return toast.error(res.error) }
    setCheck(res.check)
  }

  async function sign() {
    setBusy(true)
    const res = await issueClearance(code, note)
    setBusy(false)
    if (res.error) return toast.error(res.error)
    toast.success(res.success!)
    setNote('')
    // Re-read so the card shows the clearance that was just signed.
    const again = await checkClearance(code)
    setCheck(again.check)
  }

  return (
    <Section title="No-dues clearance" icon={ShieldCheck}>
      <form onSubmit={run} className="flex flex-wrap items-end gap-3">
        <Field
          label="Member code"
          value={code}
          onChange={setCode}
          placeholder="Roll number"
          mono
          className="flex-1 min-w-[12rem]"
        />
        <PrimaryButton type="submit" busy={busy}>Check</PrimaryButton>
      </form>

      {check && (
        <div className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="flex-1 min-w-[10rem]">
              <p className="font-semibold text-sm">{check.memberName}</p>
              <BookCode code={check.memberCode} />
            </div>
            <Cell label="Books out" value={String(check.outstandingLoans.length)} danger={check.outstandingLoans.length > 0} />
            <Cell label="Dues" value={paise(check.balancePaise)} danger={check.balancePaise > 0} />
            <Cell label="Holds" value={String(check.liveHolds)} />
          </div>

          {check.outstandingLoans.length > 0 && (
            <div>
              {check.outstandingLoans.map(l => (
                <p key={l.accession_number} className="text-xs text-[hsl(var(--muted-foreground))] py-1">
                  <BookCode code={l.accession_number} /> {l.title} — due {l.due_date}
                </p>
              ))}
            </div>
          )}

          {check.lastCleared && (
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Last cleared on {check.lastCleared.cleared_on}
              {check.lastCleared.note ? ` — ${check.lastCleared.note}` : ''}.
            </p>
          )}

          {check.clear ? (
            <div className="flex flex-wrap items-end gap-3">
              <Field
                label="Note (optional)"
                value={note}
                onChange={setNote}
                placeholder="e.g. Final year clearance"
                className="flex-1 min-w-[14rem]"
              />
              <PrimaryButton onClick={sign} busy={busy}>
                <ClipboardCheck className="w-4 h-4" />
                Issue clearance
              </PrimaryButton>
            </div>
          ) : (
            <p className="text-sm font-semibold text-red-500">
              Not clear — books have to come back and dues have to be settled first.
            </p>
          )}
        </div>
      )}
    </Section>
  )
}
