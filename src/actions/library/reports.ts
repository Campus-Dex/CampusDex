'use server'

import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { addDays, istToday } from '@/lib/library/dates'
import { fineForLoan, formatPaise, parseSnapshot } from '@/lib/library/fines'
import { fetchClosures, findCopyByAnyCode } from '@/lib/library/member-lookup'

async function verifyLibrarian() {
  const user = await getSessionUser()
  if (!user) return null
  return isLibrarian(await getSessionRole()) ? user : null
}

export type ReportSummary = {
  from: string
  to: string
  stock: {
    titles: number; copies: number; available: number; issued: number
    on_hold: number; lost: number; damaged: number
  }
  circulation: {
    issued: number; returned: number; renewed: number
    active_now: number; overdue_now: number
  }
  members: { total: number; active: number; suspended: number; borrowed_in_window: number }
  fines: {
    charged_paise: number; collected_paise: number
    waived_paise: number; outstanding_paise: number
  }
  top_titles: { id: string; title: string; authors: string[]; issues: number }[]
  reservations: { placed: number; pending_now: number; awaiting_pickup: number; expired: number }
}

/**
 * The whole reports tab in one round trip. The aggregation runs in Postgres
 * (migration 193) rather than here — counting a term's loans is a job for the
 * database, not for pulling every row across the wire to length() it.
 */
export async function fetchReportSummary(from?: string, to?: string): Promise<{
  summary: ReportSummary | null
  error?: string
}> {
  const user = await verifyLibrarian()
  if (!user) return { summary: null, error: 'Unauthorized' }

  const today = istToday()
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('library_report_summary' as any, {
    p_from: from || addDays(today, -30),
    p_to: to || today,
  })
  if (error) return { summary: null, error: error.message }

  return { summary: data as ReportSummary }
}

// ---------------------------------------------------------------------------
// Overdue export
// ---------------------------------------------------------------------------

const CSV_HEADER = 'Accession,Title,Member Code,Member Name,Issued,Due,Days Late,Fine'

/**
 * The overdue list as CSV, for the notice board and the email the office sends
 * every term. Built as a string here rather than through the worker's CSV route
 * because it is one query and no auth hop — see attendance-csv for the case
 * that genuinely needs a Worker.
 */
export async function overdueCsv(): Promise<{ csv?: string; filename?: string; error?: string }> {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const today = istToday()

  const { data, error } = await supabase
    .from('library_loans')
    .select(`
      due_date, issued_at, rule_snapshot,
      library_copies(accession_number),
      library_books(title),
      library_member_profiles(member_code, profiles(full_name))
    `)
    .eq('status', 'active')
    .lt('due_date', today)
    .order('due_date', { ascending: true })
  if (error) return { error: error.message }

  const closures = await fetchClosures(supabase)
  const rows = ((data || []) as any[]).map(r => {
    const fine = fineForLoan(parseSnapshot(r.rule_snapshot), r.due_date, today, closures)
    const daysLate = Math.round(
      (Date.parse(today + 'T00:00:00Z') - Date.parse(r.due_date + 'T00:00:00Z')) / 86_400_000,
    )
    return [
      r.library_copies?.accession_number ?? '',
      r.library_books?.title ?? '',
      r.library_member_profiles?.member_code ?? '',
      r.library_member_profiles?.profiles?.full_name ?? '',
      r.issued_at?.slice(0, 10) ?? '',
      r.due_date,
      String(daysLate),
      formatPaise(fine),
    ].map(csvCell).join(',')
  })

  return {
    csv: [CSV_HEADER, ...rows].join('\r\n'),
    filename: `library-overdue-${today}.csv`,
  }
}

/**
 * Quotes a field for CSV. The leading-punctuation guard is the important half:
 * a title starting with '=' is a formula to Excel, and a library catalogue is
 * exactly the kind of file somebody opens in Excel.
 */
function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

// ---------------------------------------------------------------------------
// Stock-take
// ---------------------------------------------------------------------------

export type StockTake = {
  id: string
  started_at: string
  closed_at: string | null
  shelf_prefix: string | null
  note: string | null
  scanned: number
}

export type StockTakeReport = StockTake & {
  expected: number
  /** On the shelf per the database, but nobody scanned it. */
  missing: { copy_id: string; accession_number: string; title: string; shelf_location: string | null }[]
  /** Scanned, but the database says it is out on loan or already written off. */
  unexpected: { copy_id: string; accession_number: string; title: string; status: string }[]
}

/** Copies a shelf walk should find: on the shelf now, not deleted. */
const SHELF_STATUSES = ['available', 'reserved_hold']

export async function startStockTake(shelfPrefix?: string, note?: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data, error } = await (supabase.from('library_stock_takes') as any)
    .insert({
      started_by: user.id,
      shelf_prefix: shelfPrefix?.trim() || null,
      note: note?.trim() || null,
    })
    .select('id')
    .single()
  // library_stock_takes_one_open_idx: two overlapping counts produce two
  // disagreeing missing-lists and neither can be trusted.
  if (error?.code === '23505') return { error: 'An audit is already open. Close it before starting another.' }
  if (error) return { error: error.message }

  return { stockTakeId: data.id as string, success: 'Audit started. Start scanning the shelves.' }
}

/** The open audit, if there is one. */
export async function fetchOpenStockTake(): Promise<{ stockTake: StockTake | null }> {
  const user = await verifyLibrarian()
  if (!user) return { stockTake: null }

  const supabase = await createClient()
  const { data } = await supabase
    .from('library_stock_takes')
    .select('id, started_at, closed_at, shelf_prefix, note')
    .is('closed_at', null)
    .maybeSingle()
  if (!data) return { stockTake: null }

  const { count } = await supabase
    .from('library_stock_scans')
    .select('id', { count: 'exact', head: true })
    .eq('stock_take_id', (data as any).id)

  return { stockTake: { ...(data as any), scanned: count ?? 0 } }
}

/**
 * Records one scanned copy. Re-scanning a shelf is normal, so a duplicate is a
 * success and not an error — the scanner must never stop the person walking the
 * aisle to tell them something they do not care about.
 */
export async function scanCopy(stockTakeId: string, code: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const trimmed = code.trim()
  if (!trimmed) return { error: 'Scan or type an accession number.' }

  const supabase = await createClient()
  // Same accession-then-barcode lookup the desk scanner uses, rather than a
  // hand-built `.or()` filter — the scanned string goes into a bound eq(),
  // never into PostgREST filter syntax.
  const copy = await findCopyByAnyCode(supabase, trimmed)
  if (!copy) return { error: `Nothing in the register matches "${trimmed}".` }

  const { data: book } = await supabase
    .from('library_books').select('title').eq('id', copy.book_id).maybeSingle()

  const { error } = await (supabase.from('library_stock_scans') as any)
    .insert({ stock_take_id: stockTakeId, copy_id: copy.id, scanned_by: user.id })
  if (error && error.code !== '23505') return { error: error.message }

  return {
    accessionNumber: copy.accession_number,
    title: ((book as any)?.title ?? 'Unknown title') as string,
    status: copy.status as string,
    duplicate: error?.code === '23505',
    success: error?.code === '23505'
      ? `${copy.accession_number} already counted.`
      : `${copy.accession_number} counted.`,
  }
}

/**
 * The audit result: what the shelf should hold, minus what was scanned. The
 * difference is computed here rather than in SQL because both sides are a few
 * thousand rows at most and a set difference in TypeScript is far easier to
 * read than the anti-join that replaces it.
 */
export async function stockTakeReport(stockTakeId: string): Promise<{
  report: StockTakeReport | null
  error?: string
}> {
  const user = await verifyLibrarian()
  if (!user) return { report: null, error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: take } = await supabase
    .from('library_stock_takes')
    .select('id, started_at, closed_at, shelf_prefix, note')
    .eq('id', stockTakeId)
    .maybeSingle()
  if (!take) return { report: null, error: 'Audit not found.' }

  const t = take as any

  let expectedQuery = supabase
    .from('library_copies')
    .select('id, accession_number, shelf_location, library_books(title)')
    .in('status', SHELF_STATUSES)
    .is('deleted_at', null)
  if (t.shelf_prefix) expectedQuery = expectedQuery.ilike('shelf_location', `${t.shelf_prefix}%`)

  const [{ data: expected }, { data: scans }] = await Promise.all([
    expectedQuery,
    supabase
      .from('library_stock_scans')
      .select('copy_id, library_copies(accession_number, status, library_books(title))')
      .eq('stock_take_id', stockTakeId),
  ])

  const scanned = new Set(((scans || []) as any[]).map(s => s.copy_id))
  const expectedRows = (expected || []) as any[]

  return {
    report: {
      ...t,
      scanned: scanned.size,
      expected: expectedRows.length,
      missing: expectedRows
        .filter(c => !scanned.has(c.id))
        .map(c => ({
          copy_id: c.id,
          accession_number: c.accession_number,
          title: c.library_books?.title ?? 'Unknown title',
          shelf_location: c.shelf_location,
        })),
      // Scanned but not expected on the shelf — usually a book handed back
      // without being checked in, which is worth knowing about.
      unexpected: ((scans || []) as any[])
        .filter(s => !SHELF_STATUSES.includes(s.library_copies?.status))
        .map(s => ({
          copy_id: s.copy_id,
          accession_number: s.library_copies?.accession_number ?? '—',
          title: s.library_copies?.library_books?.title ?? 'Unknown title',
          status: s.library_copies?.status ?? 'unknown',
        })),
    },
  }
}

export async function closeStockTake(stockTakeId: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { error } = await (supabase.from('library_stock_takes') as any)
    .update({ closed_at: new Date().toISOString() })
    .eq('id', stockTakeId)
    .is('closed_at', null)
  if (error) return { error: error.message }

  // Deliberately does NOT write off the missing copies. A book missing from one
  // walk turns up on the next shelf over more often than it is actually lost;
  // writing off is a per-copy decision the librarian makes from the report.
  return { success: 'Audit closed.' }
}

// ---------------------------------------------------------------------------
// Clearance
// ---------------------------------------------------------------------------

export type ClearanceCheck = {
  memberId: string
  memberCode: string
  memberName: string
  outstandingLoans: { title: string; accession_number: string; due_date: string }[]
  liveHolds: number
  balancePaise: number
  clear: boolean
  lastCleared: { cleared_on: string; note: string | null } | null
}

/**
 * Is this member clear? Reads live state — books still out, holds still queued,
 * money still owed. Issuing the certificate is a separate call, so the desk
 * always sees what it is signing before it signs.
 */
export async function checkClearance(memberCode: string): Promise<{
  check: ClearanceCheck | null
  error?: string
}> {
  const user = await verifyLibrarian()
  if (!user) return { check: null, error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: member } = await supabase
    .from('library_member_profiles')
    .select('id, member_code, profiles(full_name)')
    .eq('member_code', memberCode.trim())
    .maybeSingle()
  if (!member) return { check: null, error: `No member with code "${memberCode.trim()}".` }

  const m = member as any
  const [{ data: loans }, { count: holds }, { data: balance }, { data: last }] = await Promise.all([
    supabase
      .from('library_loans')
      .select('due_date, library_copies(accession_number), library_books(title)')
      .eq('member_id', m.id)
      .eq('status', 'active')
      .order('due_date', { ascending: true }),
    supabase
      .from('library_reservations')
      .select('id', { count: 'exact', head: true })
      .eq('member_id', m.id)
      .in('status', ['pending', 'ready']),
    supabase.rpc('library_member_balance' as any, { p_member_id: m.id }),
    supabase
      .from('library_clearances')
      .select('cleared_on, note')
      .eq('member_id', m.id)
      .order('cleared_on', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const outstandingLoans = ((loans || []) as any[]).map(l => ({
    title: l.library_books?.title ?? 'Unknown title',
    accession_number: l.library_copies?.accession_number ?? '—',
    due_date: l.due_date,
  }))
  const balancePaise = Number(balance ?? 0)

  return {
    check: {
      memberId: m.id,
      memberCode: m.member_code,
      memberName: m.profiles?.full_name ?? 'Unknown',
      outstandingLoans,
      liveHolds: holds ?? 0,
      balancePaise,
      // Holds do not block clearance: an uncollected hold costs the library
      // nothing and expires on its own. Books and money do.
      clear: outstandingLoans.length === 0 && balancePaise <= 0,
      lastCleared: (last as any) ?? null,
    },
  }
}

/**
 * Issues the no-dues record. Re-checks server-side rather than trusting what
 * the desk was shown — the page may have been open since before the student
 * borrowed another book.
 */
export async function issueClearance(memberCode: string, note?: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const { check, error } = await checkClearance(memberCode)
  if (error || !check) return { error: error ?? 'Member not found.' }

  if (!check.clear) {
    const reasons = [
      check.outstandingLoans.length ? `${check.outstandingLoans.length} book(s) still out` : null,
      check.balancePaise > 0 ? `${formatPaise(check.balancePaise)} outstanding` : null,
    ].filter(Boolean)
    return { error: `Not clear: ${reasons.join(' and ')}.`, code: 'NOT_CLEAR' }
  }

  const supabase = await createClient()
  const { error: insertError } = await (supabase.from('library_clearances') as any).insert({
    member_id: check.memberId,
    cleared_by: user.id,
    // Frozen onto the row: what was true the day it was signed. Both are zero
    // here by definition, and recorded anyway so the certificate is readable
    // without re-deriving anything from a ledger that has since moved on.
    loans_outstanding: 0,
    balance_paise: 0,
    note: note?.trim() || null,
  })
  if (insertError) return { error: insertError.message }

  return { success: `${check.memberName} cleared. No books out, no dues.` }
}
