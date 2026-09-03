import { Library } from 'lucide-react'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { formatLoanDate as fmt, localToday as today } from '@/lib/constants'
import { formatPaise } from '@/lib/library/fines'
import { fetchMyLoans } from '@/actions/library/circulation'
import { fetchMyFines } from '@/actions/library/fines'
import { LibraryDesk } from '@/components/library/library-desk'
import { BookCode } from '@/components/library/library-ui'
import { RenewButton } from '@/components/library/renew-button'

export default async function LibraryPage() {
  const role = await getSessionRole()

  // Same route, two audiences: the librarian gets the desk, everyone else gets
  // their own loans. Saves a second route tree and a second layout guard.
  if (isLibrarian(role)) {
    return (
      <DashboardContainer title="Library Desk">
        <LibraryDesk />
      </DashboardContainer>
    )
  }

  const [{ loans }, { balancePaise, entries }] = await Promise.all([fetchMyLoans(), fetchMyFines()])

  // What they are actually being charged for. Reversed rows and the reversals
  // themselves drop out — they net to nothing and showing both halves to a
  // student reads as being charged twice.
  const charges = entries.filter(e => !e.reversed && e.entry_type !== 'reversal' && e.amount_paise > 0)

  return (
    <DashboardContainer title="Library">
      {balancePaise > 0 && (
        <div className="mb-4 p-4 rounded-2xl border border-red-500/30 bg-red-500/10 space-y-3">
          <p className="text-sm">
            <span className="font-semibold text-red-600 dark:text-red-400">
              {formatPaise(balancePaise)} outstanding.
            </span>{' '}
            <span className="text-[hsl(var(--muted-foreground))]">Settle it at the library desk.</span>
          </p>

          {/* Never just a number: a student who cannot see what a charge is for
              has no way to query it, and an unexplained fine is the one that
              ends up as an argument at the desk. */}
          {charges.length > 0 && (
            <ul className="space-y-1.5">
              {charges.map(entry => (
                <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 text-xs">
                  <span className="font-semibold text-[hsl(var(--foreground))]">
                    {formatPaise(entry.amount_paise)}
                  </span>
                  {/* Named per book: a student paying one fine of three needs
                      to know which book they are clearing. */}
                  <span className="text-[hsl(var(--foreground))]">
                    {entry.loan_title ?? entry.reason_code.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[hsl(var(--muted-foreground))] capitalize">
                    {entry.loan_title ? entry.reason_code.replace(/_/g, ' ') : ''}
                  </span>
                  {entry.reason_note && (
                    <span className="text-[hsl(var(--muted-foreground))]">— {entry.reason_note}</span>
                  )}
                  <span className="text-[hsl(var(--muted-foreground))] ml-auto">
                    {fmt(entry.created_at.slice(0, 10))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {loans.length === 0 ? (
        <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
          <Library className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
          <p className="text-sm font-semibold text-[hsl(var(--foreground))]">No books issued</p>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
            Books you borrow from the library will show up here with their due dates.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {loans.map((loan) => {
            const overdue = loan.due_date < today()
            return (
              <div
                key={loan.id}
                className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]"
              >
                <div className="flex-1 min-w-[12rem]">
                  <p className="font-semibold text-sm text-[hsl(var(--foreground))] flex items-center gap-2">
                    {loan.title}
                    <BookCode code={loan.accession_number} />
                  </p>
                  {loan.authors.length > 0 && (
                    <p className="text-xs text-[hsl(var(--muted-foreground))]">{loan.authors.join(', ')}</p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">Issued</p>
                  <p className="text-sm font-medium text-[hsl(var(--foreground))]">{fmt(loan.issued_at.slice(0, 10))}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">Due</p>
                  <p className={`text-sm font-medium ${overdue ? 'text-red-500' : 'text-[hsl(var(--foreground))]'}`}>
                    {fmt(loan.due_date)}
                    {overdue && loan.finePaise > 0 && (
                      <span className="ml-2 text-[10px] font-bold uppercase">
                        Overdue · {formatPaise(loan.finePaise)} fine
                      </span>
                    )}
                  </p>
                </div>
                {/* Renewing is the borrower's own action; the same checks the
                    desk runs apply, and the log records who pressed it. */}
                {!overdue && loan.renewal_count < loan.maxRenewals && <RenewButton loanId={loan.id} />}
              </div>
            )
          })}
        </div>
      )}
    </DashboardContainer>
  )
}
