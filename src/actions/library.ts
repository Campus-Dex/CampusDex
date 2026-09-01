'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser, getSessionRole } from '@/lib/auth'
import { isLibrarian } from '@/lib/roles'
import { sanitizeFilterValue } from '@/lib/sanitize'
import { libraryFine } from '@/lib/constants'
import { logActivity } from './activity-logs'

export type IssuedBook = {
  id: string
  book_title: string
  book_code: string | null
  issued_on: string
  due_on: string
}

export type StaffIssue = IssuedBook & {
  returned_on: string | null
  fine_paid: boolean
  student_name: string
  student_roll: string | null
}

export type LibrarySettings = { finePerDay: number; loanDays: number }

const today = () => new Date().toISOString().slice(0, 10)

/** The desk is librarian-only. */
async function verifyLibrarian() {
  const user = await getSessionUser()
  if (!user) return null
  return isLibrarian(await getSessionRole()) ? user : null
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** Overdue rate + default loan length. Readable by every signed-in user because
 *  a student's own page shows the fine the rate produces. */
export async function fetchLibrarySettings(): Promise<LibrarySettings> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('library_settings')
    .select('fine_per_day, loan_days')
    .maybeSingle()

  return {
    finePerDay: Number((data as any)?.fine_per_day ?? 5),
    loanDays: Number((data as any)?.loan_days ?? 14),
  }
}

/** Books the signed-in student is currently holding. RLS scopes this to them. */
export async function fetchMyIssuedBooks(): Promise<IssuedBook[]> {
  const user = await getSessionUser()
  if (!user) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('library_issues')
    .select('id, book_title, book_code, issued_on, due_on')
    .eq('student_id', user.id)
    .is('returned_on', null)
    .order('due_on', { ascending: true })

  return (data || []) as IssuedBook[]
}

/** Every loan, for the desk. One fetch — the console filters it into sections. */
export async function fetchIssues(): Promise<{ issues: StaffIssue[]; error?: string }> {
  const user = await verifyLibrarian()
  if (!user) return { issues: [], error: 'Unauthorized' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('library_issues')
    .select('id, book_title, book_code, issued_on, due_on, returned_on, fine_paid, profiles:student_id(full_name, roll_no)')
    .order('due_on', { ascending: true })
  if (error) return { issues: [], error: error.message }

  const issues = ((data || []) as any[]).map(r => ({
    id: r.id,
    book_title: r.book_title,
    book_code: r.book_code,
    issued_on: r.issued_on,
    due_on: r.due_on,
    returned_on: r.returned_on,
    fine_paid: r.fine_paid,
    student_name: r.profiles?.full_name ?? 'Unknown',
    student_roll: r.profiles?.roll_no ?? null,
  }))
  return { issues }
}

/** Student lookup for the issue form. Narrow on purpose — the desk has no
 *  business seeing the whole profile row the admin user list returns. */
export async function searchStudents(q: string) {
  const user = await verifyLibrarian()
  if (!user) return { students: [], error: 'Unauthorized' }

  const s = sanitizeFilterValue(q)
  if (!s) return { students: [] }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, roll_no')
    .in('role', ['student', 'user'])
    .eq('email_confirmed', true)
    .or(`full_name.ilike.%${s}%,roll_no.ilike.%${s}%,username.ilike.%${s}%`)
    .limit(20)
  if (error) return { students: [], error: error.message }

  return { students: (data || []) as { id: string; full_name: string; roll_no: string | null }[] }
}

// ---------------------------------------------------------------------------
// Desk mutations
// ---------------------------------------------------------------------------

/** Same rules whether the loan is being created or corrected. */
function checkLoan(title: string, issuedOn: string, dueOn: string) {
  if (!title) return 'Enter the book title.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(issuedOn)) return 'Pick an issue date.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) return 'Pick a due date.'
  if (dueOn < issuedOn) return 'The due date cannot be before the issue date.'
  return null
}

export async function issueBook(studentId: string, bookTitle: string, bookCode: string, issuedOn: string, dueOn: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const title = bookTitle.trim()
  const code = bookCode.trim() || null
  if (!studentId) return { error: 'Pick a student first.' }
  const invalid = checkLoan(title, issuedOn, dueOn)
  if (invalid) return { error: invalid }

  const supabase = await createClient()
  const { data, error } = await (supabase.from('library_issues') as any)
    .insert({ student_id: studentId, book_title: title, book_code: code, issued_on: issuedOn, due_on: dueOn })
    .select('id')
    .maybeSingle()
  // 23505 = the partial unique index: that copy is already out with someone.
  if (error?.code === '23505') return { error: `Code ${code} is already out on loan.` }
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.issue',
    entityType: 'library_issue',
    entityId: data?.id,
    after: { student_id: studentId, book_title: title, book_code: code, issued_on: issuedOn, due_on: dueOn },
    description: `Issued "${title}"${code ? ` (${code})` : ''} on ${issuedOn}, due ${dueOn}`,
  })
  revalidatePath('/library')
  return { success: `"${title}" issued, due ${dueOn}.` }
}

/** Correct a loan that is still out: title, code, or either date. The borrower
 *  is deliberately not editable — a book in the wrong hands is a return plus a
 *  fresh issue, which is what the log should show. */
export async function updateIssue(
  id: string, bookTitle: string, bookCode: string, issuedOn: string, dueOn: string,
) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const title = bookTitle.trim()
  const code = bookCode.trim() || null
  const invalid = checkLoan(title, issuedOn, dueOn)
  if (invalid) return { error: invalid }

  const supabase = await createClient()
  const { data: before } = await supabase
    .from('library_issues')
    .select('book_title, book_code, issued_on, due_on, returned_on')
    .eq('id', id)
    .maybeSingle()
  if (!before) return { error: 'Loan not found.' }
  if ((before as any).returned_on) return { error: 'That book is already back.' }

  const { error } = await (supabase.from('library_issues') as any)
    .update({ book_title: title, book_code: code, issued_on: issuedOn, due_on: dueOn })
    .eq('id', id)
  if (error?.code === '23505') return { error: `Code ${code} is already out on loan.` }
  if (error) return { error: error.message }

  await logActivity({
    userId: user.id,
    action: 'library.update',
    entityType: 'library_issue',
    entityId: id,
    before: {
      book_title: (before as any).book_title,
      book_code: (before as any).book_code,
      issued_on: (before as any).issued_on,
      due_on: (before as any).due_on,
    },
    after: { book_title: title, book_code: code, issued_on: issuedOn, due_on: dueOn },
    description: `Edited the loan on "${title}"`,
  })
  revalidatePath('/library')
  return { success: 'Loan updated.' }
}

export async function returnBook(id: string) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: before } = await supabase
    .from('library_issues').select('book_title, due_on, returned_on').eq('id', id).maybeSingle()
  if (!before) return { error: 'Loan not found.' }
  if ((before as any).returned_on) return { error: 'That book is already back.' }

  const on = today()
  const { error } = await (supabase.from('library_issues') as any)
    .update({ returned_on: on }).eq('id', id)
  if (error) return { error: error.message }

  const { finePerDay } = await fetchLibrarySettings()
  const fine = libraryFine((before as any).due_on, on, finePerDay)

  await logActivity({
    userId: user.id,
    action: 'library.return',
    entityType: 'library_issue',
    entityId: id,
    after: { returned_on: on, fine },
    description: `Returned "${(before as any).book_title}"${fine ? ` with a ₹${fine} fine` : ''}`,
  })
  revalidatePath('/library')
  return { success: fine ? `Returned. ₹${fine} fine outstanding.` : 'Returned.' }
}

/** Collecting and waiving both clear the fine; the activity log keeps them
 *  apart, which is the audit trail this app already uses everywhere else. */
export async function settleFine(id: string, waived: boolean) {
  const user = await verifyLibrarian()
  if (!user) return { error: 'Unauthorized' }

  const supabase = await createClient()
  const { data: before } = await supabase
    .from('library_issues').select('book_title, due_on, returned_on, fine_paid').eq('id', id).maybeSingle()
  if (!before) return { error: 'Loan not found.' }
  if ((before as any).fine_paid) return { error: 'That fine is already settled.' }

  const { error } = await (supabase.from('library_issues') as any)
    .update({ fine_paid: true }).eq('id', id)
  if (error) return { error: error.message }

  const { finePerDay } = await fetchLibrarySettings()
  const fine = libraryFine((before as any).due_on, (before as any).returned_on, finePerDay)

  await logActivity({
    userId: user.id,
    action: waived ? 'library.fine_waived' : 'library.fine_paid',
    entityType: 'library_issue',
    entityId: id,
    after: { fine },
    description: `${waived ? 'Waived' : 'Collected'} a ₹${fine} fine on "${(before as any).book_title}"`,
  })
  revalidatePath('/library')
  return { success: waived ? `₹${fine} fine waived.` : `₹${fine} fine collected.` }
}
