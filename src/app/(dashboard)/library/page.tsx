import { Library } from 'lucide-react'
import { DashboardContainer } from '@/components/ui/dashboard-container'
import { getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { libraryFine } from '@/lib/constants'
import { fetchMyIssuedBooks, fetchLibrarySettings } from '@/actions/library'
import { LibraryManager, BookCode } from '@/components/library/library-manager'

const fmt = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

const today = () => new Date().toISOString().slice(0, 10)

export default async function LibraryPage() {
  const [role, settings] = await Promise.all([getSessionRole(), fetchLibrarySettings()])

  // Same route, two audiences: the librarian gets the desk, everyone else gets
  // their own loans. Saves a second route tree and a second layout guard.
  if (isLibrarian(role)) {
    return (
      <DashboardContainer title="Library Desk">
        <LibraryManager finePerDay={settings.finePerDay} loanDays={settings.loanDays} />
      </DashboardContainer>
    )
  }

  const books = await fetchMyIssuedBooks()

  return (
    <DashboardContainer title="Library">
      {books.length === 0 ? (
        <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-dashed border-[hsl(var(--border))] text-center bg-card">
          <Library className="w-8 h-8 text-[hsl(var(--muted-foreground))] mx-auto mb-3" />
          <p className="text-sm font-semibold text-[hsl(var(--foreground))]">No books issued</p>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
            Books you borrow from the library will show up here with their due dates.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {books.map((b) => {
            const overdue = b.due_on < today()
            const fine = libraryFine(b.due_on, null, settings.finePerDay)
            return (
              <div
                key={b.id}
                className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]"
              >
                <p className="font-semibold text-sm text-[hsl(var(--foreground))] flex-1 min-w-[12rem] flex items-center gap-2">
                  {b.book_title}
                  {b.book_code && <BookCode code={b.book_code} />}
                </p>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">Issued</p>
                  <p className="text-sm font-medium text-[hsl(var(--foreground))]">{fmt(b.issued_on)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-[hsl(var(--muted-foreground))]">Due</p>
                  <p className={`text-sm font-medium ${overdue ? 'text-red-500' : 'text-[hsl(var(--foreground))]'}`}>
                    {fmt(b.due_on)}
                    {overdue && (
                      <span className="ml-2 text-[10px] font-bold uppercase">
                        Overdue · ₹{fine} fine
                      </span>
                    )}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </DashboardContainer>
  )
}
