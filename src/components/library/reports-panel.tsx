'use client'

import { useEffect, useState } from 'react'
import { BarChart3, Download, IndianRupee, Repeat, TrendingUp, Users } from 'lucide-react'
import { toast } from 'sonner'

import { fetchReportSummary, overdueCsv, type ReportSummary } from '@/actions/library/reports'
import { addDays, istToday } from '@/lib/library/dates'

import { Field, PrimaryButton, Section, Spinner, paise } from './library-ui'

/** Circulation, stock, money and the overdue export. */
export function ReportsPanel() {
  const today = istToday()
  const [from, setFrom] = useState(addDays(today, -30))
  const [to, setTo] = useState(today)
  const [summary, setSummary] = useState<ReportSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    fetchReportSummary(from, to).then(res => {
      if (res.error) toast.error(res.error)
      setSummary(res.summary)
      setLoading(false)
    })
    // The range is applied on submit, not per keystroke — a half-typed date is
    // not a range. `tick` is the submit; from/to are read when it fires.
  }, [tick])

  async function download() {
    setDownloading(true)
    const res = await overdueCsv()
    setDownloading(false)
    if (res.error || !res.csv) return toast.error(res.error ?? 'Nothing to export.')

    // Built and handed over in the browser: the CSV is already in memory and a
    // round trip to a download route would only add a second auth hop.
    const url = URL.createObjectURL(new Blob([res.csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = res.filename!
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={e => { e.preventDefault(); setLoading(true); setTick(t => t + 1) }}
        className="flex flex-wrap items-end gap-3"
      >
        <Field label="From" type="date" value={from} onChange={setFrom} />
        <Field label="To" type="date" value={to} onChange={setTo} />
        <PrimaryButton type="submit">Apply</PrimaryButton>
        <button
          type="button"
          onClick={download}
          disabled={downloading}
          className="px-4 py-2.5 rounded-xl bg-[hsl(var(--muted))] text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          Overdue CSV
        </button>
      </form>

      {loading || !summary ? (
        <Spinner />
      ) : (
        <>
          <Section title="Circulation" icon={Repeat}>
            <Stats
              items={[
                ['Issued', summary.circulation.issued],
                ['Returned', summary.circulation.returned],
                ['Renewed', summary.circulation.renewed],
                ['Out now', summary.circulation.active_now],
                ['Overdue now', summary.circulation.overdue_now, summary.circulation.overdue_now > 0],
              ]}
            />
          </Section>

          <Section title="Stock" icon={BarChart3}>
            <Stats
              items={[
                ['Titles', summary.stock.titles],
                ['Copies', summary.stock.copies],
                ['On shelf', summary.stock.available],
                ['On loan', summary.stock.issued],
                ['On hold', summary.stock.on_hold],
                ['Lost', summary.stock.lost, summary.stock.lost > 0],
                ['Damaged', summary.stock.damaged, summary.stock.damaged > 0],
              ]}
            />
          </Section>

          <Section title="Fines" icon={IndianRupee}>
            <Stats
              items={[
                ['Charged', paise(summary.fines.charged_paise)],
                ['Collected', paise(summary.fines.collected_paise)],
                ['Waived', paise(summary.fines.waived_paise)],
                ['Outstanding', paise(summary.fines.outstanding_paise), summary.fines.outstanding_paise > 0],
              ]}
            />
            <p className="text-xs text-[hsl(var(--muted-foreground))]">
              Charged, collected and waived are for the selected window. Outstanding is the live
              balance across every member, whenever it was incurred.
            </p>
          </Section>

          <Section title="Members and holds" icon={Users}>
            <Stats
              items={[
                ['Members', summary.members.total],
                ['Active', summary.members.active],
                ['Suspended', summary.members.suspended, summary.members.suspended > 0],
                ['Borrowed in window', summary.members.borrowed_in_window],
                ['Holds placed', summary.reservations.placed],
                ['Queued now', summary.reservations.pending_now],
                ['Awaiting pickup', summary.reservations.awaiting_pickup],
                ['Expired unclaimed', summary.reservations.expired],
              ]}
            />
          </Section>

          <Section title="Most issued titles" icon={TrendingUp}>
            {summary.top_titles.length === 0 ? (
              <p className="text-sm text-[hsl(var(--muted-foreground))]">Nothing was issued in this window.</p>
            ) : (
              <ol className="space-y-2">
                {summary.top_titles.map((t, i) => (
                  <li key={t.id} className="flex items-baseline gap-3">
                    <span className="text-sm font-mono text-[hsl(var(--muted-foreground))] w-5">{i + 1}.</span>
                    <span className="flex-1">
                      <span className="text-sm font-semibold">{t.title}</span>
                      {t.authors.length > 0 && (
                        <span className="text-xs text-[hsl(var(--muted-foreground))]"> · {t.authors.join(', ')}</span>
                      )}
                    </span>
                    <span className="text-sm font-bold">{t.issues}</span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </>
      )}
    </div>
  )
}

/** A row of figures. `danger` flags the ones the librarian has to act on. */
function Stats({ items }: { items: [string, string | number, boolean?][] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
      {items.map(([label, value, danger]) => (
        <div key={label}>
          <p className="text-2xl font-bold tabular-nums text-[hsl(var(--foreground))]">
            <span className={danger ? 'text-red-500' : undefined}>{value}</span>
          </p>
          <p className="text-xs text-[hsl(var(--muted-foreground))]">{label}</p>
        </div>
      ))}
    </div>
  )
}
