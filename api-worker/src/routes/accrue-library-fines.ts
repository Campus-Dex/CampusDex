import { createClient } from '@supabase/supabase-js'

// Reaching into the Next app's source on purpose: the fine rules must have
// exactly ONE implementation. A copy of this arithmetic living in the cron is
// how a student ends up owing one amount at the desk and another on their
// phone. Both files are pure TypeScript with no Next.js imports so esbuild can
// bundle them into the Worker.
import { addDays, istToday } from '../../../src/lib/library/dates'
import { fineForLoan, parseSnapshot } from '../../../src/lib/library/fines'

// ─── Overdue fine accrual (cron) ────────────────────────────────────────────
// A fine that only materialises when the book comes back is invisible: the
// student cannot see what they owe, and the clearance report reads zero for
// someone holding an overdue book. So the sweep writes the accrual daily.
//
// Every row carries accrual_through_date, and a partial unique index on
// (loan_id, accrual_through_date) makes the insert idempotent — this runs on
// the existing HOURLY trigger rather than a new daily one, and charges once.
//
// Service role, because library_record_accruals is granted to service_role
// alone: nobody should be able to charge a student from a browser.

const CHUNK = 500

export async function accrueLibraryFines(): Promise<number> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error('accrueLibraryFines: SUPABASE_SERVICE_ROLE_KEY is not configured on the worker')
  }

  const supabase = createClient(url, serviceKey)
  const today = istToday()
  // Charge only for days that have finished. Today is still running, and the
  // book may yet come back before closing time.
  const through = addDays(today, -1)

  const { data: closureRows, error: closureError } = await supabase
    .from('library_closures')
    .select('closure_date')
  if (closureError) throw new Error(`library closures: ${closureError.message}`)
  const closures = new Set(((closureRows || []) as { closure_date: string }[]).map(r => r.closure_date))

  const { data: loans, error: loanError } = await supabase
    .from('library_loans')
    .select('id, member_id, due_date, rule_snapshot')
    .eq('status', 'active')
    .lt('due_date', today)
    .order('due_date', { ascending: true })
    .limit(CHUNK)
  if (loanError) throw new Error(`library loans: ${loanError.message}`)

  const overdue = (loans || []) as {
    id: string; member_id: string; due_date: string; rule_snapshot: unknown
  }[]
  if (overdue.length === 0) return 0

  // What each loan has already been charged, in one read rather than per loan.
  const { data: priorRows, error: priorError } = await supabase
    .from('library_fine_ledger')
    .select('loan_id, amount_paise')
    .eq('entry_type', 'accrual')
    .eq('reason_code', 'overdue_fine')
    .in('loan_id', overdue.map(l => l.id))
  if (priorError) throw new Error(`library ledger: ${priorError.message}`)

  const alreadyCharged = new Map<string, number>()
  for (const row of (priorRows || []) as { loan_id: string; amount_paise: number }[]) {
    alreadyCharged.set(row.loan_id, (alreadyCharged.get(row.loan_id) ?? 0) + row.amount_paise)
  }

  const rows = overdue
    .map(loan => {
      const owed = fineForLoan(parseSnapshot(loan.rule_snapshot), loan.due_date, through, closures)
      // Delta, not the total: a loan that reached its cap yesterday owes
      // nothing more today, and no row is written for it.
      const delta = owed - (alreadyCharged.get(loan.id) ?? 0)
      return delta > 0
        ? {
            member_id: loan.member_id,
            loan_id: loan.id,
            amount_paise: delta,
            accrual_through_date: through,
          }
        : null
    })
    .filter(Boolean)

  if (rows.length === 0) return 0

  const { data: inserted, error } = await supabase.rpc('library_record_accruals' as any, { p_rows: rows })
  if (error) throw new Error(`library_record_accruals: ${error.message}`)

  return (inserted as number) ?? 0
}
