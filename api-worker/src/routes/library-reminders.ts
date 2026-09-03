import { createClient } from '@supabase/supabase-js'

// Same reasoning as accrue-library-fines: reach into the Next app's source so
// the reminder's fine figure and the desk's fine figure come from one
// implementation. Both files are pure TypeScript, so esbuild bundles them.
import { istToday } from '../../../src/lib/library/dates'
import { fineForLoan, parseSnapshot } from '../../../src/lib/library/fines'
import { reminderFor, reminderText } from '../../../src/lib/library/reminders'

// ─── Due-date reminders (cron) ──────────────────────────────────────────────
// Shares the hourly trigger with the fine accrual. Running 24x a day is safe
// because library_record_reminders claims a (loan, event, day) slot with a
// unique index and only reports back the rows it genuinely won — see 192. The
// first run of the day sends; the other 23 write nothing and return zero.
//
// Service role, because library_record_reminders is granted to service_role
// alone: nobody notifies a student from a browser.

const CHUNK = 500

export async function sendLibraryReminders(): Promise<number> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error('sendLibraryReminders: SUPABASE_SERVICE_ROLE_KEY is not configured on the worker')
  }

  const supabase = createClient(url, serviceKey)
  const today = istToday()

  const { data: closureRows, error: closureError } = await supabase
    .from('library_closures')
    .select('closure_date')
  if (closureError) throw new Error(`library closures: ${closureError.message}`)
  const closures = new Set(((closureRows || []) as { closure_date: string }[]).map(r => r.closure_date))

  // Every active loan, not just the late ones: 'due tomorrow' is the reminder
  // that actually prevents a fine, and it fires before the book is late.
  const { data: loans, error: loanError } = await supabase
    .from('library_loans')
    .select('id, due_date, rule_snapshot, library_books(title), library_member_profiles(user_id)')
    .eq('status', 'active')
    .order('due_date', { ascending: true })
    .limit(CHUNK)
  if (loanError) throw new Error(`library loans: ${loanError.message}`)

  const rows = ((loans || []) as any[])
    .map(loan => {
      const event = reminderFor(loan.due_date, today)
      const userId = loan.library_member_profiles?.user_id
      if (!event || !userId) return null

      const finePaise = fineForLoan(parseSnapshot(loan.rule_snapshot), loan.due_date, today, closures)
      const { title, message } = reminderText(
        event,
        loan.library_books?.title ?? 'A library book',
        loan.due_date,
        finePaise,
      )

      return {
        loan_id: loan.id,
        event_key: event,
        on_date: today,
        user_id: userId,
        title,
        message,
      }
    })
    .filter(Boolean)

  if (rows.length === 0) return 0

  const { data: sent, error } = await supabase.rpc('library_record_reminders' as any, { p_rows: rows })
  if (error) throw new Error(`library_record_reminders: ${error.message}`)

  return ((sent as unknown[]) ?? []).length
}
